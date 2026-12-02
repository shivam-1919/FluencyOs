import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Camera,
  CameraOff,
  ChevronLeft,
  Eye,
  Maximize2,
  MessageSquareText,
  Mic,
  MicOff,
  Minimize2,
  PhoneOff,
  Play,
  Send,
  Sparkles,
  Volume2,
} from "lucide-react";
import { getStoredToken, startInterviewSession } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { FaceEyeContactTracker } from "../utils/faceTracker";
import {
  createMicPcmStreamer,
  getWebSocketBaseUrl,
  LiveAudioPlayer,
} from "../utils/liveAudio";
import { InterviewerAvatar } from "../components/interview/InterviewerAvatar";
import { Badge } from "../components/ui/Badge";
import { Card, CardHeader } from "../components/ui/Card";
import { RequireAuthNotice } from "../components/ui/RequireAuthNotice";

const MODES = ["Technical", "Project-Based", "Behavioral", "HR", "Pressure"];
const TOPICS = [
  "C++",
  "DSA",
  "OOP",
  "DBMS",
  "OS",
  "Python",
  "Machine Learning",
  "NLP",
  "Generative AI",
];
const VOICES = [
  { id: "Aoede", label: "Aoede (Warm & Natural)" },
  { id: "Kore", label: "Kore (Clear & Crisp)" },
  { id: "Charon", label: "Charon (Calm & Deep)" },
  { id: "Fenrir", label: "Fenrir (Energetic)" },
  { id: "Puck", label: "Puck (Friendly)" },
];

