import { useEffect, useRef, useState } from "react";
import { Mic, Square, Volume2 } from "lucide-react";
import { transcribeAudioBlob } from "../../api/client";
import {
  createSpeechRecognizer,
  isSpeechRecognitionSupported,
} from "../../utils/speech";

export function VoiceRecorderBox({
  value,
  onChange,
  onMetricsChange,
  placeholder = "Click 'Start Recording' and speak clearly, or type/edit your transcript here...",
  rows = 4,
}) {
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [hesitationEvents, setHesitationEvents] = useState(0);
  const [pauseDurationSeconds, setPauseDurationSeconds] = useState(0);
  const [audioUrl, setAudioUrl] = useState(null);
  const [micWarning, setMicWarning] = useState("");

  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const startTimeRef = useRef(null);
  const liveTranscriptRef = useRef("");

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  useEffect(() => {
    if (onMetricsChange) {
      onMetricsChange({
        durationSeconds: Math.max(1, elapsedSeconds),
        hesitationEvents,
        pauseDurationSeconds,
      });
    }
  }, [elapsedSeconds, hesitationEvents, pauseDurationSeconds, onMetricsChange]);

  async function startRecording() {
    setMicWarning("");
    setElapsedSeconds(0);
    setHesitationEvents(0);
    setPauseDurationSeconds(0);
    liveTranscriptRef.current = "";
    startTimeRef.current = Date.now();

    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeCandidate = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : MediaRecorder.isTypeSupported("audio/mp4")
        ? "audio/mp4"
        : "";
      const recorder = mimeCandidate
        ? new MediaRecorder(stream, { mimeType: mimeCandidate })
        : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        const mime = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mime });
        setAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());

        if (!liveTranscriptRef.current.trim() && blob.size > 0) {
          setTranscribing(true);
          try {
            const res = await transcribeAudioBlob(blob);
            if (res?.transcript) {
              liveTranscriptRef.current = res.transcript;
              onChange(res.transcript);
              setMicWarning("");
            }
          } catch (err) {
            setMicWarning(
              err.message || "Audio recorded; live transcription unavailable, please type below."
            );
          } finally {
            setTranscribing(false);
          }
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
    } catch {
      setMicWarning(
        "Microphone audio recording unavailable or blocked; you can still type or paste your response."
      );
    }

    if (isSpeechRecognitionSupported()) {
      const rec = createSpeechRecognizer({
        onTranscript: (text) => {
          liveTranscriptRef.current = text;
          onChange(text);
        },
        onPauseDetected: (gapSec) => {
          setHesitationEvents((prev) => prev + 1);
          setPauseDurationSeconds((prev) => Number((prev + gapSec).toFixed(1)));
        },
        onError: (err) => {
          if (err === "not-allowed") {
            setMicWarning("Microphone permission denied; type your response manually.");
          }
        },
      });
      if (rec) {
        recognitionRef.current = rec;
        try {
          rec.start();
        } catch {
          // ignore double-start
        }
      }
    } else {
      setMicWarning(
        "Browser live SpeechRecognition is unavailable; audio will be transcribed on the server when you stop."
      );
    }

    timerRef.current = setInterval(() => {
      setElapsedSeconds(Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000)));
    }, 500);
    setRecording(true);
  }

  function stopRecording() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (startTimeRef.current) {
      setElapsedSeconds(Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000)));
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {!recording ? (
            <button
              type="button"
              disabled={transcribing}
              onClick={startRecording}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#60A5FA] px-3.5 py-2 text-xs font-semibold text-[#090D18] hover:opacity-90 disabled:opacity-50"
            >
              <Mic className="h-3.5 w-3.5" aria-hidden="true" />
              {transcribing ? "Transcribing..." : "Start Recording"}
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#FBBF24] px-3.5 py-2 text-xs font-semibold text-[#090D18] hover:opacity-90"
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              Stop ({elapsedSeconds}s)
            </button>
          )}
          <span className="text-xs text-[#94A3B8]">
            Elapsed: <strong className="text-[#F8FAFC]">{elapsedSeconds}s</strong> · Pauses:{" "}
            <strong className="text-[#F8FAFC]">{hesitationEvents}</strong>
          </span>
        </div>
        {audioUrl && (
          <div className="flex items-center gap-2">
            <Volume2 className="h-3.5 w-3.5 text-[#4ADE80]" aria-hidden="true" />
            <audio controls src={audioUrl} className="h-8 max-w-[220px]" />
          </div>
        )}
      </div>

      {micWarning && (
        <p className="text-xs text-[#FBBF24]">{micWarning}</p>
      )}

      <textarea
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-white/10 bg-[#090D18] p-3 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/50"
      />
    </div>
  );
}
