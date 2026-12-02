import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Award,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock,
  Cpu,
  Eye,
  Flame,
  LogIn,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Target,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  createDailyTask,
  fetchDashboard,
  generateAdaptivePlan,
  toggleDailyTask,
  updateInterviewTarget,
} from "../api/client";
import { useAuth } from "../context/AuthContext";
import { Card, CardHeader } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { StatTile } from "../components/ui/StatTile";

const CS_TOPIC_OPTIONS = [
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

const INTERVIEW_TYPES = [
  "Technical",
  "HR",
  "Behavioral",
  "Project-Based",
  "Pressure",
];

const MODULE_OPTIONS = [
  "Initial Assessment",
  "Reading Studio",
  "Speaking Studio",
  "AI Conversation",
  "Interview Studio",
  "Video Learning",
  "Daily Quiz",
  "Vocal Exercises",
];

function ChartTooltip({ active, payload, label, isPreview }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-[#0F172A]/95 px-3 py-2 text-xs shadow-xl">
      <div className="mb-1 font-semibold text-[#F8FAFC]">
        {label} {isPreview ? "(Sample)" : ""}
      </div>
      {payload.map((entry) => (
        <div key={entry.dataKey} className="flex items-center justify-between gap-4 text-[#94A3B8]">
          <span>{entry.name}:</span>
          <span className="font-semibold text-[#F8FAFC]">{entry.value ?? "—"}</span>
        </div>
      ))}
    </div>
  );
}

export function DashboardPage() {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const [mode, setMode] = useState("actual");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [togglingId, setTogglingId] = useState(null);

  // Add Task Form State
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskModule, setTaskModule] = useState("Speaking Studio");
  const [taskDuration, setTaskDuration] = useState(10);
  const [taskFocus, setTaskFocus] = useState("Technical Fluency");
  const [submittingTask, setSubmittingTask] = useState(false);
  const [adaptingPlan, setAdaptingPlan] = useState(false);

  // Interview Target Editor State
  const [editingInterview, setEditingInterview] = useState(false);
  const [interviewTitle, setInterviewTitle] = useState("");
  const [interviewType, setInterviewType] = useState("Technical");
  const [interviewSchedule, setInterviewSchedule] = useState("");
  const [interviewTopics, setInterviewTopics] = useState([]);
  const [savingInterview, setSavingInterview] = useState(false);

  const loadDashboard = useCallback(async (selectedMode) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetchDashboard(selectedMode);
      setData(response);
      setInterviewTitle(response.upcoming_interview.title);
      setInterviewType(response.upcoming_interview.interview_type);
      setInterviewSchedule(response.upcoming_interview.scheduled_label);
      setInterviewTopics(response.upcoming_interview.focus_topics || []);
    } catch (err) {
      setError(err.message || "Unable to reach FluencyOS backend API.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(mode);
  }, [mode, isAuthenticated, loadDashboard]);

  async function handleToggleTask(taskId) {
    setTogglingId(taskId);
    setError("");
    try {
      await toggleDailyTask(taskId);
      await loadDashboard(mode);
    } catch (err) {
      setError(err.message || "Failed to update task.");
    } finally {
      setTogglingId(null);
    }
  }

  async function handleCreateTask(e) {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    setSubmittingTask(true);
    setError("");
    try {
      await createDailyTask({
        title: taskTitle.trim(),
        module: taskModule,
        duration_minutes: Number(taskDuration) || 10,
        focus_area: taskFocus.trim() || "General Fluency",
      });
      setTaskTitle("");
      setShowTaskForm(false);
      await loadDashboard(mode);
    } catch (err) {
      setError(err.message || "Failed to add task.");
    } finally {
      setSubmittingTask(false);
    }
  }

  function handleTopicToggle(topic) {
    setInterviewTopics((prev) =>
      prev.includes(topic) ? prev.filter((item) => item !== topic) : [...prev, topic]
    );
  }

  async function handleSaveInterview(e) {
    e.preventDefault();
    if (!interviewTitle.trim()) return;
    setSavingInterview(true);
    setError("");
    try {
      await updateInterviewTarget({
        title: interviewTitle.trim(),
        interview_type: interviewType,
        focus_topics: interviewTopics,
        scheduled_label: interviewSchedule.trim() || "Target: Next Session",
      });
      setEditingInterview(false);
      await loadDashboard(mode);
    } catch (err) {
      setError(err.message || "Failed to update interview target.");
    } finally {
      setSavingInterview(false);
    }
  }

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="h-16 animate-pulse rounded-2xl bg-[#151E30]" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-32 animate-pulse rounded-2xl bg-[#151E30]" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <div className="h-80 animate-pulse rounded-2xl bg-[#151E30] xl:col-span-2" />
          <div className="h-80 animate-pulse rounded-2xl bg-[#151E30]" />
        </div>
      </div>
    );
  }

  const completedTasks = data?.daily_tasks?.filter((t) => t.completed).length || 0;
  const totalTasks = data?.daily_tasks?.length || 0;
  const isPreview = Boolean(data?.is_demo_preview);

  return (
    <div className="space-y-6">
      {/* Top Hero & Data Mode Switcher */}
      <div className="card-surface flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={isPreview ? "warning" : "blue"}>
              {isPreview ? "Demo Preview Mode" : "Actual Learner State"}
            </Badge>
            <Badge variant="purple">Natural International English</Badge>
          </div>
          <h2 className="font-display mt-2.5 text-xl font-bold tracking-tight text-[#F8FAFC] sm:text-2xl">
            {isAuthenticated ? `Welcome back, ${user?.full_name}` : "Welcome to FluencyOS"}
          </h2>
          <p className="mt-1 text-sm text-[#94A3B8]">
            {data?.data_notice}
          </p>
          {!isAuthenticated && (
            <button
              type="button"
              onClick={() => navigate("/auth")}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#60A5FA] to-[#A78BFA] px-4 py-2 text-xs font-semibold text-[#090D18] hover:opacity-90"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              Sign In or Create Account to Save Progress
            </button>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Dashboard data mode"
            className="inline-flex rounded-xl border border-white/10 bg-[#090D18] p-1"
          >
            <button
              type="button"
              onClick={() => setMode("actual")}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                mode === "actual"
                  ? "bg-[#60A5FA] text-[#090D18]"
                  : "text-[#94A3B8] hover:text-[#F8FAFC]"
              }`}
            >
              Actual Data
            </button>
            <button
              type="button"
              onClick={() => setMode("preview")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                mode === "preview"
                  ? "bg-[#FBBF24] text-[#090D18]"
                  : "text-[#94A3B8] hover:text-[#F8FAFC]"
              }`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              Sample Preview
            </button>
          </div>
          <button
            type="button"
            onClick={() => loadDashboard(mode)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#151E30] px-3 py-2 text-xs font-medium text-[#F8FAFC] transition-colors hover:border-[#60A5FA]/40"
            title="Refresh dashboard from backend"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin text-[#60A5FA]" : ""}`}
              aria-hidden="true"
            />
            Sync
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-4 py-3 text-sm text-[#FBBF24]"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => loadDashboard(mode)}
            className="rounded-lg bg-[#FBBF24]/20 px-3 py-1 text-xs font-semibold hover:bg-[#FBBF24]/30"
          >
            Retry
          </button>
        </div>
      )}

      {/* Quick Practice Hub + Daily Goal (Pic 1 Mobile App Card Style) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="grid grid-cols-2 gap-3 lg:col-span-2 sm:grid-cols-4">
          {[
            {
              title: "AI Interview",
              sub: "Live orb & camera",
              route: "/interview",
              icon: Briefcase,
              accent: "from-violet-500/25 to-cyan-400/20 text-cyan-300 border-cyan-400/30",
            },
            {
              title: "Speaking Studio",
              sub: "Fluency & pace",
              route: "/speaking",
              icon: Sparkles,
              accent: "from-fuchsia-500/25 to-violet-500/20 text-violet-300 border-violet-400/30",
            },
            {
              title: "AI Conversation",
              sub: "Real-world dialogue",
              route: "/conversation",
              icon: Cpu,
              accent: "from-emerald-500/20 to-cyan-400/20 text-emerald-300 border-emerald-400/30",
            },
            {
              title: "Score & Report",
              sub: "Transcripts & WPM",
              route: "/evaluation",
              icon: Target,
              accent: "from-amber-500/20 to-rose-500/20 text-amber-300 border-amber-400/30",
            },
          ].map((item) => {
            const IconComp = item.icon;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => navigate(item.route)}
                className="card-surface card-surface-hover group flex min-h-[104px] flex-col justify-between rounded-2xl p-3.5 text-left"
              >
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border bg-gradient-to-br ${item.accent}`}
                >
                  <IconComp className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="mt-2.5">
                  <div className="font-display text-xs font-semibold text-[#F8FAFC] sm:text-sm">
                    {item.title}
                  </div>
                  <div className="text-[11px] text-[#94A3B8]">{item.sub}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Daily Goal Card (Pic 1 Style) */}
        {(() => {
          const todayMins = data?.today_minutes ?? 0;
          const goalMins = Math.max(1, data?.daily_goal_minutes ?? 30);
          const pct = Math.min(100, Math.round((todayMins / goalMins) * 100));
          return (
            <div className="card-surface flex flex-col justify-between rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#94A3B8]">Daily Goal</div>
                  <div className="mt-0.5 text-[11px] text-[#94A3B8]/80">
                    {todayMins} of {goalMins} mins today
                  </div>
                </div>
                <span className="font-display text-2xl font-bold text-cyan-300">{pct}%</span>
              </div>
              <div className="mt-3">
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] via-[#A78BFA] to-[#22D3EE] transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] text-[#94A3B8]">
                  {pct >= 100
                    ? "Daily goal hit! Launch a live AI interview to test your fluency."
                    : "Just a bit more practice today to hit 100%."}
                </p>
              </div>
            </div>
          );
        })()}
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Current English Level"
          value={data?.current_cefr_level || "Unassessed"}
          sublabel={
            isPreview
              ? "Illustrative B1+ CEFR placement"
              : "Complete Initial Assessment (Phase 3)"
          }
          icon={Award}
          accent="blue"
          isSample={isPreview}
        />
        <StatTile
          label="General English Score"
          value={
            data?.general_english_score !== null && data?.general_english_score !== undefined
              ? `${data.general_english_score}/100`
              : "—"
          }
          sublabel="Tracked separately from interview readiness"
          icon={Sparkles}
          accent="purple"
          isSample={isPreview}
        />
        <StatTile
          label="Interview Readiness"
          value={
            data?.interview_readiness_score !== null &&
            data?.interview_readiness_score !== undefined
              ? `${data.interview_readiness_score}/100`
              : "—"
          }
          sublabel="CS, DSA, AI/ML & behavioral delivery"
          icon={Briefcase}
          accent="success"
          isSample={isPreview}
        />
        <StatTile
          label="Streak & Today's Time"
          value={`${data?.streak_days ?? 0}d · ${data?.today_minutes ?? 0}m`}
          sublabel={`Daily goal: ${data?.daily_goal_minutes ?? 30} min`}
          icon={Flame}
          accent="warning"
          isSample={isPreview}
        />
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Left 2 Columns */}
        <div className="space-y-6 xl:col-span-2">
          {/* Daily Learning Tasks */}
          <Card>
            <CardHeader
              title="Daily Learning Tasks"
              subtitle={`${completedTasks} of ${totalTasks} tasks completed today`}
              badge={
                <Badge variant={completedTasks === totalTasks && totalTasks > 0 ? "success" : "blue"}>
                  {totalTasks > 0 ? `${Math.round((completedTasks / totalTasks) * 100)}%` : "0%"}
                </Badge>
              }
              action={
                <div className="flex flex-wrap gap-2">
                  {isAuthenticated && (
                    <button
                      type="button"
                      disabled={adaptingPlan}
                      onClick={async () => {
                        setAdaptingPlan(true);
                        setError("");
                        try {
                          await generateAdaptivePlan();
                          await loadDashboard(mode);
                        } catch (err) {
                          setError(err.message || "Failed to generate adaptive plan.");
                        } finally {
                          setAdaptingPlan(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#A78BFA]/15 px-3 py-1.5 text-xs font-semibold text-[#A78BFA] transition-colors hover:bg-[#A78BFA]/25 disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      {adaptingPlan ? "Adapting..." : "Generate Adaptive Tasks"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (!isAuthenticated) {
                        navigate("/auth");
                        return;
                      }
                      setShowTaskForm((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#60A5FA]/15 px-3 py-1.5 text-xs font-semibold text-[#60A5FA] transition-colors hover:bg-[#60A5FA]/25"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    {!isAuthenticated ? "Sign In to Add" : showTaskForm ? "Close" : "Add Focus Task"}
                  </button>
                </div>
              }
            />

            {showTaskForm && (
              <form
                onSubmit={handleCreateTask}
                className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-[#60A5FA]/25 bg-[#090D18]/70 p-4 sm:grid-cols-2"
              >
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
                    Task Title
                  </label>
                  <input
                    type="text"
                    required
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="e.g., Explain RAG architecture & vector retrieval in 2 min"
                    className="w-full rounded-xl border border-white/10 bg-[#151E30] px-3 py-2 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/50"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
                    Module
                  </label>
                  <select
                    value={taskModule}
                    onChange={(e) => setTaskModule(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#151E30] px-3 py-2 text-sm text-[#F8FAFC]"
                  >
                    {MODULE_OPTIONS.map((mod) => (
                      <option key={mod} value={mod}>
                        {mod}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
                      Minutes
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={taskDuration}
                      onChange={(e) => setTaskDuration(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-[#151E30] px-3 py-2 text-sm text-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
                      Focus Area
                    </label>
                    <input
                      type="text"
                      value={taskFocus}
                      onChange={(e) => setTaskFocus(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-[#151E30] px-3 py-2 text-sm text-[#F8FAFC]"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 sm:col-span-2">
                  <button
                    type="button"
                    onClick={() => setShowTaskForm(false)}
                    className="rounded-xl border border-white/10 px-3 py-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingTask}
                    className="rounded-xl bg-[#60A5FA] px-4 py-1.5 text-xs font-semibold text-[#090D18] transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    {submittingTask ? "Saving..." : "Save Task"}
                  </button>
                </div>
              </form>
            )}

            {!isAuthenticated && (!data?.daily_tasks || data.daily_tasks.length === 0) ? (
              <div className="rounded-xl border border-white/[0.07] bg-[#090D18]/50 p-4 text-sm text-[#94A3B8]">
                <p>
                  Sign in or create a learner account to generate and persist your daily study queue in SQLite.
                </p>
                <button
                  type="button"
                  onClick={() => navigate("/auth")}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#60A5FA]/15 px-3 py-1.5 text-xs font-semibold text-[#60A5FA] hover:bg-[#60A5FA]/25"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign In / Create Account
                </button>
              </div>
            ) : (
            <ul className="space-y-2.5">
              {data?.daily_tasks?.map((task) => (
                <li
                  key={task.id}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition-colors sm:flex-row sm:items-center ${
                    task.completed
                      ? "border-[#4ADE80]/25 bg-[#4ADE80]/[0.05]"
                      : "border-white/[0.07] bg-[#090D18]/50 hover:border-white/15"
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <button
                      type="button"
                      disabled={togglingId === task.id}
                      onClick={() => handleToggleTask(task.id)}
                      aria-label={`Mark "${task.title}" as ${
                        task.completed ? "incomplete" : "complete"
                      }`}
                      className="mt-0.5 shrink-0 text-[#94A3B8] transition-colors hover:text-[#4ADE80]"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="h-5 w-5 text-[#4ADE80]" />
                      ) : (
                        <Circle className="h-5 w-5" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium ${
                          task.completed
                            ? "text-[#94A3B8] line-through"
                            : "text-[#F8FAFC]"
                        }`}
                      >
                        {task.title}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
                        <span className="text-[#60A5FA]">{task.module}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {task.duration_minutes}m
                        </span>
                        <span>·</span>
                        <span>{task.focus_area}</span>
                        {task.is_custom && <Badge variant="purple">Custom</Badge>}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(task.route)}
                    className="inline-flex shrink-0 items-center justify-center gap-1 self-end rounded-lg border border-white/10 bg-[#151E30] px-2.5 py-1.5 text-xs font-medium text-[#F8FAFC] transition-colors hover:border-[#60A5FA]/40 hover:text-[#60A5FA] sm:self-center"
                  >
                    Open
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            )}
          </Card>

          {/* Weekly Activity & Readiness Chart */}
          <Card>
            <CardHeader
              title="Weekly Study Time & Trajectory"
              subtitle={
                isPreview
                  ? "Sample 7-day progression across practice minutes & readiness"
                  : "Live logged minutes (fluency & interview curves activate after Phase 3–4 recordings)"
              }
              badge={isPreview ? <Badge variant="warning">SAMPLE DATA</Badge> : <Badge variant="blue">LIVE</Badge>}
            />
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={data?.weekly_activity || []}
                  margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="minutesGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#60A5FA" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#60A5FA" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="fluencyGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#A78BFA" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#A78BFA" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="day" stroke="#94A3B8" fontSize={12} tickLine={false} />
                  <YAxis stroke="#94A3B8" fontSize={12} tickLine={false} />
                  <Tooltip content={<ChartTooltip isPreview={isPreview} />} />
                  <Area
                    type="monotone"
                    dataKey="minutes"
                    name="Study Minutes"
                    stroke="#60A5FA"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#minutesGrad)"
                  />
                  {isPreview && (
                    <Area
                      type="monotone"
                      dataKey="fluency_score"
                      name="Fluency (Sample)"
                      stroke="#A78BFA"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#fluencyGrad)"
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Skill Breakdown */}
          <Card>
            <CardHeader
              title="Skill Profile Matrix"
              subtitle="Six core competencies tracked individually by the adaptive engine"
              badge={isPreview ? <Badge variant="warning">SAMPLE</Badge> : null}
            />
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {data?.skill_scores?.map((skill) => {
                const hasScore = skill.score !== null && skill.score !== undefined;
                return (
                  <div
                    key={skill.key}
                    className="rounded-xl border border-white/[0.07] bg-[#090D18]/50 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#F8FAFC]">
                        {skill.label}
                      </span>
                      <span className="text-xs font-semibold text-[#60A5FA]">
                        {hasScore ? `${skill.score}%` : "Unassessed"}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          skill.status === "sample"
                            ? "bg-gradient-to-r from-[#FBBF24] to-[#A78BFA]"
                            : "bg-gradient-to-r from-[#60A5FA] to-[#4ADE80]"
                        }`}
                        style={{ width: `${hasScore ? skill.score : 0}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-xs text-[#94A3B8]">{skill.note}</p>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        {/* Right Column */}
        <div className="space-y-6">
          {/* Upcoming Interview Card */}
          <Card>
            <CardHeader
              title="Upcoming Interview Target"
              subtitle="Personalizes AI Interview Studio prompts"
              badge={
                data?.upcoming_interview?.is_sample ? (
                  <Badge variant="warning">SAMPLE ESTIMATE</Badge>
                ) : (
                  <Badge variant="purple">{data?.upcoming_interview?.interview_type}</Badge>
                )
              }
              action={
                <button
                  type="button"
                  onClick={() => {
                    if (!isAuthenticated) {
                      navigate("/auth");
                      return;
                    }
                    setEditingInterview((prev) => !prev);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/10 px-2.5 py-1.5 text-xs font-medium text-[#94A3B8] hover:border-[#60A5FA]/40 hover:text-[#F8FAFC]"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  {!isAuthenticated ? "Sign In" : editingInterview ? "Cancel" : "Customize"}
                </button>
              }
            />

            {editingInterview ? (
              <form onSubmit={handleSaveInterview} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
                    Target Role / Session Title
                  </label>
                  <input
                    type="text"
                    required
                    value={interviewTitle}
                    onChange={(e) => setInterviewTitle(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#090D18] px-3 py-2 text-sm text-[#F8FAFC]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
                      Interview Mode
                    </label>
                    <select
                      value={interviewType}
                      onChange={(e) => setInterviewType(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-[#090D18] px-2.5 py-2 text-xs text-[#F8FAFC]"
                    >
                      {INTERVIEW_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
                      Schedule Note
                    </label>
                    <input
                      type="text"
                      value={interviewSchedule}
                      onChange={(e) => setInterviewSchedule(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-[#090D18] px-2.5 py-2 text-xs text-[#F8FAFC]"
                    />
                  </div>
                </div>
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                    CS &amp; AI/ML Focus Topics
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {CS_TOPIC_OPTIONS.map((topic) => {
                      const active = interviewTopics.includes(topic);
                      return (
                        <button
                          key={topic}
                          type="button"
                          onClick={() => handleTopicToggle(topic)}
                          className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                            active
                              ? "border-[#60A5FA]/50 bg-[#60A5FA]/20 text-[#60A5FA]"
                              : "border-white/10 bg-[#090D18] text-[#94A3B8] hover:text-[#F8FAFC]"
                          }`}
                        >
                          {topic}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={savingInterview}
                  className="w-full rounded-xl bg-gradient-to-r from-[#60A5FA] to-[#A78BFA] px-4 py-2 text-xs font-semibold text-[#090D18] transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {savingInterview ? "Saving..." : "Save Interview Target"}
                </button>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl border border-white/[0.07] bg-[#090D18]/60 p-4">
                  <div className="font-display text-base font-semibold text-[#F8FAFC]">
                    {data?.upcoming_interview?.title}
                  </div>
                  <div className="mt-1.5 flex items-center gap-2 text-xs text-[#94A3B8]">
                    <CalendarClock className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
                    <span>{data?.upcoming_interview?.scheduled_label}</span>
                  </div>
                  {data?.upcoming_interview?.readiness_estimate !== null &&
                    data?.upcoming_interview?.readiness_estimate !== undefined && (
                      <div className="mt-2.5 text-xs text-[#4ADE80]">
                        Sample Readiness Estimate: {data.upcoming_interview.readiness_estimate}%
                      </div>
                    )}
                </div>

                <div>
                  <div className="mb-2 text-xs font-medium text-[#94A3B8]">
                    Selected Technical Topics
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {data?.upcoming_interview?.focus_topics?.map((topic) => (
                      <Badge key={topic} variant="blue">
                        {topic}
                      </Badge>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => navigate("/interview")}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#60A5FA]/30 bg-[#60A5FA]/10 px-4 py-2.5 text-xs font-semibold text-[#60A5FA] transition-colors hover:bg-[#60A5FA]/20"
                >
                  Open Interview Studio Roadmap
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </Card>

          {/* Personalized Recommendations */}
          <Card>
            <CardHeader
              title="Personalized Next Steps"
              subtitle="Tailored to your CS & AI/ML goals"
            />
            <div className="space-y-3">
              {data?.recommendations?.map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-xl border border-white/[0.07] bg-[#090D18]/50 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge
                      variant={
                        rec.priority === "high"
                          ? "warning"
                          : rec.priority === "medium"
                          ? "blue"
                          : "purple"
                      }
                    >
                      {rec.tag}
                    </Badge>
                    <Target className="h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
                  </div>
                  <h3 className="mt-2 text-sm font-semibold text-[#F8FAFC]">
                    {rec.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                    {rec.reason}
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate(rec.target_route)}
                    className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-[#60A5FA] hover:underline"
                  >
                    {rec.action_label}
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </Card>

          {/* Learner Profile & Backend Readiness */}
          <Card>
            <CardHeader
              title="Coach Profile & Engine"
              subtitle={data?.learner?.background}
              badge={<Badge variant="success">Backend Ready</Badge>}
            />
            <div className="space-y-3 text-xs">
              <div className="rounded-xl border border-white/[0.07] bg-[#090D18]/50 p-3">
                <div className="flex items-center gap-2 font-semibold text-[#F8FAFC]">
                  <Cpu className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
                  AI Provider Abstraction
                </div>
                <p className="mt-1 text-[#94A3B8]">
                  Active: <span className="text-[#F8FAFC]">{data?.provider?.active_provider}</span> (
                  {data?.provider?.model})
                </p>
                <p className="mt-0.5 text-[11px] text-[#94A3B8]">{data?.provider?.note}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {data?.learner?.career_tracks?.map((track) => (
                  <Badge key={track} variant="purple">
                    {track}
                  </Badge>
                ))}
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
