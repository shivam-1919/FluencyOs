import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Search } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  fetchAnalyticsOverview,
  searchMistakes,
  toggleMistakeMastered,
} from "../api/client";
import { useAuth } from "../context/AuthContext";
import { Badge } from "../components/ui/Badge";
import { Card, CardHeader } from "../components/ui/Card";
import { RequireAuthNotice } from "../components/ui/RequireAuthNotice";
import { StatTile } from "../components/ui/StatTile";

export function AnalyticsPage() {
  const { isAuthenticated } = useAuth();
  const [period, setPeriod] = useState("weekly");
  const [overview, setOverview] = useState(null);
  const [mistakes, setMistakes] = useState([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [ov, mk] = await Promise.all([
        fetchAnalyticsOverview(period),
        searchMistakes(query, category),
      ]);
      setOverview(ov);
      setMistakes(mk);
    } catch (err) {
      setError(err.message || "Unable to load progress analytics.");
    } finally {
      setLoading(false);
    }
  }, [period, query, category]);

  useEffect(() => {
    if (isAuthenticated) loadAnalytics();
    else setLoading(false);
  }, [isAuthenticated, loadAnalytics]);

  async function handleToggleMastered(id) {
    setError("");
    try {
      const updated = await toggleMistakeMastered(id);
      setMistakes((prev) => prev.map((m) => (m.id === id ? updated : m)));
    } catch (err) {
      setError(err.message || "Unable to update mistake status.");
    }
  }

  if (!isAuthenticated) return <RequireAuthNotice title="Progress Analytics" />;
  if (loading && !overview) return <div className="h-72 animate-pulse rounded-2xl bg-[#151E30]" />;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-4 py-3 text-xs text-[#FBBF24]">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button type="button" onClick={loadAnalytics} className="rounded-lg bg-[#FBBF24]/20 px-3 py-1 font-semibold">
            Retry
          </button>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#F8FAFC]">
            Real Progress &amp; Mistake Analytics
          </h2>
          <p className="text-xs text-[#94A3B8]">
            Generated strictly from persisted database sessions
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-white/10 bg-[#090D18] p-1">
          {["daily", "weekly", "monthly"].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize ${
                period === p ? "bg-[#60A5FA] text-[#090D18]" : "text-[#94A3B8]"
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="CEFR Level" value={overview?.cefr_level || "Unassessed"} accent="blue" />
        <StatTile
          label="General English"
          value={overview?.general_english_score !== null ? `${overview?.general_english_score}/100` : "—"}
          accent="purple"
        />
        <StatTile
          label="Interview Readiness"
          value={
            overview?.interview_readiness_score !== null
              ? `${overview?.interview_readiness_score}/100`
              : "—"
          }
          accent="success"
        />
        <StatTile
          label="Speaking Minutes"
          value={`${overview?.total_speaking_minutes ?? 0}m`}
          sublabel={`${overview?.completed_tasks_count ?? 0} completed tasks`}
          accent="warning"
        />
      </div>

      <Card>
        <CardHeader
          title="Today's Daily Progress Snapshot"
          subtitle="Tracks fluency, hesitations (times stuck), fillers, speed, and word selection today"
          badge={<Badge variant="blue">Today</Badge>}
        />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
          {[
            ["Fluency Today", overview?.today_summary?.avg_fluency_today !== null && overview?.today_summary?.avg_fluency_today !== undefined ? `${overview.today_summary.avg_fluency_today}/100` : "—"],
            ["Times Stuck", overview?.today_summary?.hesitation_events_today ?? 0],
            ["Fillers Today", overview?.today_summary?.filler_count_today ?? 0],
            ["Avg Pace", `${overview?.today_summary?.avg_wpm_today ?? 0} WPM`],
            ["Words Spoken", overview?.today_summary?.words_spoken_today ?? 0],
            ["Word Selection Notes", overview?.today_summary?.word_selection_notes_today ?? 0],
          ].map(([label, val]) => (
            <div key={label} className="rounded-xl border border-[#25334C] bg-[#090D18]/70 p-3">
              <div className="text-[11px] text-[#94A3B8]">{label}</div>
              <div className="font-display mt-1 text-lg font-bold tabular-nums text-[#60A5FA]">{val}</div>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Study Minutes & Hesitations" subtitle={`${period} window`} />
          {(overview?.trend || []).some((p) => (p.minutes || 0) > 0 || (p.hesitation_events || 0) > 0) ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overview?.trend || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} />
                  <Tooltip />
                  <Bar dataKey="minutes" name="Minutes" fill="#60A5FA" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="hesitation_events" name="Hesitations" fill="#FBBF24" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-60 items-center justify-center rounded-xl border border-dashed border-[#25334C] bg-[#090D18]/40 px-4 text-center text-sm text-[#94A3B8]">
              No study minutes or hesitation logs recorded in this {period} window yet. Complete a Reading, Speaking, or Quiz session to populate your trend.
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Fluency & Interview Trend" subtitle="Separate real curves" />
          {(overview?.trend || []).some((p) => p.fluency_score != null || p.interview_score != null) ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={overview?.trend || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} />
                  <YAxis domain={[0, 100]} stroke="#94A3B8" fontSize={11} />
                  <Tooltip />
                  <Line type="monotone" dataKey="fluency_score" name="Fluency" stroke="#A78BFA" strokeWidth={2} connectNulls />
                  <Line type="monotone" dataKey="interview_score" name="Interview" stroke="#4ADE80" strokeWidth={2} connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-60 items-center justify-center rounded-xl border border-dashed border-[#25334C] bg-[#090D18]/40 px-4 text-center text-sm text-[#94A3B8]">
              No graded Speaking or Interview scores recorded in this {period} window yet. Curves appear once real sessions are completed.
            </div>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Searchable Personal Mistake History"
          subtitle="Spaced repetition tracks repeated mistakes automatically"
          action={
            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search mistakes..."
                  className="rounded-xl border border-white/10 bg-[#090D18] py-1.5 pr-3 pl-8 text-xs text-[#F8FAFC]"
                />
              </div>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="rounded-xl border border-white/10 bg-[#090D18] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
              >
                <option value="all">All Categories</option>
                <option value="grammar">Grammar</option>
                <option value="vocabulary">Vocabulary</option>
                <option value="pronunciation">Pronunciation</option>
                <option value="reading">Reading</option>
              </select>
            </div>
          }
        />
        {mistakes.length === 0 ? (
          <p className="text-xs text-[#94A3B8]">
            No logged mistakes match your filter yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {mistakes.map((m) => (
              <div
                key={m.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#090D18]/60 p-3.5 text-xs sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={m.mastered ? "success" : "warning"}>
                      {m.category} · x{m.repeat_count}
                    </Badge>
                    <span className="text-[#94A3B8]">from {m.source_module}</span>
                  </div>
                  <div>
                    <span className="text-[#FBBF24] line-through">{m.original_text}</span>{" "}
                    <span className="text-[#4ADE80]">→ {m.corrected_text}</span>
                  </div>
                  {m.explanation && <p className="text-[#94A3B8]">{m.explanation}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleMastered(m.id)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium ${
                    m.mastered
                      ? "border-[#4ADE80]/40 bg-[#4ADE80]/15 text-[#4ADE80]"
                      : "border-white/10 text-[#94A3B8] hover:text-[#F8FAFC]"
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {m.mastered ? "Mastered" : "Mark Mastered"}
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
