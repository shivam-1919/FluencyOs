import { useCallback, useEffect, useState } from "react";
import { AlertCircle, BookOpen, RefreshCw, Volume2 } from "lucide-react";
import { fetchReadingPassage, submitReadingSession } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { speakText } from "../utils/speech";
import { Badge } from "../components/ui/Badge";
import { Card, CardHeader } from "../components/ui/Card";
import { RequireAuthNotice } from "../components/ui/RequireAuthNotice";
import { VoiceRecorderBox } from "../components/speech/VoiceRecorderBox";

export function ReadingPage() {
  const { isAuthenticated } = useAuth();
  const [level, setLevel] = useState("Auto");
  const [passage, setPassage] = useState(null);
  const [transcript, setTranscript] = useState("");
  const [metrics, setMetrics] = useState({ durationSeconds: 20, hesitationEvents: 0 });
  const [evaluation, setEvaluation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const loadPassage = useCallback(async (selectedLevel = level) => {
    setLoading(true);
    setError("");
    setEvaluation(null);
    setTranscript("");
    try {
      const res = await fetchReadingPassage(undefined, selectedLevel);
      setPassage(res);
    } catch (err) {
      setError(err.message || "Failed to generate passage.");
    } finally {
      setLoading(false);
    }
  }, [level]);

  useEffect(() => {
    if (isAuthenticated) loadPassage();
    else setLoading(false);
  }, [isAuthenticated, loadPassage]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!passage) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await submitReadingSession({
        title: passage.title,
        cefr_level: passage.cefr_level,
        topic: passage.topic,
        passage_text: passage.passage_text,
        spoken_transcript: transcript,
        duration_seconds: metrics.durationSeconds,
        pause_count: metrics.hesitationEvents,
        difficult_words: passage.difficult_words || [],
      });
      setEvaluation(res);
    } catch (err) {
      setError(err.message || "Failed to evaluate reading session.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!isAuthenticated) return <RequireAuthNotice title="Reading Studio" />;
  if (loading && !passage) return <div className="h-72 animate-pulse rounded-2xl bg-[#151E30]" />;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Card>
        <CardHeader
          title={passage?.title || "Reading Studio"}
          subtitle={`${passage?.topic || "Technical"} · Level ${passage?.cefr_level || "B1"} · ${passage?.word_count || 0} words`}
          badge={<Badge variant="blue">{passage?.source}</Badge>}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-[#25334C] bg-[#090D18] p-0.5 text-[11px]">
                {["Auto", "A2", "B1", "B2", "C1"].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      setLevel(lvl);
                      loadPassage(lvl);
                    }}
                    className={`rounded-lg px-2 py-1 font-medium transition-colors ${
                      level === lvl
                        ? "bg-[#60A5FA] text-[#090D18]"
                        : "text-[#94A3B8] hover:text-[#F8FAFC]"
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => speakText(passage?.passage_text)}
                className="inline-flex items-center gap-1 rounded-xl border border-white/10 px-3 py-1.5 text-xs font-medium text-[#60A5FA]"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                Listen
              </button>
              <button
                type="button"
                onClick={() => loadPassage(level)}
                className="inline-flex items-center gap-1 rounded-xl border border-white/10 px-3 py-1.5 text-xs font-medium text-[#F8FAFC]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                New Passage
              </button>
            </div>
          }
        />

        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 p-3 text-xs text-[#FBBF24]">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </div>
        )}

        <div className="rounded-2xl border border-white/10 bg-[#090D18]/70 p-5">
          <p className="text-base leading-relaxed text-[#F8FAFC]">
            {passage?.passage_text}
          </p>
        </div>

        {passage?.difficult_words?.length > 0 && (
          <div className="mt-4">
            <div className="mb-2 text-xs font-semibold text-[#94A3B8] uppercase">
              Difficult Words &amp; Pronunciation Tips
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {passage.difficult_words.map((dw) => (
                <div
                  key={dw.word}
                  className="rounded-xl border border-white/[0.07] bg-[#090D18]/50 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#60A5FA]">{dw.word}</span>
                    <button
                      type="button"
                      onClick={() => speakText(dw.word, { rate: 0.85 })}
                      className="rounded-md bg-[#60A5FA]/15 px-2 py-0.5 text-[11px] text-[#60A5FA]"
                    >
                      Hear
                    </button>
                  </div>
                  <div className="mt-1 text-[#A78BFA]">{dw.syllables}</div>
                  <p className="mt-1 text-[#94A3B8]">{dw.tip}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader
          title="Read Aloud & Analyze"
          subtitle="Record your voice while reading the passage above"
          badge={<BookOpen className="h-4 w-4 text-[#60A5FA]" aria-hidden="true" />}
        />
        <form onSubmit={handleSubmit} className="space-y-4">
          <VoiceRecorderBox
            value={transcript}
            onChange={setTranscript}
            onMetricsChange={setMetrics}
            placeholder="Start recording and read the passage aloud..."
          />
          <button
            type="submit"
            disabled={submitting || !transcript.trim()}
            className="rounded-xl bg-gradient-to-r from-[#60A5FA] to-[#A78BFA] px-5 py-2.5 text-xs font-semibold text-[#090D18] disabled:opacity-50"
          >
            {submitting ? "Analyzing Reading..." : "Analyze Reading Speed & Accuracy"}
          </button>
        </form>

        {evaluation && (
          <div className="mt-5 space-y-3 rounded-2xl border border-[#4ADE80]/30 bg-[#4ADE80]/5 p-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-[#090D18]/70 p-3">
                <div className="text-[11px] text-[#94A3B8]">Speed (Measured)</div>
                <div className="font-display text-lg font-bold text-[#60A5FA]">{evaluation.wpm} WPM</div>
              </div>
              <div className="rounded-xl bg-[#090D18]/70 p-3">
                <div className="text-[11px] text-[#94A3B8]">Pauses</div>
                <div className="font-display text-lg font-bold text-[#FBBF24]">{evaluation.pause_count}</div>
              </div>
              <div className="rounded-xl bg-[#090D18]/70 p-3">
                <div className="text-[11px] text-[#94A3B8]">Match (Estimate)</div>
                <div className="font-display text-lg font-bold text-[#4ADE80]">{evaluation.accuracy_pct}%</div>
              </div>
            </div>
            <p className="text-xs text-[#F8FAFC]">{evaluation.feedback_notes}</p>
            <p className="text-xs text-[#94A3B8]">{evaluation.pronunciation_note}</p>
          </div>
        )}
      </Card>
    </div>
  );
}
