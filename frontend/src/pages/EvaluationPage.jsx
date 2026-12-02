import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertCircle, AlertTriangle, ClipboardCheck, Clock, Eye, MessageSquare, Sparkles } from "lucide-react";
import { fetchInterviewDetail, fetchInterviewHistory } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { Badge } from "../components/ui/Badge";
import { Card, CardHeader } from "../components/ui/Card";
import { RequireAuthNotice } from "../components/ui/RequireAuthNotice";

function verdictVariant(verdict) {
  if (verdict === "Strong Hire" || verdict === "Hire") return "success";
  if (verdict === "Lean No-Hire") return "warning";
  return "neutral";
}

export function EvaluationPage() {
  const { isAuthenticated } = useAuth();
  const [searchParams] = useSearchParams();
  const requestedId = searchParams.get("session");

  const [history, setHistory] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    async function load() {
      setLoading(true);
      setError("");
      try {
        const list = await fetchInterviewHistory();
        setHistory(list);
        if (requestedId) {
          const detail = await fetchInterviewDetail(requestedId);
          setSelected(detail);
        } else if (list.length > 0) {
          setSelected(list[0]);
        }
      } catch (err) {
        setError(err.message || "Unable to load interview evaluations.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [isAuthenticated, requestedId]);

  if (!isAuthenticated) return <RequireAuthNotice title="Interview Evaluation" />;
  if (loading) return <div className="h-72 animate-pulse rounded-2xl bg-[#151E30]" />;

  const report = selected?.summary_report || {};
  const fullTranscript = report.full_transcript || [];
  const measuredTotals = report.measured_totals || {};
  const hiringVerdict = report.hiring_bar_verdict || "Unrated";
  const visionSummary = report.vision_summary || null;
  const lookAwayTimeline = report.look_away_timeline || [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-2xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-4 py-3 text-xs text-[#FBBF24]">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader
            title="Interview History"
            subtitle="Strict rubric evaluations"
            badge={<ClipboardCheck className="h-4 w-4 text-[#60A5FA]" aria-hidden="true" />}
          />
          {history.length === 0 ? (
            <p className="text-xs text-[#94A3B8]">
              No completed interviews yet. Join a Live Video Call in AI Interview Studio.
            </p>
          ) : (
            <div className="space-y-2">
              {history.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelected(item)}
                  className={`w-full rounded-xl border p-3 text-left text-xs transition-colors ${
                    selected?.id === item.id
                      ? "border-[#60A5FA] bg-[#60A5FA]/15"
                      : "border-white/[0.07] bg-[#090D18]/50 hover:border-white/20"
                  }`}
                >
                  <div className="font-semibold text-[#F8FAFC]">{item.title}</div>
                  <div className="mt-1 flex items-center justify-between text-[#94A3B8]">
                    <span>{item.interview_type}</span>
                    <span
                      className={`font-semibold ${
                        (item.overall_score ?? 0) >= 65
                          ? "text-[#4ADE80]"
                          : (item.overall_score ?? 0) >= 45
                          ? "text-[#FBBF24]"
                          : "text-rose-400"
                      }`}
                    >
                      {item.overall_score !== null ? `${item.overall_score}/100` : item.status}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>

        <div className="space-y-6 lg:col-span-2">
          {!selected ? (
            <Card>
              <CardHeader
                title="Select an Interview"
                subtitle="Full timestamped transcript and per-turn evaluation will appear here"
              />
            </Card>
          ) : (
            <>
              <Card>
                <CardHeader
                  title={selected.title}
                  subtitle={`${selected.interview_type} · ${selected.answers?.length || 0} evaluated answer(s)`}
                  badge={<Badge variant={verdictVariant(hiringVerdict)}>Verdict: {hiringVerdict}</Badge>}
                />

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-[#25334C] bg-[#090D18]/80 p-3">
                    <div className="text-[11px] text-[#94A3B8]">Overall Score</div>
                    <div className="font-display tabular-nums text-xl font-bold text-[#60A5FA]">
                      {selected.overall_score ?? "—"}/100
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#25334C] bg-[#090D18]/80 p-3">
                    <div className="text-[11px] text-[#94A3B8]">Technical [Est]</div>
                    <div className="font-display tabular-nums text-xl font-bold text-[#A78BFA]">
                      {selected.technical_score ?? "—"}/100
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#25334C] bg-[#090D18]/80 p-3">
                    <div className="text-[11px] text-[#94A3B8]">Communication [Est]</div>
                    <div className="font-display tabular-nums text-xl font-bold text-[#4ADE80]">
                      {selected.communication_score ?? "—"}/100
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#25334C] bg-[#090D18]/80 p-3">
                    <div className="text-[11px] text-[#94A3B8]">Times Stuck / Fillers</div>
                    <div className="font-display tabular-nums text-xl font-bold text-[#FBBF24]">
                      {measuredTotals.total_hesitations ?? 0} / {measuredTotals.total_fillers ?? 0}
                    </div>
                  </div>
                </div>

                {/* Score Stepper + Speech Pace Tick Meter (#090D18 / #1B263B Tokens) */}
                {(() => {
                  const ov = selected.overall_score ?? 0;
                  const tech = selected.technical_score ?? 0;
                  const comm = selected.communication_score ?? 0;
                  const wpm = Math.round(measuredTotals.avg_wpm ?? 0);
                  const idealMin = 120;
                  const idealMax = 155;
                  const wpmPct = Math.max(4, Math.min(96, Math.round(((wpm || 135) / 210) * 100)));
                  const bandText =
                    ov >= 80 ? "Strong (C1+)" : ov >= 65 ? "Proficient (B2)" : ov >= 45 ? "Developing (B1)" : "Needs Work (A2)";
                  return (
                    <div className="mt-4 space-y-4 rounded-2xl border border-[#25334C] bg-[#0C1220] p-4">
                      {/* Level Stepper (A1 -> A2 -> B1 -> Score -> C1 -> C2) */}
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-[#F8FAFC]">Band: {bandText}</span>
                        <span className="tabular-nums font-semibold text-[#60A5FA]">{ov}% overall</span>
                      </div>
                      <div className="flex items-center justify-between gap-1 text-[10px]">
                        {["A1", "A2", "B1", `${ov}%`, "C1", "C2"].map((step, i) => {
                          const isScore = i === 3;
                          const reached = i < 3 ? ov >= (i + 1) * 20 : i === 4 ? ov >= 75 : i === 5 ? ov >= 90 : true;
                          return (
                            <div key={step} className="flex flex-1 flex-col items-center gap-1">
                              <span
                                className={`flex items-center justify-center rounded-full tabular-nums font-semibold ${
                                  isScore
                                    ? "h-8 w-8 border-2 border-[#60A5FA] bg-[#60A5FA]/20 text-[#F8FAFC]"
                                    : reached
                                    ? "h-6 w-6 bg-[#A78BFA]/20 text-[#A78BFA]"
                                    : "h-6 w-6 border border-[#25334C] text-[#94A3B8]"
                                }`}
                              >
                                {isScore ? `${ov}%` : reached ? "✓" : "•"}
                              </span>
                              <span className="text-[#94A3B8]">{isScore ? "Score" : step}</span>
                            </div>
                          );
                        })}
                      </div>

                      {/* Multi-Metric Fluency Bars + Speech Pace Tick Gauge */}
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-2 rounded-xl border border-[#25334C] bg-[#1B263B]/65 p-3">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-[#94A3B8]">Technical Accuracy [Est]</span>
                            <span className="tabular-nums font-semibold text-[#A78BFA]">{tech}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#090D18]">
                            <div className="h-full rounded-full bg-[#A78BFA]" style={{ width: `${tech}%` }} />
                          </div>
                          <div className="flex justify-between text-[11px]">
                            <span className="text-[#94A3B8]">Communication Clarity [Est]</span>
                            <span className="tabular-nums font-semibold text-[#4ADE80]">{comm}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#090D18]">
                            <div className="h-full rounded-full bg-[#4ADE80]" style={{ width: `${comm}%` }} />
                          </div>
                        </div>

                        <div className="flex flex-col justify-between rounded-xl border border-[#25334C] bg-[#1B263B]/65 p-3">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold uppercase tracking-wide text-[#94A3B8]">
                              Speech Pace [Measured]
                            </span>
                            <span className="tabular-nums font-semibold text-[#60A5FA]">
                              {wpm > 0 ? `${wpm} WPM` : "—"}
                            </span>
                          </div>
                          <div className="my-2">
                            <div className="relative h-3 w-full overflow-hidden rounded-full bg-[#090D18]">
                              <div
                                className="absolute inset-y-0 bg-[#4ADE80]/30"
                                style={{ left: "57%", width: "17%" }}
                                title="Ideal 120–155 WPM"
                              />
                              <div
                                className="absolute top-0 h-3 w-2 -translate-x-1/2 rounded-full bg-[#60A5FA] shadow"
                                style={{ left: `${wpmPct}%` }}
                              />
                            </div>
                          </div>
                          <div className="flex justify-between text-[10px] text-[#94A3B8]">
                            <span>Ideal: {idealMin}–{idealMax} WPM</span>
                            <span>
                              {wpm === 0
                                ? "No speech rate logged"
                                : wpm > idealMax
                                ? "Slightly fast — slow down"
                                : wpm < idealMin
                                ? "Slow pace — stay steady"
                                : "Balanced pace"}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </Card>

              {/* Camera Presence & Eye-Contact Report */}
              {(visionSummary || lookAwayTimeline.length > 0) && (
                <Card>
                  <CardHeader
                    title="Camera Presence & Eye-Contact Report"
                    subtitle="Client-side MediaPipe Face Landmarker measurements captured during the live video call"
                    badge={<Eye className="h-4 w-4 text-[#4ADE80]" aria-hidden="true" />}
                  />
                  {visionSummary && (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-xl border border-white/10 bg-[#090D18]/70 p-3">
                        <div className="text-[11px] text-[#94A3B8]">Eye Contact [Est]</div>
                        <div
                          className={`font-display text-xl font-bold ${
                            (visionSummary.eye_contact_pct ?? 0) >= 70
                              ? "text-[#4ADE80]"
                              : (visionSummary.eye_contact_pct ?? 0) >= 45
                              ? "text-[#FBBF24]"
                              : "text-rose-400"
                          }`}
                        >
                          {visionSummary.eye_contact_pct ?? 0}%
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-[#090D18]/70 p-3">
                        <div className="text-[11px] text-[#94A3B8]">Face in Frame</div>
                        <div className="font-display text-xl font-bold text-[#60A5FA]">
                          {visionSummary.face_present_pct ?? 0}%
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-[#090D18]/70 p-3">
                        <div className="text-[11px] text-[#94A3B8]">Head Stability</div>
                        <div className="font-display text-xl font-bold text-[#A78BFA]">
                          {visionSummary.head_stability_pct ?? 0}%
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-[#090D18]/70 p-3">
                        <div className="text-[11px] text-[#94A3B8]">Frames Analyzed</div>
                        <div className="font-display text-xl font-bold text-[#F8FAFC]">
                          {visionSummary.frames_analyzed ?? "—"}
                        </div>
                      </div>
                    </div>
                  )}

                  {lookAwayTimeline.length > 0 && (
                    <div className="mt-4 space-y-2">
                      <div className="text-xs font-semibold text-[#94A3B8]">
                        Look-Away / Off-Camera Timestamps ({lookAwayTimeline.length})
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {lookAwayTimeline.map((item, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/25 bg-amber-400/10 px-2.5 py-1 text-[11px] text-amber-300"
                          >
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            <span className="font-mono font-semibold">{item.at || "—"}</span>
                            <span className="text-amber-200/90">{item.hint || "Looked away"}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </Card>
              )}

              {/* Full Timestamped Session Transcript */}
              {fullTranscript.length > 0 && (
                <Card>
                  <CardHeader
                    title="Full Timestamped Session Transcript"
                    subtitle="Every interviewer question, your spoken answer, and exact timestamps where you paused/got stuck"
                    badge={<MessageSquare className="h-4 w-4 text-[#60A5FA]" aria-hidden="true" />}
                  />
                  <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1 text-xs">
                    {fullTranscript.map((entry, idx) => {
                      const isCandidate = entry.speaker === "candidate";
                      return (
                        <div
                          key={idx}
                          className={`rounded-xl border p-3 ${
                            isCandidate
                              ? "border-[#60A5FA]/25 bg-[#60A5FA]/[0.06]"
                              : "border-white/10 bg-[#090D18]/60"
                          }`}
                        >
                          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`font-semibold ${
                                isCandidate ? "text-[#60A5FA]" : "text-[#A78BFA]"
                              }`}
                            >
                              {isCandidate ? "You (Candidate)" : "Alex Rivera (Interviewer)"}
                            </span>
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#94A3B8]">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              {entry.start_time}
                              {entry.end_time && entry.end_time !== entry.start_time
                                ? ` → ${entry.end_time}`
                                : ""}
                            </span>
                          </div>
                          <p className="leading-relaxed text-[#F8FAFC]">{entry.text}</p>
                          {entry.stuck_moments?.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {entry.stuck_moments.map((st, sIdx) => (
                                <Badge key={sIdx} variant="warning">
                                  Stuck {st.pause_sec}s @ {st.at}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </Card>
              )}

              {/* Answer-by-Answer Deep Feedback */}
              <Card>
                <CardHeader
                  title="Answer-by-Answer Critique & What You Should Have Spoken"
                  subtitle="Exact deductions, wrong word choices, timestamps, and model spoken responses"
                />
                <div className="space-y-5">
                  {selected.answers?.map((ans) => {
                    const est = ans.metrics_json?.estimates || {};
                    const meas = ans.metrics_json?.measured || {};
                    const stuck = ans.metrics_json?.stuck_moments || [];
                    const wsIssues = ans.metrics_json?.word_selection_issues || [];
                    const tsLabel = ans.metrics_json?.timestamp || `Q${ans.question_index}`;
                    const verdict = ans.metrics_json?.verdict || "";
                    const whyScore = ans.metrics_json?.why_this_score || "";
                    const fillerEntries = Object.entries(ans.filler_words || {});

                    return (
                      <div
                        key={ans.id}
                        className="space-y-3 rounded-2xl border border-white/10 bg-[#090D18]/70 p-4 text-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="blue">{tsLabel}</Badge>
                              {verdict && <Badge variant={verdictVariant(verdict)}>{verdict}</Badge>}
                              {ans.is_follow_up && <Badge variant="warning">Cross-Question</Badge>}
                            </div>
                            <div className="font-semibold text-[#F8FAFC]">
                              Q{ans.question_index}: {ans.question_text}
                            </div>
                          </div>
                        </div>

                        {whyScore && (
                          <div className="flex items-start gap-2 rounded-xl border border-[#FBBF24]/25 bg-[#FBBF24]/5 p-2.5 text-[#FBBF24]">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span>
                              <strong>Evaluator Note:</strong> {whyScore}
                            </span>
                          </div>
                        )}

                        {(ans.metrics_json?.technical_breakdown || ans.metrics_json?.communication_breakdown) && (
                          <div className="grid grid-cols-1 gap-2 rounded-xl border border-[#25334C] bg-[#0C1220] p-3 sm:grid-cols-2">
                            <div>
                              <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[#A78BFA]">
                                Technical Correctness [Est]
                              </div>
                              <div className="flex flex-wrap gap-1.5 text-[10px] tabular-nums text-[#CBD5E1]">
                                <span>Accuracy: {ans.metrics_json?.technical_breakdown?.accuracy ?? est.technical_correctness ?? "—"}%</span>
                                <span>· Concept: {ans.metrics_json?.technical_breakdown?.conceptual_understanding ?? "—"}%</span>
                                <span>· Complete: {ans.metrics_json?.technical_breakdown?.completeness ?? "—"}%</span>
                                <span>· Reasoning: {ans.metrics_json?.technical_breakdown?.problem_solving_reasoning ?? "—"}%</span>
                              </div>
                            </div>
                            <div>
                              <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[#4ADE80]">
                                Communication Quality [Est]
                              </div>
                              <div className="flex flex-wrap gap-1.5 text-[10px] tabular-nums text-[#CBD5E1]">
                                <span>Fluency: {ans.metrics_json?.communication_breakdown?.fluency ?? est.delivery ?? "—"}%</span>
                                <span>· Grammar: {ans.metrics_json?.communication_breakdown?.grammar ?? est.grammar ?? "—"}%</span>
                                <span>· Clarity: {ans.metrics_json?.communication_breakdown?.clarity ?? "—"}%</span>
                                <span>· Structure: {ans.metrics_json?.communication_breakdown?.structure ?? "—"}%</span>
                              </div>
                            </div>
                            {ans.metrics_json?.confidence_note && (
                              <div className="sm:col-span-2 text-[10px] text-[#94A3B8]">
                                {ans.metrics_json.confidence_note}
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap gap-2 text-[11px] text-[#94A3B8]">
                          <span>Measured: {meas.word_count ?? ans.word_count} words</span>
                          <span>· {meas.wpm ?? ans.wpm} WPM</span>
                          <span>· {meas.hesitation_events ?? ans.hesitation_events} stuck pauses</span>
                          <span>· {meas.pause_duration_seconds ?? ans.pause_duration_seconds}s pause time</span>
                          {fillerEntries.length > 0 && (
                            <span className="text-[#FBBF24]">
                              · Fillers: {fillerEntries.map(([k, v]) => `${k} (x${v})`).join(", ")}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {Object.entries(est).map(([k, v]) => (
                            <Badge key={k} variant="purple">
                              {k.replace("_", " ")} [Est]: {v}%
                            </Badge>
                          ))}
                        </div>

                        {stuck.length > 0 && (
                          <div className="rounded-xl border border-[#FBBF24]/25 bg-[#FBBF24]/5 p-2.5">
                            <span className="font-semibold text-[#FBBF24]">Where You Got Stuck: </span>
                            {stuck.map((s, i) => (
                              <span key={i} className="mr-2 text-[#F8FAFC]">
                                {s.at} ({s.pause_sec}s pause)
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          <div className="rounded-xl border border-white/10 bg-[#151E30]/70 p-3">
                            <div className="mb-1 font-semibold text-[#94A3B8]">What You Actually Said</div>
                            <p className="leading-relaxed text-[#F8FAFC]">{ans.transcript}</p>
                          </div>
                          <div className="rounded-xl border border-[#4ADE80]/30 bg-[#4ADE80]/5 p-3">
                            <div className="mb-1 flex items-center gap-1.5 font-semibold text-[#4ADE80]">
                              <Sparkles className="h-3.5 w-3.5" />
                              What You Should Have Spoken
                            </div>
                            <p className="leading-relaxed text-[#F8FAFC]">{ans.stronger_alternative}</p>
                          </div>
                        </div>

                        {wsIssues.length > 0 && (
                          <div className="space-y-1.5 rounded-xl border border-[#60A5FA]/25 bg-[#60A5FA]/5 p-3">
                            <div className="font-semibold text-[#60A5FA]">Wrong / Weak Word Selection</div>
                            {wsIssues.map((ws, i) => (
                              <div key={i}>
                                <span className="text-[#FBBF24] line-through">{ws.weak_phrase}</span>{" "}
                                <span className="text-[#4ADE80]">→ {ws.suggested_words}</span>
                                <span className="ml-1 text-[#94A3B8]">({ws.reason})</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {ans.mistakes?.length > 0 && (
                          <div className="space-y-1.5 rounded-xl border border-[#FBBF24]/25 bg-[#FBBF24]/5 p-3">
                            <div className="font-semibold text-[#FBBF24]">Grammar Fixes</div>
                            {ans.mistakes.map((m, i) => (
                              <div key={i}>
                                <span className="text-[#FBBF24] line-through">{m.original}</span>{" "}
                                <span className="text-[#4ADE80]">→ {m.correction}</span>
                                {m.explanation && (
                                  <span className="ml-1 text-[#94A3B8]">({m.explanation})</span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {ans.improvements?.length > 0 && (
                          <div>
                            <div className="mb-1 font-semibold text-[#A78BFA]">How to Improve Next Time</div>
                            <ul className="list-disc space-y-1 pl-4 text-[#94A3B8]">
                              {ans.improvements.map((imp) => (
                                <li key={imp}>{imp}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
