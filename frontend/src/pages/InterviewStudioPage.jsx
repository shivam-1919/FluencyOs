import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Briefcase,
  Camera,
  CameraOff,
  CheckCircle2,
  Play,
  Volume2,
} from "lucide-react";
import {
  finishInterviewSession,
  startInterviewSession,
  submitInterviewAnswer,
} from "../api/client";
import { useAuth } from "../context/AuthContext";
import { speakText } from "../utils/speech";
import { Badge } from "../components/ui/Badge";
import { Card, CardHeader } from "../components/ui/Card";
import { RequireAuthNotice } from "../components/ui/RequireAuthNotice";
import { VoiceRecorderBox } from "../components/speech/VoiceRecorderBox";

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

export function InterviewStudioPage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [title, setTitle] = useState("AI/ML & Software Engineering Mock");
  const [mode, setMode] = useState("Technical");
  const [topics, setTopics] = useState(["C++", "DSA", "Python", "Machine Learning", "Generative AI"]);
  const [jd, setJd] = useState("");
  const [speakQuestions, setSpeakQuestions] = useState(true);

  const [session, setSession] = useState(null);
  const [questionIndex, setQuestionIndex] = useState(1);
  const [questionText, setQuestionText] = useState("");
  const [isFollowUp, setIsFollowUp] = useState(false);
  const [challengeNote, setChallengeNote] = useState("");
  const [lastEval, setLastEval] = useState(null);

  const [transcript, setTranscript] = useState("");
  const [metrics, setMetrics] = useState({
    durationSeconds: 30,
    hesitationEvents: 0,
    pauseDurationSeconds: 0,
  });

  // Webcam state
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const videoRecorderRef = useRef(null);
  const videoChunksRef = useRef([]);
  const [camActive, setCamActive] = useState(false);
  const [camRecording, setCamRecording] = useState(false);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState(null);
  const [camNote, setCamNote] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    return () => {
      stopWebcam();
    };
  }, []);

  async function startWebcam() {
    setCamNote("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCamActive(true);
    } catch {
      setCamNote(
        "Webcam/mic access unavailable or denied. You can still run the voice/text interview smoothly."
      );
    }
  }

  function stopWebcam() {
    if (videoRecorderRef.current && videoRecorderRef.current.state !== "inactive") {
      videoRecorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCamActive(false);
    setCamRecording(false);
  }

  function toggleVideoRecording() {
    if (!streamRef.current) return;
    if (!camRecording) {
      if (recordedVideoUrl) {
        URL.revokeObjectURL(recordedVideoUrl);
        setRecordedVideoUrl(null);
      }
      const recorder = new MediaRecorder(streamRef.current);
      videoChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) videoChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(videoChunksRef.current, { type: "video/webm" });
        setRecordedVideoUrl(URL.createObjectURL(blob));
      };
      videoRecorderRef.current = recorder;
      recorder.start();
      setCamRecording(true);
    } else {
      videoRecorderRef.current?.stop();
      setCamRecording(false);
    }
  }

  function toggleTopic(t) {
    setTopics((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  }

  async function handleStart(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setLastEval(null);
    setChallengeNote("");
    try {
      const res = await startInterviewSession({
        title,
        interview_type: mode,
        job_description: jd,
        focus_topics: topics,
      });
      setSession(res);
      setQuestionIndex(res.current_question_index);
      setQuestionText(res.question_text);
      setIsFollowUp(res.is_follow_up);
      if (speakQuestions) speakText(res.question_text);
    } catch (err) {
      setError(err.message || "Failed to start interview.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitAnswer(e) {
    e.preventDefault();
    if (!session || !transcript.trim()) return;
    setBusy(true);
    setError("");
    try {
      const res = await submitInterviewAnswer(session.session_id, {
        question_index: questionIndex,
        question_text: questionText,
        is_follow_up: isFollowUp,
        transcript,
        duration_seconds: metrics.durationSeconds,
        hesitation_events: metrics.hesitationEvents,
        pause_duration_seconds: metrics.pauseDurationSeconds,
      });
      setLastEval(res.evaluation);
      setTranscript("");
      setChallengeNote(res.challenge_reason || "");
      if (res.has_next_question && res.next_question_text) {
        setQuestionIndex(res.next_question_index);
        setQuestionText(res.next_question_text);
        setIsFollowUp(res.next_is_follow_up);
        if (speakQuestions) speakText(res.next_question_text);
      } else {
        const detail = await finishInterviewSession(session.session_id);
        stopWebcam();
        navigate(`/evaluation?session=${encodeURIComponent(detail.id)}`);
      }
    } catch (err) {
      setError(err.message || "Failed to evaluate answer.");
    } finally {
      setBusy(false);
    }
  }

  async function handleFinishEarly() {
    if (!session) return;
    setBusy(true);
    try {
      const detail = await finishInterviewSession(session.session_id);
      stopWebcam();
      navigate(`/evaluation?session=${encodeURIComponent(detail.id)}`);
    } catch (err) {
      setError(err.message || "Failed to finalize interview.");
    } finally {
      setBusy(false);
    }
  }

  if (!isAuthenticated) return <RequireAuthNotice title="AI Interview Studio" />;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Webcam Preview & Recording Panel */}
        <Card className="lg:col-span-1">
          <CardHeader
            title="Webcam & Delivery Studio"
            subtitle="Local preview & self-review recording"
            badge={<Badge variant="purple">WebRTC-Ready</Badge>}
          />
          <div className="overflow-hidden rounded-xl border border-white/10 bg-[#090D18]">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="aspect-video w-full bg-[#090D18] object-cover"
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {!camActive ? (
              <button
                type="button"
                onClick={startWebcam}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#60A5FA]/20 px-3 py-1.5 text-xs font-semibold text-[#60A5FA]"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                Enable Webcam
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={toggleVideoRecording}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                    camRecording
                      ? "bg-[#FBBF24] text-[#090D18]"
                      : "bg-[#4ADE80]/20 text-[#4ADE80]"
                  }`}
                >
                  {camRecording ? "Stop Video Rec" : "Record Video"}
                </button>
                <button
                  type="button"
                  onClick={stopWebcam}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/10 px-3 py-1.5 text-xs text-[#94A3B8]"
                >
                  <CameraOff className="h-3.5 w-3.5" aria-hidden="true" />
                  Off
                </button>
              </>
            )}
          </div>
          {camNote && <p className="mt-2 text-xs text-[#FBBF24]">{camNote}</p>}
          {recordedVideoUrl && (
            <div className="mt-3">
              <div className="mb-1 text-[11px] font-medium text-[#94A3B8]">
                Recorded Self-Review Clip
              </div>
              <video controls src={recordedVideoUrl} className="w-full rounded-xl border border-white/10" />
            </div>
          )}
          <p className="mt-3 text-[11px] leading-relaxed text-[#94A3B8]">
            Honest mode notice: Webcam preview/recording runs locally in your browser alongside turn-based AI voice questions and spoken evaluation.
          </p>
        </Card>

        {/* Interview Flow */}
        <Card className="lg:col-span-2">
          <CardHeader
            title={session ? session.title : "Configure Mock Interview"}
            subtitle={
              session
                ? `${session.interview_type} Mode · Question ${questionIndex}`
                : "Personalized around CS, C++, DSA, AI/ML, and your target job description"
            }
            badge={
              isFollowUp ? (
                <Badge variant="warning">Probing Follow-Up</Badge>
              ) : (
                <Badge variant="blue">{session ? "Live Session" : "Ready"}</Badge>
              )
            }
            action={
              <label className="flex items-center gap-1.5 text-xs text-[#94A3B8]">
                <input
                  type="checkbox"
                  checked={speakQuestions}
                  onChange={(e) => setSpeakQuestions(e.target.checked)}
                />
                Spoken AI voice
              </label>
            }
          />

          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 p-3 text-xs text-[#FBBF24]">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {error}
            </div>
          )}

          {!session ? (
            <form onSubmit={handleStart} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
                  Session Title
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
                <span className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                  Interview Type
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

              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#60A5FA] to-[#A78BFA] px-5 py-2.5 text-xs font-semibold text-[#090D18]"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                {busy ? "Preparing Interviewer..." : "Start Interview Session"}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              {challengeNote && (
                <div className="rounded-xl border border-[#FBBF24]/30 bg-[#FBBF24]/10 px-3.5 py-2 text-xs text-[#FBBF24]">
                  {challengeNote}
                </div>
              )}

              <div className="rounded-2xl border border-[#60A5FA]/30 bg-[#090D18]/80 p-4">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#60A5FA]">
                    <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                    Interviewer · Question {questionIndex}
                  </span>
                  <button
                    type="button"
                    onClick={() => speakText(questionText)}
                    className="inline-flex items-center gap-1 text-xs text-[#60A5FA]"
                  >
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Replay
                  </button>
                </div>
                <p className="text-base font-medium leading-relaxed text-[#F8FAFC]">
                  {questionText}
                </p>
              </div>

              <form onSubmit={handleSubmitAnswer} className="space-y-3">
                <VoiceRecorderBox
                  value={transcript}
                  onChange={setTranscript}
                  onMetricsChange={setMetrics}
                  placeholder="Answer aloud using the microphone or type your response..."
                />
                <div className="flex flex-wrap justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleFinishEarly}
                    disabled={busy}
                    className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC]"
                  >
                    Finish &amp; View Evaluation
                  </button>
                  <button
                    type="submit"
                    disabled={busy || !transcript.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#60A5FA] to-[#A78BFA] px-5 py-2 text-xs font-semibold text-[#090D18] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {busy ? "Evaluating Answer..." : "Submit Answer"}
                  </button>
                </div>
              </form>

              {lastEval && (
                <div className="rounded-xl border border-[#4ADE80]/30 bg-[#4ADE80]/5 p-3.5 text-xs">
                  <div className="font-semibold text-[#4ADE80]">
                    Previous Answer Snapshot: {lastEval.wpm} WPM · {lastEval.word_count} words ·{" "}
                    {lastEval.hesitation_events} hesitation(s)
                  </div>
                  <p className="mt-1 text-[#94A3B8]">
                    Stronger framing: <span className="text-[#F8FAFC]">{lastEval.stronger_alternative}</span>
                  </p>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
