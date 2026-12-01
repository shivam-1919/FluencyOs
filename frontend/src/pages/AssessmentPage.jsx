import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, CheckCircle2, Compass, Volume2 } from "lucide-react";
import { fetchAssessmentQuestions, submitAssessment } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { speakText } from "../utils/speech";
import { Badge } from "../components/ui/Badge";
import { Card, CardHeader } from "../components/ui/Card";
import { RequireAuthNotice } from "../components/ui/RequireAuthNotice";
import { VoiceRecorderBox } from "../components/speech/VoiceRecorderBox";

export function AssessmentPage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [questions, setQuestions] = useState([]);
  const [readSentence, setReadSentence] = useState("");
  const [speakingPrompt, setSpeakingPrompt] = useState("");
  const [answers, setAnswers] = useState({});
  const [readTranscript, setReadTranscript] = useState("");
  const [readMetrics, setReadMetrics] = useState({ durationSeconds: 8 });
  const [speakingTranscript, setSpeakingTranscript] = useState("");
  const [speakingMetrics, setSpeakingMetrics] = useState({ durationSeconds: 30 });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    fetchAssessmentQuestions()
      .then((res) => {
        setQuestions(res.questions || []);
        setReadSentence(res.read_aloud_sentence);
        setSpeakingPrompt(res.speaking_prompt);
      })
      .catch((err) => setError(err.message || "Failed to load diagnostic."))
      .finally(() => setLoading(false));
  }, [isAuthenticated]);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const res = await submitAssessment({
        answers,
        read_aloud_transcript: readTranscript,
        read_aloud_duration_seconds: readMetrics.durationSeconds,
        speaking_transcript: speakingTranscript,
        speaking_duration_seconds: speakingMetrics.durationSeconds,
      });
      setResult(res);
    } catch (err) {
      setError(err.message || "Failed to submit assessment.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!isAuthenticated) return <RequireAuthNotice title="Initial CEFR Assessment" />;
  if (loading) return <div className="h-72 animate-pulse rounded-2xl bg-[#151E30]" />;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Card>
        <CardHeader
          title="Initial CEFR Baseline Diagnostic (A1–C2)"
          subtitle="Evaluates grammar, vocabulary, reading, listening, speaking, and pronunciation"
          badge={<Badge variant="blue">Saves Baseline</Badge>}
        />
        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 p-3 text-xs text-[#FBBF24]">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </div>
        )}

        {result ? (
          <div className="space-y-5">
            <div className="rounded-2xl border border-[#4ADE80]/35 bg-[#4ADE80]/10 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <Badge variant="success">Baseline Saved</Badge>
                  <h3 className="font-display mt-2 text-2xl font-bold text-[#F8FAFC]">
                    Estimated CEFR Level: {result.cefr_level} ({result.overall_score}/100)
                  </h3>
                </div>
                <Compass className="h-8 w-8 text-[#4ADE80]" aria-hidden="true" />
              </div>
              <p className="mt-2 text-sm text-[#F8FAFC]/90">{result.summary_notes}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {[
                ["Grammar", `${result.grammar_score}%`],
                ["Vocabulary", `${result.vocabulary_score}%`],
                ["Reading", `${result.reading_score}%`],
                ["Listening", `${result.listening_score}%`],
                ["Speaking", `${result.speaking_score}%`],
                ["Pronunciation (Est.)", `${result.pronunciation_estimate}%`],
              ].map(([label, val]) => (
                <div key={label} className="rounded-xl border border-white/10 bg-[#090D18]/70 p-3">
                  <div className="text-xs text-[#94A3B8]">{label}</div>
                  <div className="mt-1 font-display text-xl font-bold text-[#60A5FA]">{val}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => navigate("/")}
                className="rounded-xl bg-[#60A5FA] px-4 py-2 text-xs font-semibold text-[#090D18]"
              >
                View Updated Dashboard
              </button>
              <button
                type="button"
                onClick={() => setResult(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-[#F8FAFC]"
              >
                Retake Diagnostic
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {questions.map((q, idx) => (
              <div key={q.id} className="rounded-xl border border-white/[0.08] bg-[#090D18]/60 p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="purple">
                    Q{idx + 1} · {q.section.toUpperCase()}
                  </Badge>
                  {q.audio_script && (
                    <button
                      type="button"
                      onClick={() => speakText(q.audio_script)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#60A5FA]/20 px-3 py-1 text-xs font-semibold text-[#60A5FA]"
                    >
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Play Audio Clip
                    </button>
                  )}
                </div>
                {q.passage && (
                  <p className="mb-3 rounded-lg border border-white/5 bg-[#151E30]/70 p-3 text-xs leading-relaxed text-[#94A3B8]">
                    {q.passage}
                  </p>
                )}
                <p className="mb-3 text-sm font-medium text-[#F8FAFC]">{q.prompt}</p>
                <div className="space-y-2">
                  {q.options.map((opt, oIdx) => (
                    <label
                      key={opt}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-xs transition-colors ${
                        answers[q.id] === oIdx
                          ? "border-[#60A5FA] bg-[#60A5FA]/15 text-[#F8FAFC]"
                          : "border-white/10 bg-[#151E30]/60 text-[#94A3B8] hover:text-[#F8FAFC]"
                      }`}
                    >
                      <input
                        type="radio"
                        name={q.id}
                        checked={answers[q.id] === oIdx}
                        onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}

            <div className="rounded-xl border border-white/[0.08] bg-[#090D18]/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge variant="blue">Read Aloud · Pronunciation Check</Badge>
                <button
                  type="button"
                  onClick={() => speakText(readSentence)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#60A5FA]"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Hear Reference
                </button>
              </div>
              <p className="rounded-lg bg-[#151E30] p-3 text-sm font-medium text-[#F8FAFC]">
                "{readSentence}"
              </p>
              <VoiceRecorderBox
                value={readTranscript}
                onChange={setReadTranscript}
                onMetricsChange={setReadMetrics}
                rows={2}
                placeholder="Record yourself reading the sentence above aloud..."
              />
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#090D18]/60 p-4 space-y-3">
              <Badge variant="success">Open Speaking Prompt</Badge>
              <p className="text-sm font-medium text-[#F8FAFC]">{speakingPrompt}</p>
              <VoiceRecorderBox
                value={speakingTranscript}
                onChange={setSpeakingTranscript}
                onMetricsChange={setSpeakingMetrics}
                rows={3}
                placeholder="Record your 3–4 sentence spoken introduction..."
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#60A5FA] to-[#A78BFA] px-5 py-3 text-sm font-semibold text-[#090D18] disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {submitting ? "Evaluating & Saving Baseline..." : "Complete & Save Initial Assessment"}
            </button>
          </form>
        )}
      </Card>
    </div>
  );
}
