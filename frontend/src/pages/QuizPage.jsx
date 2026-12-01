import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, RefreshCw, Volume2, XCircle } from "lucide-react";
import { fetchDailyQuiz, submitDailyQuiz } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { speakText } from "../utils/speech";
import { Badge } from "../components/ui/Badge";
import { Card, CardHeader } from "../components/ui/Card";
import { RequireAuthNotice } from "../components/ui/RequireAuthNotice";

export function QuizPage() {
  const { isAuthenticated } = useAuth();
  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const loadQuiz = useCallback(async () => {
    setLoading(true);
    setError("");
    setResult(null);
    setAnswers({});
    try {
      const res = await fetchDailyQuiz();
      setQuiz(res);
    } catch (err) {
      setError(err.message || "Failed to load daily quiz.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) loadQuiz();
    else setLoading(false);
  }, [isAuthenticated, loadQuiz]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!quiz) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await submitDailyQuiz({
        question_ids: quiz.questions.map((q) => q.id),
        answers,
      });
      setResult(res);
    } catch (err) {
      setError(err.message || "Failed to submit quiz.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!isAuthenticated) return <RequireAuthNotice title="Daily Quiz & Mistake Revision" />;
  if (loading && !quiz) return <div className="h-72 animate-pulse rounded-2xl bg-[#151E30]" />;

  const feedbackMap = Object.fromEntries(
    (result?.feedback || []).map((f) => [f.id, f])
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Card>
        <CardHeader
          title="Adaptive Daily Quiz"
          subtitle="Grammar, vocabulary, sentence formation, listening, and automatic spaced-repetition revision"
          badge={
            quiz?.revision_count > 0 ? (
              <Badge variant="warning">{quiz.revision_count} Revision Item(s)</Badge>
            ) : (
              <Badge variant="blue">Fresh Drill</Badge>
            )
          }
          action={
            <button
              type="button"
              onClick={loadQuiz}
              className="inline-flex items-center gap-1 rounded-xl border border-white/10 px-3 py-1.5 text-xs font-medium text-[#F8FAFC]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Reload Quiz
            </button>
          }
        />

        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 p-3 text-xs text-[#FBBF24]">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </div>
        )}

        {result && (
          <div className="mb-5 rounded-2xl border border-[#60A5FA]/30 bg-[#60A5FA]/10 p-4">
            <div className="font-display text-lg font-bold text-[#F8FAFC]">
              Score: {result.correct_count}/{result.total_questions} ({result.score_pct}%)
            </div>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Mistakes have been queued in spaced repetition; correct revision answers advanced your interval.
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {quiz?.questions?.map((q, idx) => {
            const fb = feedbackMap[q.id];
            return (
              <div key={q.id} className="rounded-xl border border-white/[0.08] bg-[#090D18]/60 p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant={q.is_revision ? "warning" : "purple"}>
                      Q{idx + 1} · {q.category}
                    </Badge>
                  </div>
                  {q.audio_script && (
                    <button
                      type="button"
                      onClick={() => speakText(q.audio_script)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#60A5FA]/20 px-2.5 py-1 text-xs font-semibold text-[#60A5FA]"
                    >
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Play Audio
                    </button>
                  )}
                </div>
                <p className="mb-3 text-sm font-medium text-[#F8FAFC]">{q.prompt}</p>
                <div className="space-y-2">
                  {q.options.map((opt, oIdx) => (
                    <label
                      key={`${q.id}-${oIdx}`}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-xs ${
                        answers[q.id] === oIdx
                          ? "border-[#60A5FA] bg-[#60A5FA]/15 text-[#F8FAFC]"
                          : "border-white/10 bg-[#151E30]/60 text-[#94A3B8]"
                      }`}
                    >
                      <input
                        type="radio"
                        name={q.id}
                        disabled={Boolean(result)}
                        checked={answers[q.id] === oIdx}
                        onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
                {fb && (
                  <div
                    className={`mt-3 flex items-start gap-2 rounded-lg p-2.5 text-xs ${
                      fb.correct
                        ? "bg-[#4ADE80]/10 text-[#4ADE80]"
                        : "bg-[#FBBF24]/10 text-[#FBBF24]"
                    }`}
                  >
                    {fb.correct ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <span>{fb.explanation}</span>
                  </div>
                )}
              </div>
            );
          })}

          {!result && (
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-gradient-to-r from-[#60A5FA] to-[#A78BFA] px-5 py-3 text-xs font-semibold text-[#090D18] disabled:opacity-50"
            >
              {submitting ? "Grading & Updating Spaced Repetition..." : "Submit Daily Quiz"}
            </button>
          )}
        </form>
      </Card>
    </div>
  );
}
