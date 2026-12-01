import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  LogOut,
  Plus,
  Save,
  UserCheck,
} from "lucide-react";
import { fetchProfile, updateProfile } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { Badge } from "../components/ui/Badge";
import { Card, CardHeader } from "../components/ui/Card";

const TOPIC_PRESETS = [
  "C++",
  "DSA",
  "OOP",
  "DBMS",
  "OS",
  "Python",
  "Machine Learning",
  "NLP",
  "Generative AI",
  "System Design",
];

const CAREER_PRESETS = [
  "Software Development",
  "AI / ML Engineering",
  "Backend Systems",
  "Data Science",
];

const GOAL_PRESETS = [
  "Fluency",
  "Grammar",
  "Vocabulary",
  "Pronunciation",
  "Confidence",
  "Interview Communication",
];

export function ProfilePage() {
  const navigate = useNavigate();
  const { isAuthenticated, logout, refreshUser } = useAuth();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [background, setBackground] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [accentPreference, setAccentPreference] = useState("Natural International English");
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(30);
  const [aiProviderPref, setAiProviderPref] = useState("gemini");
  const [careerTracks, setCareerTracks] = useState([]);
  const [technicalTopics, setTechnicalTopics] = useState([]);
  const [learningGoals, setLearningGoals] = useState([]);
  const [customTopic, setCustomTopic] = useState("");

  const [cefrLevel, setCefrLevel] = useState("Unassessed");
  const [generalScore, setGeneralScore] = useState(null);
  const [interviewScore, setInterviewScore] = useState(null);
  const [streakDays, setStreakDays] = useState(0);

  useEffect(() => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    let mounted = true;
    setLoading(true);
    fetchProfile()
      .then((res) => {
        if (!mounted) return;
        setFullName(res.full_name);
        setEmail(res.email);
        setBackground(res.background);
        setTargetRole(res.target_role);
        setAccentPreference(res.accent_preference);
        setDailyGoalMinutes(res.daily_goal_minutes);
        setAiProviderPref(res.ai_provider_preference);
        setCareerTracks(res.career_tracks || []);
        setTechnicalTopics(res.technical_topics || []);
        setLearningGoals(res.learning_goals || []);
        setCefrLevel(res.current_cefr_level);
        setGeneralScore(res.general_english_score);
        setInterviewScore(res.interview_readiness_score);
        setStreakDays(res.streak_days);
      })
      .catch((err) => {
        if (mounted) setError(err.message || "Unable to load profile.");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [isAuthenticated]);

  function toggleListValue(setter, list, value) {
    setter(list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
  }

  function handleAddCustomTopic() {
    const trimmed = customTopic.trim();
    if (!trimmed) return;
    if (!technicalTopics.includes(trimmed)) {
      setTechnicalTopics((prev) => [...prev, trimmed]);
    }
    setCustomTopic("");
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSavedMsg("");
    try {
      const updated = await updateProfile({
        full_name: fullName,
        background,
        target_role: targetRole,
        accent_preference: accentPreference,
        daily_goal_minutes: Number(dailyGoalMinutes) || 30,
        ai_provider_preference: aiProviderPref,
        career_tracks: careerTracks,
        technical_topics: technicalTopics,
        learning_goals: learningGoals,
      });
      await refreshUser();
      setSavedMsg("Profile saved to database.");
      setFullName(updated.full_name);
    } catch (err) {
      setError(err.message || "Failed to update profile.");
    } finally {
      setSaving(false);
    }
  }

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-2xl">
        <Card>
          <CardHeader
            title="Learner Profile & Preferences"
            subtitle="Sign in or create an account to persist your CS/AI-ML profile in SQLite"
            badge={<Badge variant="warning">Sign In Required</Badge>}
          />
          <p className="text-sm text-[#94A3B8]">
            Your learning preferences, technical interview focus topics, daily study goals, and saved baseline scores are stored per account.
          </p>
          <button
            type="button"
            onClick={() => navigate("/auth")}
            className="mt-4 rounded-xl bg-gradient-to-r from-[#60A5FA] to-[#A78BFA] px-4 py-2 text-xs font-semibold text-[#090D18]"
          >
            Go to Sign In / Create Account
          </button>
        </Card>
      </div>
    );
  }

  if (loading) {
    return <div className="h-72 animate-pulse rounded-2xl bg-[#151E30]" />;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Card>
        <CardHeader
          title="Account & Baseline Summary"
          subtitle={email}
          badge={<Badge variant="success">Database Synced</Badge>}
          action={
            <button
              type="button"
              onClick={() => {
                logout();
                navigate("/auth");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#090D18] px-3 py-1.5 text-xs font-medium text-[#94A3B8] hover:border-[#FBBF24]/40 hover:text-[#FBBF24]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sign Out
            </button>
          }
        />

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-white/[0.07] bg-[#090D18]/60 p-3">
            <div className="text-[11px] text-[#94A3B8]">CEFR Baseline</div>
            <div className="mt-1 font-display text-lg font-bold text-[#F8FAFC]">{cefrLevel}</div>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-[#090D18]/60 p-3">
            <div className="text-[11px] text-[#94A3B8]">General English</div>
            <div className="mt-1 font-display text-lg font-bold text-[#60A5FA]">
              {generalScore !== null ? `${generalScore}/100` : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-[#090D18]/60 p-3">
            <div className="text-[11px] text-[#94A3B8]">Interview Readiness</div>
            <div className="mt-1 font-display text-lg font-bold text-[#4ADE80]">
              {interviewScore !== null ? `${interviewScore}/100` : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-[#090D18]/60 p-3">
            <div className="text-[11px] text-[#94A3B8]">Current Streak</div>
            <div className="mt-1 font-display text-lg font-bold text-[#FBBF24]">{streakDays} days</div>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Personalization & Engineering Track"
          subtitle="Used by the Adaptive Engine and AI Interview Studio to tailor prompts"
          badge={<UserCheck className="h-4 w-4 text-[#60A5FA]" aria-hidden="true" />}
        />

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-center gap-2 rounded-xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-3.5 py-2.5 text-xs text-[#FBBF24]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {savedMsg && (
          <div
            role="status"
            className="mb-4 flex items-center gap-2 rounded-xl border border-[#4ADE80]/40 bg-[#4ADE80]/10 px-3.5 py-2.5 text-xs text-[#4ADE80]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{savedMsg}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#090D18] px-3 py-2 text-sm text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
                Background
              </label>
              <input
                type="text"
                required
                value={background}
                onChange={(e) => setBackground(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#090D18] px-3 py-2 text-sm text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
                Target Role
              </label>
              <input
                type="text"
                required
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#090D18] px-3 py-2 text-sm text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
                Pronunciation / Communication Style
              </label>
              <input
                type="text"
                required
                value={accentPreference}
                onChange={(e) => setAccentPreference(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#090D18] px-3 py-2 text-sm text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
                Daily Study Goal (minutes)
              </label>
              <input
                type="number"
                min={5}
                max={240}
                value={dailyGoalMinutes}
                onChange={(e) => setDailyGoalMinutes(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#090D18] px-3 py-2 text-sm text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
                Preferred AI Provider
              </label>
              <select
                value={aiProviderPref}
                onChange={(e) => setAiProviderPref(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#090D18] px-3 py-2 text-sm text-[#F8FAFC]"
              >
                <option value="gemini">Gemini API (Cloud)</option>
                <option value="ollama">Ollama (Local Model)</option>
                <option value="auto">Auto (Gemini with Ollama fallback)</option>
              </select>
            </div>
          </div>

          <div>
            <span className="mb-2 block text-xs font-medium text-[#94A3B8]">
              Career Tracks
            </span>
            <div className="flex flex-wrap gap-2">
              {CAREER_PRESETS.map((track) => {
                const active = careerTracks.includes(track);
                return (
                  <button
                    key={track}
                    type="button"
                    onClick={() => toggleListValue(setCareerTracks, careerTracks, track)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? "border-[#A78BFA]/50 bg-[#A78BFA]/20 text-[#A78BFA]"
                        : "border-white/10 bg-[#090D18] text-[#94A3B8] hover:text-[#F8FAFC]"
                    }`}
                  >
                    {track}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="mb-2 block text-xs font-medium text-[#94A3B8]">
              Technical Interview Topics
            </span>
            <div className="flex flex-wrap gap-2">
              {Array.from(new Set([...TOPIC_PRESETS, ...technicalTopics])).map((topic) => {
                const active = technicalTopics.includes(topic);
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => toggleListValue(setTechnicalTopics, technicalTopics, topic)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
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
            <div className="mt-2.5 flex gap-2">
              <input
                type="text"
                value={customTopic}
                onChange={(e) => setCustomTopic(e.target.value)}
                placeholder="Add custom topic (e.g., CUDA, PyTorch, FastAPI)"
                className="flex-1 rounded-xl border border-white/10 bg-[#090D18] px-3 py-1.5 text-xs text-[#F8FAFC]"
              />
              <button
                type="button"
                onClick={handleAddCustomTopic}
                className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#090D18] px-3 py-1.5 text-xs font-medium text-[#F8FAFC] hover:border-[#60A5FA]/40"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add
              </button>
            </div>
          </div>

          <div>
            <span className="mb-2 block text-xs font-medium text-[#94A3B8]">
              English Communication Goals
            </span>
            <div className="flex flex-wrap gap-2">
              {GOAL_PRESETS.map((goal) => {
                const active = learningGoals.includes(goal);
                return (
                  <button
                    key={goal}
                    type="button"
                    onClick={() => toggleListValue(setLearningGoals, learningGoals, goal)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? "border-[#4ADE80]/50 bg-[#4ADE80]/20 text-[#4ADE80]"
                        : "border-white/10 bg-[#090D18] text-[#94A3B8] hover:text-[#F8FAFC]"
                    }`}
                  >
                    {goal}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#60A5FA] to-[#A78BFA] px-5 py-2.5 text-xs font-semibold text-[#090D18] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              {saving ? "Saving..." : "Save Profile Changes"}
            </button>
          </div>
        </form>
      </Card>
    </div>
  );
}
