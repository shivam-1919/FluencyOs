import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ClipboardCheck } from "lucide-react";
import { fetchInterviewDetail, fetchInterviewHistory } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { Badge } from "../components/ui/Badge";
import { Card, CardHeader } from "../components/ui/Card";
import { RequireAuthNotice } from "../components/ui/RequireAuthNotice";

export function EvaluationPage() {
  const { isAuthenticated } = useAuth();
  const [searchParams] = useSearchParams();
  const requestedId = searchParams.get("session");

  const [history, setHistory] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    async function load() {
      setLoading(true);
      try {
        const list = await fetchInterviewHistory();
        setHistory(list);
        if (requestedId) {
          const detail = await fetchInterviewDetail(requestedId);
          setSelected(detail);
        } else if (list.length > 0) {
          setSelected(list[0]);
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [isAuthenticated, requestedId]);

  if (!isAuthenticated) return <RequireAuthNotice title="Interview Evaluation" />;
  if (loading) return <div className="h-72 animate-pulse rounded-2xl bg-[#151E30]" />;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader
            title="Interview History"
            subtitle="Saved evaluations"
            badge={<ClipboardCheck className="h-4 w-4 text-[#60A5FA]" aria-hidden="true" />}
          />
          {history.length === 0 ? (
            <p className="text-xs text-[#94A3B8]">
              No completed interviews yet. Run one in AI Interview Studio.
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
                    <span className="font-semibold text-[#4ADE80]">
                      {item.overall_score !== null ? `${item.overall_score}/100` : item.status}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-2">
          {!selected ? (
            <CardHeader title="Select an Interview" subtitle="Detailed per-answer breakdown will appear here" />
          ) : (
            <div className="space-y-5">
              <CardHeader
                title={selected.title}
                subtitle={`${selected.interview_type} · ${selected.answers?.length || 0} evaluated answer(s)`}
                badge={
                  <Badge variant={selected.overall_score !== null ? "success" : "blue"}>
                    Overall {selected.overall_score ?? "—"}
                  </Badge>
                }
              />

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-white/10 bg-[#090D18]/70 p-3">
                  <div className="text-[11px] text-[#94A3B8]">Overall Score</div>
                  <div className="font-display text-xl font-bold text-[#4ADE80]">
                    {selected.overall_score ?? "—"}/100
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#090D18]/70 p-3">
                  <div className="text-[11px] text-[#94A3B8]">Technical [Estimate]</div>
                  <div className="font-display text-xl font-bold text-[#60A5FA]">
                    {selected.technical_score ?? "—"}/100
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#090D18]/70 p-3">
                  <div className="text-[11px] text-[#94A3B8]">Communication [Estimate]</div>
                  <div className="font-display text-xl font-bold text-[#A78BFA]">
                    {selected.communication_score ?? "—"}/100
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                {selected.answers?.map((ans) => {
                  const est = ans.metrics_json?.estimates || {};
                  const meas = ans.metrics_json?.measured || {};
                  return (
                    <div
                      key={ans.id}
                      className="space-y-3 rounded-2xl border border-white/10 bg-[#090D18]/60 p-4 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#60A5FA]">
                          Q{ans.question_index}: {ans.question_text}
                        </span>
                        {ans.is_follow_up && <Badge variant="warning">Challenge Follow-Up</Badge>}
                      </div>

                      <div className="flex flex-wrap gap-2 text-[11px] text-[#94A3B8]">
                        <span>Measured: {meas.word_count ?? ans.word_count} words</span>
                        <span>· {meas.wpm ?? ans.wpm} WPM</span>
                        <span>· {meas.hesitation_events ?? ans.hesitation_events} hesitations</span>
                        <span>· {meas.pause_duration_seconds ?? ans.pause_duration_seconds}s pauses</span>
                        <span>· {meas.filler_count ?? 0} fillers</span>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {Object.entries(est).map(([k, v]) => (
                          <Badge key={k} variant="purple">
                            {k.replace("_", " ")} [Est]: {v}%
                          </Badge>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        <div className="rounded-xl bg-[#151E30]/70 p-3">
                          <div className="mb-1 font-semibold text-[#94A3B8]">Original Transcript</div>
                          <p className="text-[#F8FAFC]">{ans.transcript}</p>
                        </div>
                        <div className="rounded-xl bg-[#151E30]/70 p-3">
                          <div className="mb-1 font-semibold text-[#4ADE80]">Corrected Answer</div>
                          <p className="text-[#F8FAFC]">{ans.corrected_answer}</p>
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#60A5FA]/20 bg-[#60A5FA]/5 p-3">
                        <div className="mb-1 font-semibold text-[#60A5FA]">Stronger Alternative</div>
                        <p className="text-[#F8FAFC]">{ans.stronger_alternative}</p>
                      </div>

                      {ans.improvements?.length > 0 && (
                        <ul className="list-disc pl-4 text-[#94A3B8]">
                          {ans.improvements.map((imp) => (
                            <li key={imp}>{imp}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
