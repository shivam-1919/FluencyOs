import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Mic, RefreshCw } from "lucide-react";
import {
  fetchSpeakingChallenge,
  fetchSpeakingHistory,
  submitSpeakingSession,
} from "../api/client";
import { useAuth } from "../context/AuthContext";
import { Badge } from "../components/ui/Badge";
import { Card, CardHeader } from "../components/ui/Card";
import { RequireAuthNotice } from "../components/ui/RequireAuthNotice";
import { VoiceRecorderBox } from "../components/speech/VoiceRecorderBox";

export function SpeakingPage() {
  const { isAuthenticated } = useAuth();
  const [challenge, setChallenge] = useState(null);
  const [history, setHistory] = useState([]);
  const [transcript, setTranscript] = useState("");
  const [metrics, setMetrics] = useState({
    durationSeconds: 30,
    hesitationEvents: 0,
    pauseDurationSeconds: 0,
  });
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [ch, hist] = await Promise.all([
        fetchSpeakingChallenge(),
        fetchSpeakingHistory(),
      ]);
      setChallenge(ch);
      setHistory(hist);
    } catch (err) {
      setError(err.message || "Failed to load speaking challenge.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) loadData();
    else setLoading(false);
  }, [isAuthenticated, loadData]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!challenge || !transcript.trim()) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await submitSpeakingSession({
        prompt_title: challenge.title,
        prompt_text: challenge.prompt_text,
        category: challenge.category,
        transcript,
        duration_seconds: metrics.durationSeconds,
        hesitation_events: metrics.hesitationEvents,
        pause_duration_seconds: metrics.pauseDurationSeconds,
      });
      setAnalysis(res);
      setHistory((prev) => [res, ...prev]);
    } catch (err) {
      setError(err.message || "Failed to analyze speaking response.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!isAuthenticated) return <RequireAuthNotice title="Speaking Studio" />;
  if (loading && !challenge) return <div className="h-72 animate-pulse rounded-2xl bg-[#151E30]" />;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Card>
        <CardHeader
          title={challenge?.title || "Daily Speaking Challenge"}
          subtitle={`${challenge?.category || "Fluency"} · Target ~${challenge?.target_duration_seconds || 60}s`}
          badge={<Badge variant="purple">{challenge?.source}</Badge>}
          action={
            <button
              type="button"
              onClick={async () => {
                setAnalysis(null);
                setTranscript("");
                const ch = await fetchSpeakingChallenge();
                setChallenge(ch);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-white/10 px-3 py-1.5 text-xs font-medium text-[#F8FAFC]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              New Prompt
            </button>
          }
        />

        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 p-3 text-xs text-[#FBBF24]">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </div>
        )}

        <div className="mb-4 rounded-2xl border border-white/10 bg-[#090D18]/70 p-4">
          <p className="text-sm leading-relaxed text-[#F8FAFC]">{challenge?.prompt_text}</p>
          {challenge?.hints?.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {challenge.hints.map((hint) => (
                <Badge key={hint} variant="blue">
                  {hint}
                </Badge>
              ))}
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <VoiceRecorderBox
            value={transcript}
            onChange={setTranscript}
            onMetricsChange={setMetrics}
            placeholder="Record your spoken answer or type/refine your transcript..."
          />
          <button
            type="submit"
            disabled={submitting || !transcript.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#60A5FA] to-[#A78BFA] px-5 py-2.5 text-xs font-semibold text-[#090D18] disabled:opacity-50"
          >
            <Mic className="h-4 w-4" aria-hidden="true" />
            {submitting ? "Analyzing Speech & Grammar..." : "Analyze Speaking Session"}
          </button>
        </form>
      </Card>

      {analysis && (
        <Card>
          <CardHeader
            title="Speaking Analysis Report"
            subtitle="Measured metrics combined with coaching suggestions"
            badge={<Badge variant="success">Fluency {analysis.fluency_score}/100</Badge>}
          />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              ["Words", analysis.word_count],
              ["Speed (WPM)", analysis.wpm],
              ["Fillers", analysis.filler_count],
              ["Times Stuck", analysis.hesitation_events],
              ["Vocab Ratio", analysis.vocabulary_diversity],
            ].map(([label, val]) => (
              <div key={label} className="rounded-xl border border-white/10 bg-[#090D18]/70 p-3">
                <div className="text-[11px] text-[#94A3B8]">{label}</div>
                <div className="font-display mt-1 text-lg font-bold text-[#60A5FA]">{val}</div>
              </div>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-[#090D18]/60 p-4 text-xs">
              <div className="mb-1.5 font-semibold text-[#4ADE80]">Clean / Corrected Version</div>
              <p className="leading-relaxed text-[#F8FAFC]">{analysis.corrected_answer}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#090D18]/60 p-4 text-xs">
              <div className="mb-1.5 font-semibold text-[#A78BFA]">Actionable Coaching</div>
              <ul className="list-disc space-y-1 pl-4 text-[#94A3B8]">
                {analysis.coaching_tips?.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </div>
          </div>

          {analysis.grammar_feedback?.length > 0 && (
            <div className="mt-4 space-y-2">
              <div className="text-xs font-semibold text-[#FBBF24]">Grammar &amp; Phrasing Notes</div>
              {analysis.grammar_feedback.map((g, i) => (
                <div key={i} className="rounded-xl border border-[#FBBF24]/25 bg-[#FBBF24]/5 p-3 text-xs">
                  <span className="text-[#FBBF24] line-through">{g.original}</span>{" "}
                  <span className="text-[#4ADE80]">→ {g.correction}</span>
                  <p className="mt-1 text-[#94A3B8]">{g.explanation}</p>
                </div>
              ))}
            </div>
          )}

          {analysis.word_selection_feedback?.length > 0 && (
            <div className="mt-4 space-y-2">
              <div className="text-xs font-semibold text-[#60A5FA]">Word Selection &amp; Precision</div>
              {analysis.word_selection_feedback.map((ws, i) => (
                <div key={i} className="rounded-xl border border-[#60A5FA]/25 bg-[#60A5FA]/5 p-3 text-xs">
                  <span className="text-[#FBBF24]">{ws.weak_phrase}</span>{" "}
                  <span className="text-[#4ADE80]">→ {ws.suggested_words}</span>
                  <p className="mt-1 text-[#94A3B8]">{ws.reason}</p>
                </div>
              ))}
            </div>
          )}

          {analysis.stronger_alternatives?.length > 0 && (
            <div className="mt-4 rounded-xl border border-[#A78BFA]/25 bg-[#A78BFA]/5 p-3.5 text-xs">
              <div className="mb-1.5 font-semibold text-[#A78BFA]">Stronger Alternatives</div>
              <ul className="list-disc space-y-1 pl-4 text-[#F8FAFC]">
                {analysis.stronger_alternatives.map((alt) => (
                  <li key={alt}>{alt}</li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}

      {history.length > 0 && (
        <Card>
          <CardHeader title="Recent Speaking Sessions" subtitle="Saved to SQLite" />
          <div className="space-y-2.5">
            {history.slice(0, 5).map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#090D18]/50 px-4 py-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-[#F8FAFC]">{item.prompt_title}</div>
                  <div className="text-[#94A3B8]">
                    {item.word_count} words · {item.wpm} WPM · {item.filler_count} fillers
                  </div>
                </div>
                <Badge variant="blue">Fluency {item.fluency_score}</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
