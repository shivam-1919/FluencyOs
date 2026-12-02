import { useEffect, useState } from "react";
import { AlertCircle, Flag, MessageSquare, Send, Volume2 } from "lucide-react";
import {
  endConversation,
  fetchConversationHistory,
  sendConversationMessage,
  startConversation,
} from "../api/client";
import { useAuth } from "../context/AuthContext";
import { speakText } from "../utils/speech";
import { Badge } from "../components/ui/Badge";
import { Card, CardHeader } from "../components/ui/Card";
import { RequireAuthNotice } from "../components/ui/RequireAuthNotice";
import { VoiceRecorderBox } from "../components/speech/VoiceRecorderBox";

const SCENARIOS = [
  { id: "professional", label: "Professional Sync" },
  { id: "everyday", label: "Everyday Life" },
  { id: "social", label: "Tech Meetup / Social" },
  { id: "opinion", label: "Opinion Discussion" },
];

export function ConversationPage() {
  const { isAuthenticated } = useAuth();
  const [scenario, setScenario] = useState("professional");
  const [topic, setTopic] = useState("");
  const [session, setSession] = useState(null);
  const [draft, setDraft] = useState("");
  const [speakReplies, setSpeakReplies] = useState(true);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isAuthenticated) return;
    setHistoryLoading(true);
    fetchConversationHistory()
      .then(setHistory)
      .catch((err) => setError(err.message || "Failed to load conversation history."))
      .finally(() => setHistoryLoading(false));
  }, [isAuthenticated]);

  async function handleStart(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await startConversation({ scenario_type: scenario, topic });
      setSession(res);
      if (speakReplies && res.turns?.[0]?.content) {
        speakText(res.turns[0].content);
      }
    } catch (err) {
      setError(err.message || "Failed to start conversation.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSend(e) {
    e.preventDefault();
    if (!session || !draft.trim()) return;
    setBusy(true);
    setError("");
    try {
      const res = await sendConversationMessage(session.id, draft.trim());
      setDraft("");
      setSession((prev) => ({
        ...prev,
        turn_count: res.turn_count,
        turns: [...(prev?.turns || []), res.user_turn, res.assistant_turn],
      }));
      if (speakReplies) {
        speakText(res.assistant_turn.content);
      }
    } catch (err) {
      setError(err.message || "Failed to send message.");
    } finally {
      setBusy(false);
    }
  }

  async function handleEnd() {
    if (!session) return;
    setBusy(true);
    setError("");
    try {
      const finished = await endConversation(session.id);
      setSession(finished);
      const hist = await fetchConversationHistory();
      setHistory(hist);
    } catch (err) {
      setError(err.message || "Failed to finish conversation.");
    } finally {
      setBusy(false);
    }
  }

  if (!isAuthenticated) return <RequireAuthNotice title="AI Conversation Partner" />;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Card>
        <CardHeader
          title="AI Conversation Partner"
          subtitle="Natural context-aware dialogue with coaching feedback delivered after the conversation"
          badge={<Badge variant="blue">Non-Interruptive Flow</Badge>}
          action={
            <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
              <input
                type="checkbox"
                checked={speakReplies}
                onChange={(e) => setSpeakReplies(e.target.checked)}
              />
              Speak AI replies
            </label>
          }
        />

        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 p-3 text-xs text-[#FBBF24]">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </div>
        )}

        {!session || session.status === "completed" ? (
          <form onSubmit={handleStart} className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SCENARIOS.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setScenario(sc.id)}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                    scenario === sc.id
                      ? "border-[#60A5FA] bg-[#60A5FA]/15 text-[#F8FAFC]"
                      : "border-white/10 bg-[#090D18] text-[#94A3B8]"
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Optional custom topic (e.g., Explaining RAG accuracy in a sprint demo)"
              className="w-full rounded-xl border border-white/10 bg-[#090D18] px-3 py-2 text-sm text-[#F8FAFC]"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#60A5FA] to-[#A78BFA] px-5 py-2.5 text-xs font-semibold text-[#090D18]"
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              {busy ? "Starting..." : "Start New Conversation"}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#090D18]/70 px-4 py-2.5 text-xs">
              <span>
                <strong className="text-[#60A5FA]">{session.scenario_type.toUpperCase()}</strong> ·{" "}
                {session.topic}
              </span>
              <button
                type="button"
                onClick={handleEnd}
                disabled={busy}
                className="inline-flex items-center gap-1 rounded-lg bg-[#FBBF24] px-3 py-1 text-xs font-semibold text-[#090D18]"
              >
                <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                End &amp; Get Feedback
              </button>
            </div>

            <div className="max-h-96 space-y-3 overflow-y-auto rounded-2xl border border-white/10 bg-[#090D18]/50 p-4">
              {session.turns?.map((t) => (
                <div
                  key={t.id}
                  className={`flex flex-col ${t.role === "user" ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                      t.role === "user"
                        ? "bg-[#60A5FA]/20 text-[#F8FAFC]"
                        : "border border-white/10 bg-[#151E30] text-[#F8FAFC]"
                    }`}
                  >
                    <p>{t.content}</p>
                    {t.role === "assistant" && (
                      <button
                        type="button"
                        onClick={() => speakText(t.content)}
                        className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#60A5FA]"
                      >
                        <Volume2 className="h-3 w-3" aria-hidden="true" />
                        Replay
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleSend} className="space-y-3">
              <VoiceRecorderBox
                value={draft}
                onChange={setDraft}
                rows={2}
                placeholder="Speak or type your reply..."
              />
              <button
                type="submit"
                disabled={busy || !draft.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#60A5FA] px-4 py-2 text-xs font-semibold text-[#090D18] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                {busy ? "Thinking..." : "Send Turn"}
              </button>
            </form>
          </div>
        )}

        {session?.feedback_report && (
          <div className="mt-6 space-y-3 rounded-2xl border border-[#4ADE80]/30 bg-[#4ADE80]/5 p-4 text-xs">
            <Badge variant="success">Post-Conversation Feedback</Badge>
            <p className="text-sm text-[#F8FAFC]">{session.feedback_report.overall_summary}</p>
            {session.feedback_report.grammar_corrections?.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-semibold text-[#FBBF24]">Grammar Fixes</div>
                {session.feedback_report.grammar_corrections.map((g, idx) => (
                  <div key={idx} className="rounded-lg bg-[#090D18]/70 p-2">
                    <span className="text-[#FBBF24] line-through">{g.original}</span>{" "}
                    <span className="text-[#4ADE80]">→ {g.correction}</span>
                    {g.explanation && <p className="mt-0.5 text-[#94A3B8]">{g.explanation}</p>}
                  </div>
                ))}
              </div>
            )}
            {session.feedback_report.vocabulary_upgrades?.length > 0 && (
              <div>
                <div className="font-semibold text-[#A78BFA]">Vocabulary Upgrades</div>
                <ul className="mt-1 list-disc pl-4 text-[#94A3B8]">
                  {session.feedback_report.vocabulary_upgrades.map((u) => (
                    <li key={u}>{u}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title="Recent Conversations" subtitle="Saved sessions" />
        {historyLoading ? (
          <div className="h-14 animate-pulse rounded-xl bg-[#1B263B]" />
        ) : history.length > 0 ? (
          <div className="space-y-2">
            {history.slice(0, 5).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-xl border border-[#25334C] bg-[#090D18]/50 px-4 py-2.5 text-xs"
              >
                <div>
                  <span className="font-semibold text-[#F8FAFC]">{item.topic}</span>
                  <span className="ml-2 text-[#94A3B8]">({item.scenario_type})</span>
                </div>
                <Badge variant={item.status === "completed" ? "success" : "blue"}>
                  {item.turn_count} turns · {item.status}
                </Badge>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-[#25334C] bg-[#090D18]/40 px-4 py-3 text-xs text-[#94A3B8]">
            No conversation history yet. Start a scenario above and select "End &amp; Get Feedback" when done.
          </p>
        )}
      </Card>
    </div>
  );
}