export function InterviewStudioPage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  // Pre-call configuration
  const [title, setTitle] = useState("AI/ML & Software Engineering Mock");
  const [mode, setMode] = useState("Technical");
  const [voice, setVoice] = useState("Aoede");
  const [topics, setTopics] = useState(["C++", "DSA", "Python", "Machine Learning", "Generative AI"]);
  const [jd, setJd] = useState("");

  // Live call state
  const [inCall, setInCall] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [micMuted, setMicMuted] = useState(false);
  const [camEnabled, setCamEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);

  const [aiCaption, setAiCaption] = useState("Connecting to your live interviewer...");
  const [userCaption, setUserCaption] = useState("");
  const [transcriptFeed, setTranscriptFeed] = useState([]);
  const [typedReply, setTypedReply] = useState("");
  const [micLevel, setMicLevel] = useState(0);
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [aiVolume, setAiVolume] = useState(0);
  const [eyeTrackingEnabled, setEyeTrackingEnabled] = useState(true);
  const [faceStats, setFaceStats] = useState({
    status: "idle",
    lookingAtCamera: true,
    eyeContactPct: 0,
    facePresentPct: 0,
    headStabilityPct: 100,
    gazeHint: "Initializing eye-contact tracker...",
  });
  const [error, setError] = useState("");

  // Refs for streaming hardware & sockets
  const callContainerRef = useRef(null);
  const userVideoRef = useRef(null);
  const streamRef = useRef(null);
  const wsRef = useRef(null);
  const micCtxRef = useRef(null);
  const processorRef = useRef(null);
  const playerRef = useRef(null);
  const faceTrackerRef = useRef(null);
  const faceIntervalRef = useRef(null);
  const frameIntervalRef = useRef(null);
  const pingIntervalRef = useRef(null);
  const callTimerRef = useRef(null);
  const animRef = useRef(null);
  const micMutedRef = useRef(false);
  const camEnabledRef = useRef(true);
  const eyeTrackingRef = useRef(true);
  const endingRef = useRef(false);
  const reconnectCountRef = useRef(0);

  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  useEffect(() => {
    camEnabledRef.current = camEnabled;
  }, [camEnabled]);

  useEffect(() => {
    eyeTrackingRef.current = eyeTrackingEnabled;
  }, [eyeTrackingEnabled]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      cleanupMediaAndSocket();
    };
  }, []);

  function cleanupMediaAndSocket() {
    endingRef.current = true;
    if (animRef.current) cancelAnimationFrame(animRef.current);
    if (frameIntervalRef.current) clearInterval(frameIntervalRef.current);
    if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
    if (faceIntervalRef.current) clearInterval(faceIntervalRef.current);
    if (callTimerRef.current) clearInterval(callTimerRef.current);
    if (faceTrackerRef.current) {
      faceTrackerRef.current.close();
      faceTrackerRef.current = null;
    }
    if (processorRef.current) {
      try {
        if (typeof processorRef.current.dispose === "function") {
          processorRef.current.dispose();
        } else {
          processorRef.current.disconnect();
        }
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (micCtxRef.current) {
      micCtxRef.current.close().catch(() => {});
      micCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (playerRef.current) {
      playerRef.current.close();
      playerRef.current = null;
    }
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.close();
    }
    wsRef.current = null;
  }

  function toggleTopic(t) {
    setTopics((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  }

  async function toggleBrowserFullscreen() {
    try {
      if (!document.fullscreenElement && callContainerRef.current) {
        await callContainerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if fullscreen is blocked by browser gesture rules
    }
  }

  function unlockAudioContexts() {
    playerRef.current?.ensureContext();
    if (micCtxRef.current && micCtxRef.current.state === "suspended") {
      micCtxRef.current.resume().catch(() => {});
    }
  }

  function openCallSocket(targetSessionId, mediaStream) {
    const token = getStoredToken();
    const wsBase = getWebSocketBaseUrl();
    const wsUrl = `${wsBase}/interview/live-ws?session_id=${encodeURIComponent(
      targetSessionId
    )}&token=${encodeURIComponent(token)}&voice=${encodeURIComponent(voice)}`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = async () => {
      setReconnecting(false);
      // Setup 16kHz PCM mic streaming using off-thread AudioWorklet (ScriptProcessor fallback)
      const micCtx = micCtxRef.current || new (window.AudioContext || window.webkitAudioContext)();
      micCtxRef.current = micCtx;
      if (micCtx.state === "suspended") {
        micCtx.resume().catch(() => {});
      }
      if (processorRef.current?.dispose) {
        processorRef.current.dispose();
      }
      processorRef.current = await createMicPcmStreamer(micCtx, mediaStream, {
        onRmsLevel: (lvl) => setMicLevel(micMutedRef.current ? 0 : lvl),
        onPcm16Base64: (b64) => {
          if (micMutedRef.current || ws.readyState !== WebSocket.OPEN) return;
          ws.send(JSON.stringify({ type: "audio", data: b64 }));
        },
      });

      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "ping" }));
        }
      }, 20000);

      if (frameIntervalRef.current) clearInterval(frameIntervalRef.current);
      const snapCanvas = document.createElement("canvas");
      snapCanvas.width = 320;
      snapCanvas.height = 180;
      const snapCtx = snapCanvas.getContext("2d");
      frameIntervalRef.current = setInterval(() => {
        if (
          document.hidden ||
          !camEnabledRef.current ||
          !userVideoRef.current ||
          ws.readyState !== WebSocket.OPEN ||
          userVideoRef.current.readyState < 2
        ) {
          return;
        }
        snapCtx.drawImage(userVideoRef.current, 0, 0, 320, 180);
        const dataUrl = snapCanvas.toDataURL("image/jpeg", 0.6);
        const b64 = dataUrl.split(",")[1];
        if (b64) {
          ws.send(JSON.stringify({ type: "video", data: b64 }));
        }
      }, 3000);

      if (!callTimerRef.current) {
        callTimerRef.current = setInterval(() => {
          setCallSeconds((prev) => prev + 1);
        }, 1000);
      }

      if (eyeTrackingRef.current && !faceTrackerRef.current) {
        const tracker = new FaceEyeContactTracker();
        faceTrackerRef.current = tracker;
        setFaceStats((prev) => ({
          ...prev,
          status: "loading",
          gazeHint: "Loading eye-contact tracker...",
        }));
        tracker.init().then((ok) => {
          if (!ok) {
            setFaceStats((prev) => ({
              ...prev,
              status: "unavailable",
              gazeHint: "Eye-contact tracker unavailable offline",
            }));
            return;
          }
          setFaceStats((prev) => ({ ...prev, status: "active" }));
          let tickCounter = 0;
          let busyFrame = false;
          faceIntervalRef.current = setInterval(() => {
            if (
              busyFrame ||
              document.hidden ||
              !camEnabledRef.current ||
              !eyeTrackingRef.current ||
              !userVideoRef.current
            ) {
              return;
            }
            busyFrame = true;
            const metrics = tracker.analyzeFrame(userVideoRef.current, performance.now());
            busyFrame = false;
            if (!metrics) return;
            setFaceStats({
              status: "active",
              lookingAtCamera: metrics.lookingAtCamera,
              eyeContactPct: metrics.eyeContactPct,
              facePresentPct: metrics.facePresentPct,
              headStabilityPct: metrics.headStabilityPct,
              gazeHint: metrics.gazeHint,
            });
            tickCounter += 1;
            const activeSock = wsRef.current;
            if (tickCounter % 12 === 0 && activeSock && activeSock.readyState === WebSocket.OPEN) {
              activeSock.send(
                JSON.stringify({
                  type: "vision_metrics",
                  looking_at_camera: metrics.lookingAtCamera,
                  face_present: metrics.facePresent,
                  eye_contact_pct: metrics.eyeContactPct,
                  face_present_pct: metrics.facePresentPct,
                  head_stability_pct: metrics.headStabilityPct,
                  gaze_hint: metrics.gazeHint,
                })
              );
            }
          }, 125);
        });
      }
    };

    let aiCurrentTurn = "";
    let userCurrentTurn = "";

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.type === "ready") {
        setConnecting(false);
        setReconnecting(false);
      } else if (msg.type === "pong") {
        // heartbeat ack
      } else if (msg.type === "audio" && msg.data) {
        playerRef.current?.playPcm24kBase64(msg.data, msg.turn_gen ?? null);
      } else if (msg.type === "interrupted") {
        playerRef.current?.interrupt(msg.turn_gen ?? null);
      } else if (msg.type === "ai_transcript" && msg.text) {
        if (userCurrentTurn.trim()) {
          const finalizedUser = userCurrentTurn.trim();
          setTranscriptFeed((prev) => [...prev, { role: "you", text: finalizedUser }]);
          userCurrentTurn = "";
          setUserCaption("");
        }
        aiCurrentTurn += msg.text;
        setAiCaption(aiCurrentTurn);
      } else if (msg.type === "user_transcript" && msg.text) {
        if (aiCurrentTurn.trim()) {
          const finalizedAi = aiCurrentTurn.trim();
          setTranscriptFeed((prev) => [...prev, { role: "interviewer", text: finalizedAi }]);
          aiCurrentTurn = "";
        }
        userCurrentTurn += msg.text;
        setUserCaption(userCurrentTurn);
      } else if (msg.type === "turn_complete") {
        if (aiCurrentTurn.trim()) {
          const finalizedAi = aiCurrentTurn.trim();
          setTranscriptFeed((prev) => [...prev, { role: "interviewer", text: finalizedAi }]);
          aiCurrentTurn = "";
        }
      } else if (msg.type === "timeout") {
        setError(msg.message || "Call duration limit reached; finalizing evaluation...");
        handleEndCall();
      } else if (msg.type === "finalized") {
        cleanupMediaAndSocket();
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        setInCall(false);
        setFinalizing(false);
        navigate(`/evaluation?session=${encodeURIComponent(msg.session_id)}`);
      } else if (msg.type === "error") {
        setError(msg.message || "Live interview stream encountered an error.");
        setConnecting(false);
        setReconnecting(false);
      }
    };

    ws.onerror = () => {
      if (!endingRef.current && reconnectCountRef.current < 1) {
        setError("Temporary network drop; attempting to reconnect...");
      } else {
        setError("WebSocket connection error. Check your network and backend availability.");
      }
      setConnecting(false);
    };

    ws.onclose = (ev) => {
      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
      setConnecting(false);
      if (
        !endingRef.current &&
        ev.code !== 1000 &&
        ev.code !== 4001 &&
        ev.code !== 4003 &&
        ev.code !== 4004 &&
        ev.code !== 4009 &&
        reconnectCountRef.current < 1
      ) {
        reconnectCountRef.current += 1;
        setReconnecting(true);
        setTimeout(() => {
          if (!endingRef.current && streamRef.current) {
            openCallSocket(targetSessionId, streamRef.current);
          }
        }, 1200);
      }
    };
  }

  async function startLiveCall(e) {
    e.preventDefault();
    endingRef.current = false;
    reconnectCountRef.current = 0;
    setError("");
    setConnecting(true);
    setReconnecting(false);
    setAiCaption("Connecting to live video interviewer...");
    setUserCaption("");
    setTranscriptFeed([]);
    setCallSeconds(0);
    setMicLevel(0);

    // Synchronously unlock both AudioContexts inside user tap/click gesture (required for Android WebView & iOS/Chrome Mobile)
    const player = new LiveAudioPlayer();
    player.ensureContext();
    playerRef.current = player;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const preMicCtx = new AudioCtx();
    if (preMicCtx.state === "suspended") {
      preMicCtx.resume().catch(() => {});
    }
    micCtxRef.current = preMicCtx;

    try {
      // 1. Create interview session in DB
      const created = await startInterviewSession({
        title,
        interview_type: mode,
        job_description: jd,
        focus_topics: topics,
      });
      setSessionId(created.session_id);

      // 2. Request camera + mic with hardware echo cancellation
      let mediaStream = null;
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 360 }, facingMode: "user" },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch {
        // Fallback to audio-only if camera unavailable
        mediaStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        setCamEnabled(false);
      }
      streamRef.current = mediaStream;
      setInCall(true);

      // Try entering native browser fullscreen immediately
      setTimeout(() => {
        if (userVideoRef.current && mediaStream) {
          userVideoRef.current.srcObject = mediaStream;
        }
        if (callContainerRef.current && callContainerRef.current.requestFullscreen) {
          callContainerRef.current.requestFullscreen().catch(() => {});
        }
      }, 80);

      // 3. Start avatar animation loop
      const tickAvatar = () => {
        if (playerRef.current) {
          setIsAiSpeaking(playerRef.current.isSpeaking());
          setAiVolume(playerRef.current.getVolumeLevel());
        }
        animRef.current = requestAnimationFrame(tickAvatar);
      };
      animRef.current = requestAnimationFrame(tickAvatar);

      // 4. Open bidirectional WebSocket with reconnect & heartbeat
      openCallSocket(created.session_id, mediaStream);
    } catch (err) {
      setError(err.message || "Could not start live video interview (check mic/camera permissions).");
      setConnecting(false);
      setInCall(false);
      cleanupMediaAndSocket();
    }
  }

  function handleToggleCamera() {
    const next = !camEnabled;
    setCamEnabled(next);
    if (streamRef.current) {
      streamRef.current.getVideoTracks().forEach((t) => {
        t.enabled = next;
      });
    }
  }

  function handleSendTextReply(e) {
    e.preventDefault();
    const text = typedReply.trim();
    if (!text || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    unlockAudioContexts();
    wsRef.current.send(JSON.stringify({ type: "text", text }));
    setTypedReply("");
  }

  function handleEndCall() {
    endingRef.current = true;
    setFinalizing(true);
    const visionSummary = faceTrackerRef.current ? faceTrackerRef.current.getSummary() : null;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "end", vision_summary: visionSummary }));
    } else {
      cleanupMediaAndSocket();
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      setInCall(false);
      setFinalizing(false);
      if (sessionId) {
        navigate(`/evaluation?session=${encodeURIComponent(sessionId)}`);
      }
    }
  }

  if (!isAuthenticated) return <RequireAuthNotice title="AI Interview Studio" />;

  // ---------------- FULL-SCREEN LIVE VIDEO CALL STAGE ----------------
  if (inCall) {
    const mins = String(Math.floor(callSeconds / 60)).padStart(2, "0");
    const secs = String(callSeconds % 60).padStart(2, "0");

    return (
      <div
        ref={callContainerRef}
        onClick={unlockAudioContexts}
        className="fixed inset-0 z-50 flex flex-col bg-[#090D18] pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] text-[#F8FAFC]"
      >
        {/* Top Call Bar */}
        <div className="flex items-center justify-between gap-2 border-b border-[#25334C] bg-[#0C1220]/95 px-3 py-2.5 backdrop-blur-md sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={handleEndCall}
              aria-label="Leave live call"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.05] text-[#F8FAFC] hover:bg-white/10"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-semibold text-[#F8FAFC] sm:text-base">
                {title}
              </div>
              <div className="text-[10px] text-cyan-300">{mode} Interview</div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {camEnabled && faceStats.status === "active" && (
              <Badge variant={faceStats.lookingAtCamera ? "success" : "warning"}>
                <Eye className="h-3 w-3" aria-hidden="true" />
                <span className="hidden sm:inline">Eye Contact </span>
                {faceStats.eyeContactPct}%
              </Badge>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/20 bg-[#121836] px-2.5 py-1 text-xs font-mono text-[#4ADE80]">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#4ADE80]" />
              {mins}:{secs}
            </span>
            <button
              type="button"
              onClick={toggleBrowserFullscreen}
              className="hidden rounded-xl border border-white/10 bg-[#121836] p-2 text-[#94A3B8] hover:text-[#F8FAFC] sm:inline-flex"
              aria-label={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {error && (
          <div className="mx-3 mt-2 flex items-center gap-2 rounded-xl border border-[#FBBF24]/40 bg-[#FBBF24]/15 px-3 py-2 text-xs text-[#FBBF24] sm:mx-4">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Center Video Call Stage */}
        <div className="relative flex min-h-0 flex-1 gap-4 p-2.5 sm:p-5">
          <div className="relative flex-1 overflow-hidden rounded-3xl">
            <InterviewerAvatar
              name="Alex Rivera"
              role={`Live ${mode} Interviewer`}
              voiceLabel={voice}
              isSpeaking={isAiSpeaking}
              volumeLevel={aiVolume}
              micLevel={micLevel}
              micMuted={micMuted}
              camEnabled={camEnabled}
              eyeContactPct={faceStats.eyeContactPct}
              facePresentPct={faceStats.facePresentPct}
              headStabilityPct={faceStats.headStabilityPct}
              gazeHint={faceStats.gazeHint}
              statusText={
                finalizing
                  ? "Saving & evaluating interview..."
                  : reconnecting
                  ? "Reconnecting live voice..."
                  : connecting
                  ? "Connecting live voice..."
                  : isAiSpeaking
                  ? "AI Speaking (interrupt anytime)"
                  : micMuted
                  ? "Mic muted"
                  : "Listening — speak naturally"
              }
            />

            {/* Floating Live Speech Bubbles / Subtitles */}
            <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-col items-center gap-1.5 sm:inset-x-12 sm:bottom-5">
              {aiCaption && (
                <div className="max-w-2xl rounded-2xl border border-cyan-400/20 bg-[#090D1F]/80 px-3.5 py-2 text-center text-xs text-[#F8FAFC] shadow-2xl backdrop-blur-xl sm:text-sm">
                  <span className="mr-1.5 text-[11px] font-semibold text-cyan-300">Alex:</span>
                  {aiCaption}
                </div>
              )}
              {userCaption && (
                <div className="max-w-xl rounded-xl border border-[#4ADE80]/30 bg-[#090D1F]/80 px-3 py-1 text-center text-[11px] text-[#4ADE80] backdrop-blur-xl">
                  You: {userCaption}
                </div>
              )}
            </div>

            {/* Candidate Self-View PiP */}
            <div className="absolute right-3 bottom-20 w-28 overflow-hidden rounded-2xl border border-white/20 bg-[#090D18] shadow-2xl sm:right-4 sm:bottom-5 sm:w-48">
              <video
                ref={userVideoRef}
                autoPlay
                muted
                playsInline
                className={`aspect-video w-full object-cover ${camEnabled ? "block" : "hidden"}`}
              />
              {!camEnabled && (
                <div className="flex aspect-video w-full items-center justify-center bg-[#151E30] text-xs text-[#94A3B8]">
                  Camera Off
                </div>
              )}
              <div className="flex items-center justify-between bg-[#090D18]/90 px-2.5 py-1 text-[10px] text-[#94A3B8]">
                <span>You (Candidate)</span>
                <span className={micMuted ? "text-[#FBBF24]" : "text-[#4ADE80]"}>
                  {micMuted ? "Muted" : "Live"}
                </span>
              </div>
              {camEnabled && eyeTrackingEnabled && faceStats.status !== "idle" && (
                <div
                  className={`border-t border-white/10 px-2.5 py-1 text-[10px] font-medium ${
                    faceStats.status === "active"
                      ? faceStats.lookingAtCamera
                        ? "bg-[#4ADE80]/10 text-[#4ADE80]"
                        : "bg-[#FBBF24]/15 text-[#FBBF24]"
                      : "bg-[#090D18] text-[#94A3B8]"
                  }`}
                >
                  {faceStats.status === "active"
                    ? `${faceStats.eyeContactPct}% · ${faceStats.gazeHint}`
                    : faceStats.gazeHint}
                </div>
              )}
            </div>
          </div>

          {/* Responsive Live Transcript Drawer */}
          {showTranscript && (
            <aside className="fixed inset-x-3 top-16 bottom-36 z-30 flex flex-col rounded-3xl border border-cyan-400/20 bg-[#0B1026]/95 p-4 shadow-2xl backdrop-blur-xl lg:static lg:w-80">
              <div className="mb-3 flex items-center justify-between font-display text-sm font-semibold text-[#F8FAFC]">
                <span>Live Transcript</span>
                <button
                  type="button"
                  onClick={() => setShowTranscript(false)}
                  className="text-xs text-[#94A3B8] hover:text-[#F8FAFC] lg:hidden"
                >
                  Close
                </button>
              </div>
              <div className="flex-1 space-y-2.5 overflow-y-auto text-xs">
                {transcriptFeed.map((item, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl p-2.5 ${
                      item.role === "you"
                        ? "bg-cyan-500/15 text-[#F8FAFC]"
                        : "border border-white/10 bg-[#131936] text-[#CBD5E1]"
                    }`}
                  >
                    <div className="mb-0.5 text-[10px] font-semibold uppercase text-cyan-300">
                      {item.role === "you" ? "You" : "Alex Rivera"}
                    </div>
                    <p>{item.text}</p>
                  </div>
                ))}
              </div>
            </aside>
          )}
        </div>

        {/* Bottom Text Reply Bar + Mobile Call Controls (Pic 2 Style) */}
        <div className="space-y-2.5 border-t border-white/10 bg-[#090C1E]/95 px-3 py-3 backdrop-blur-xl sm:px-6">
          <form onSubmit={handleSendTextReply} className="mx-auto flex max-w-2xl items-center gap-2">
            <input
              type="text"
              value={typedReply}
              onChange={(e) => setTypedReply(e.target.value)}
              placeholder="Or type your answer to the AI agent..."
              className="min-h-[44px] flex-1 rounded-full border border-white/15 bg-[#121734] px-4 py-2 text-xs text-[#F8FAFC] placeholder-[#94A3B8] focus:border-cyan-400 focus:outline-none sm:text-sm"
            />
            <button
              type="submit"
              disabled={!typedReply.trim()}
              aria-label="Send message to interviewer"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-cyan-400 to-violet-500 text-[#070917] shadow-lg transition-opacity disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                unlockAudioContexts();
                setMicMuted((m) => !m);
              }}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl px-3.5 py-2.5 text-xs font-semibold transition-colors sm:px-4 ${
                micMuted
                  ? "bg-[#FBBF24] text-[#090D18]"
                  : "border border-white/15 bg-[#141A38] text-[#F8FAFC] hover:border-cyan-400/50"
              }`}
            >
              {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              {micMuted ? "Unmute" : "Mic Live"}
            </button>

            <button
              type="button"
              onClick={handleToggleCamera}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl px-3.5 py-2.5 text-xs font-semibold transition-colors sm:px-4 ${
                !camEnabled
                  ? "bg-slate-700 text-[#F8FAFC]"
                  : "border border-white/15 bg-[#141A38] text-[#F8FAFC] hover:border-cyan-400/50"
              }`}
            >
              {camEnabled ? <Camera className="h-4 w-4" /> : <CameraOff className="h-4 w-4" />}
              {camEnabled ? "Cam On" : "Cam Off"}
            </button>

            <button
              type="button"
              onClick={() => setShowTranscript((s) => !s)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-white/15 bg-[#141A38] px-3.5 py-2.5 text-xs font-semibold text-[#F8FAFC] hover:border-cyan-400/50 sm:px-4"
            >
              <MessageSquareText className="h-4 w-4" />
              <span>Transcript</span>
            </button>

            <button
              type="button"
              disabled={finalizing}
              onClick={handleEndCall}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-rose-500 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-rose-500/25 hover:bg-rose-600 disabled:opacity-50 sm:px-5"
            >
              <PhoneOff className="h-4 w-4" />
              {finalizing ? "Evaluating..." : "End & Evaluate"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- PRE-CALL SETUP LOBBY ----------------
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Card>
        <CardHeader
          title="Live AI Video Call Interview"
          subtitle="Full-screen hands-free conversation with natural Gemini native voice & real-time cross-questioning"
          badge={<Badge variant="success">Real-Time Voice + Video</Badge>}
        />

        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 p-3 text-xs text-[#FBBF24]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <form onSubmit={startLiveCall} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
                Interview Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#090D18] px-3 py-2 text-sm text-[#F8FAFC]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
                Natural Interviewer Voice (No Robotic TTS)
              </label>
              <div className="relative">
                <Volume2 className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#60A5FA]" />
                <select
                  value={voice}
                  onChange={(e) => setVoice(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#090D18] py-2 pr-3 pl-9 text-sm text-[#F8FAFC]"
                >
                  {VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
              Interview Mode
            </span>
            <div className="flex flex-wrap gap-2">
              {MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-medium ${
                    mode === m
                      ? "border-[#A78BFA] bg-[#A78BFA]/20 text-[#A78BFA]"
                      : "border-white/10 bg-[#090D18] text-[#94A3B8]"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
              Technical Focus Topics
            </span>
            <div className="flex flex-wrap gap-1.5">
              {TOPICS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => toggleTopic(t)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                    topics.includes(t)
                      ? "border-[#60A5FA]/50 bg-[#60A5FA]/20 text-[#60A5FA]"
                      : "border-white/10 bg-[#090D18] text-[#94A3B8]"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
              Optional Job Description / Project Context
            </label>
            <textarea
              rows={3}
              value={jd}
              onChange={(e) => setJd(e.target.value)}
              placeholder="Paste target JD requirements or describe your key ML/C++ project..."
              className="w-full rounded-xl border border-white/10 bg-[#090D18] p-3 text-xs text-[#F8FAFC]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#60A5FA]/20 bg-[#60A5FA]/5 p-4 text-xs text-[#94A3B8]">
            <div className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#60A5FA]" />
              <span>
                Tip: Wear headphones for the cleanest hands-free conversation. Just speak naturally—the interviewer listens, cross-questions in real time, and saves your full evaluation when you hang up.
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={connecting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#60A5FA] to-[#A78BFA] px-5 py-3 text-sm font-semibold text-[#090D18] transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {connecting ? "Joining Video Call..." : "Join Full-Screen Live Video Interview"}
          </button>
        </form>
      </Card>
    </div>
  );
}
