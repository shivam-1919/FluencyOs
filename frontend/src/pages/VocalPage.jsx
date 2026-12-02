import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, AudioWaveform, CheckCircle2, Pause, Play, RotateCcw, ShieldCheck } from "lucide-react";
import { fetchVocalExercises, fetchVocalHistory, logVocalExercise } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { Badge } from "../components/ui/Badge";
import { Card, CardHeader } from "../components/ui/Card";
import { RequireAuthNotice } from "../components/ui/RequireAuthNotice";

export function VocalPage() {
  const { isAuthenticated } = useAuth();
  const [exercises, setExercises] = useState([]);
  const [selected, setSelected] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [running, setRunning] = useState(false);
  const [history, setHistory] = useState([]);
  const [savedMsg, setSavedMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const timerRef = useRef(null);

  const loadVocal = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [exs, hist] = await Promise.all([fetchVocalExercises(), fetchVocalHistory()]);
      setExercises(exs);
      setHistory(hist);
      if (exs.length > 0) {
        setSelected(exs[0]);
        setSecondsLeft(exs[0].duration_seconds);
      }
    } catch (err) {
      setError(err.message || "Unable to load vocal exercises.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    loadVocal();
  }, [isAuthenticated, loadVocal]);

  useEffect(() => {
    if (!running) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    timerRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [running]);

  function pickExercise(ex) {
    setRunning(false);
    setSelected(ex);
    setSecondsLeft(ex.duration_seconds);
    setSavedMsg("");
  }

  async function handleLog() {
    if (!selected) return;
    setError("");
    try {
      const elapsed = Math.max(5, selected.duration_seconds - secondsLeft || selected.duration_seconds);
      const entry = await logVocalExercise({
        exercise_id: selected.id,
        exercise_name: selected.name,
        duration_seconds: elapsed,
        notes: "Completed safely without strain",
      });
      setHistory((prev) => [entry, ...prev]);
      setSavedMsg("Logged to independent Vocal History (does not alter English/Interview scores).");
    } catch (err) {
      setError(err.message || "Failed to log vocal exercise.");
    }
  }

  if (!isAuthenticated) return <RequireAuthNotice title="Vocal Exercises" />;
  if (loading && exercises.length === 0) return <div className="h-72 animate-pulse rounded-2xl bg-[#151E30]" />;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-4 py-3 text-xs text-[#FBBF24]">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button type="button" onClick={loadVocal} className="rounded-lg bg-[#FBBF24]/20 px-3 py-1 font-semibold">
            Retry
          </button>
        </div>
      )}
      <div className="rounded-2xl border border-[#A78BFA]/30 bg-[#A78BFA]/10 px-4 py-3 text-xs text-[#F8FAFC]">
        <strong>Independent Warm-Up Zone:</strong> Vocal exercises improve breath support, articulation, and pacing—and stay strictly separate from your daily tasks and English/interview scores.
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader
            title="Vocal Warm-Ups"
            subtitle="Breathing, resonance & clarity"
            badge={<AudioWaveform className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />}
          />
          <div className="space-y-2">
            {exercises.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => pickExercise(ex)}
                className={`w-full rounded-xl border p-3 text-left text-xs ${
                  selected?.id === ex.id
                    ? "border-[#A78BFA] bg-[#A78BFA]/15"
                    : "border-white/[0.07] bg-[#090D18]/50"
                }`}
              >
                <div className="font-semibold text-[#F8FAFC]">{ex.name}</div>
                <div className="mt-0.5 text-[#94A3B8]">
                  {ex.category} · {ex.duration_seconds}s
                </div>
              </button>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-2">
          {selected && (
            <div className="space-y-5">
              <CardHeader
                title={selected.name}
                subtitle={selected.category}
                badge={<Badge variant="purple">{selected.duration_seconds}s Routine</Badge>}
              />

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#090D18]/80 p-5">
                <div>
                  <div className="text-xs text-[#94A3B8]">Practice Timer</div>
                  <div className="font-display text-4xl font-bold text-[#60A5FA]">
                    {String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:
                    {String(secondsLeft % 60).padStart(2, "0")}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setRunning((p) => !p)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#60A5FA] px-4 py-2 text-xs font-semibold text-[#090D18]"
                  >
                    {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {running ? "Pause" : "Start Timer"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRunning(false);
                      setSecondsLeft(selected.duration_seconds);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-white/10 px-3 py-2 text-xs text-[#94A3B8]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={handleLog}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#4ADE80]/20 px-4 py-2 text-xs font-semibold text-[#4ADE80]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Log Practice
                  </button>
                </div>
              </div>

              {savedMsg && (
                <div className="rounded-xl border border-[#4ADE80]/30 bg-[#4ADE80]/10 p-3 text-xs text-[#4ADE80]">
                  {savedMsg}
                </div>
              )}

              <div>
                <div className="mb-2 text-xs font-semibold text-[#94A3B8] uppercase">
                  Instructions
                </div>
                <ol className="list-decimal space-y-2 pl-5 text-sm text-[#F8FAFC]">
                  {selected.instructions.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-[#4ADE80]/25 bg-[#4ADE80]/5 p-3 text-xs text-[#94A3B8]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#4ADE80]" aria-hidden="true" />
                <span>{selected.safety_note}</span>
              </div>
            </div>
          )}
        </Card>
      </div>

      {history.length > 0 && (
        <Card>
          <CardHeader title="Recent Vocal Warm-Ups" subtitle="Independent log" />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {history.slice(0, 6).map((h) => (
              <div key={h.id} className="rounded-xl border border-white/10 bg-[#090D18]/50 p-3 text-xs">
                <div className="font-semibold text-[#F8FAFC]">{h.exercise_name}</div>
                <div className="text-[#94A3B8]">{h.duration_seconds}s completed</div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
