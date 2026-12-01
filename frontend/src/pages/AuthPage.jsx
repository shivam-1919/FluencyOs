import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, ArrowRight, Lock, Mail, Sparkles, User } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Badge } from "../components/ui/Badge";
import { Card } from "../components/ui/Card";

const DEFAULT_TOPICS = [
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

export function AuthPage() {
  const navigate = useNavigate();
  const { login, register } = useAuth();
  const [tab, setTab] = useState("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [background, setBackground] = useState("Computer Science Engineering");
  const [dailyGoal, setDailyGoal] = useState(30);
  const [topics, setTopics] = useState(DEFAULT_TOPICS);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  function toggleTopic(topic) {
    setTopics((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic]
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (tab === "login") {
        await login(email, password);
      } else {
        await register({
          full_name: fullName,
          email,
          password,
          background,
          career_tracks: ["Software Development", "AI / ML Engineering"],
          technical_topics: topics,
          daily_goal_minutes: Number(dailyGoal) || 30,
        });
      }
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 py-4 sm:py-8">
      <div className="text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#60A5FA] to-[#A78BFA] shadow-lg shadow-[#60A5FA]/25">
          <Sparkles className="h-6 w-6 text-[#090D18]" aria-hidden="true" />
        </div>
        <div className="flex justify-center gap-2">
          <Badge variant="blue">Phase 2 Persistence</Badge>
          <Badge variant="purple">SQLite / PostgreSQL Ready</Badge>
        </div>
        <h2 className="font-display mt-3 text-2xl font-bold tracking-tight text-[#F8FAFC]">
          {tab === "login"
            ? "Sign in to your FluencyOS workspace"
            : "Create your personalized learner profile"}
        </h2>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Your tasks, CEFR baseline, mistake history, and interview targets are saved per account.
        </p>
      </div>

      <Card>
        <div
          role="tablist"
          aria-label="Authentication mode"
          className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-[#090D18] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "login"}
            onClick={() => {
              setTab("login");
              setError("");
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
              tab === "login"
                ? "bg-[#60A5FA] text-[#090D18]"
                : "text-[#94A3B8] hover:text-[#F8FAFC]"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "register"}
            onClick={() => {
              setTab("register");
              setError("");
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
              tab === "register"
                ? "bg-[#60A5FA] text-[#090D18]"
                : "text-[#94A3B8] hover:text-[#F8FAFC]"
            }`}
          >
            Create Account
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-center gap-2 rounded-xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-3.5 py-2.5 text-xs text-[#FBBF24]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {tab === "register" && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
                Full Name
              </label>
              <div className="relative">
                <User
                  className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#94A3B8]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Shubham"
                  className="w-full rounded-xl border border-white/10 bg-[#090D18] py-2 pr-3 pl-9 text-sm text-[#F8FAFC]"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
              Email Address
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#94A3B8]"
                aria-hidden="true"
              />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-white/10 bg-[#090D18] py-2 pr-3 pl-9 text-sm text-[#F8FAFC]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
              Password {tab === "register" && "(min 6 characters)"}
            </label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#94A3B8]"
                aria-hidden="true"
              />
              <input
                type="password"
                required
                minLength={tab === "register" ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-white/10 bg-[#090D18] py-2 pr-3 pl-9 text-sm text-[#F8FAFC]"
              />
            </div>
          </div>

          {tab === "register" && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
                    Background
                  </label>
                  <input
                    type="text"
                    value={background}
                    onChange={(e) => setBackground(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#090D18] px-3 py-2 text-sm text-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
                    Daily Goal (minutes)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={240}
                    value={dailyGoal}
                    onChange={(e) => setDailyGoal(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#090D18] px-3 py-2 text-sm text-[#F8FAFC]"
                  />
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                  Technical Interview Topics
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {DEFAULT_TOPICS.map((topic) => {
                    const active = topics.includes(topic);
                    return (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => toggleTopic(topic)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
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
            </>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#60A5FA] to-[#A78BFA] px-4 py-2.5 text-sm font-semibold text-[#090D18] transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {submitting
              ? "Please wait..."
              : tab === "login"
              ? "Sign In"
              : "Create Learner Account"}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </Card>
    </div>
  );
}
