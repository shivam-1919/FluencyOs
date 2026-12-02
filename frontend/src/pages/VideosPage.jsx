import { useCallback, useEffect, useState } from "react";
import { AlertCircle, ExternalLink, Link2, PlaySquare, Volume2 } from "lucide-react";
import { fetchVideos, submitVideoPractice } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { speakText } from "../utils/speech";
import { Badge } from "../components/ui/Badge";
import { Card, CardHeader } from "../components/ui/Card";
import { RequireAuthNotice } from "../components/ui/RequireAuthNotice";
import { VoiceRecorderBox } from "../components/speech/VoiceRecorderBox";

function extractYoutubeId(rawUrl) {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return "";
  try {
    const u = new URL(trimmed);
    if (u.hostname.includes("youtu.be")) {
      return u.pathname.replace("/", "").slice(0, 11);
    }
    const vParam = u.searchParams.get("v");
    if (vParam) return vParam.slice(0, 11);
    const parts = u.pathname.split("/").filter(Boolean);
    const idx = parts.findIndex((p) => p === "embed" || p === "shorts" || p === "live");
    if (idx !== -1 && parts[idx + 1]) return parts[idx + 1].slice(0, 11);
  } catch {
    const match = trimmed.match(/([a-zA-Z0-9_-]{11})/);
    return match ? match[1] : "";
  }
  return "";
}

export function VideosPage() {
  const { isAuthenticated } = useAuth();
  const [videos, setVideos] = useState([]);
  const [formatFilter, setFormatFilter] = useState("All");
  const [customUrl, setCustomUrl] = useState("");
  const [urlError, setUrlError] = useState("");
  const [selected, setSelected] = useState(null);
  const [showTranscript, setShowTranscript] = useState(true);
  const [answers, setAnswers] = useState({});
  const [summaryTranscript, setSummaryTranscript] = useState("");
  const [metrics, setMetrics] = useState({ durationSeconds: 30 });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const loadVideos = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const list = await fetchVideos();
      setVideos(list);
      const dailyPick = list.find((v) => v.is_daily_pick);
      if (dailyPick) setSelected(dailyPick);
      else if (list.length > 0) setSelected(list[0]);
    } catch (err) {
      setError(err.message || "Unable to load video learning library.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    loadVideos();
  }, [isAuthenticated, loadVideos]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!selected) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await submitVideoPractice({
        video_id: selected.id,
        answers,
        summary_transcript: summaryTranscript,
        summary_duration_seconds: metrics.durationSeconds,
      });
      setResult(res);
    } catch (err) {
      setError(err.message || "Failed to evaluate video summary.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleLoadCustomVideo(e) {
    e.preventDefault();
    setUrlError("");
    const vid = extractYoutubeId(customUrl);
    if (!vid) {
      setUrlError("Paste a valid YouTube link (e.g. youtube.com/watch?v=... or youtu.be/...).");
      return;
    }
    const customItem = {
      id: `custom-${vid}`,
      title: "Custom YouTube Clip Practice",
      speaker: "Your Selected Video",
      category: "Custom Shadowing & Spoken Summary",
      format_tag: "Custom",
      is_daily_pick: false,
      duration_label: "Custom",
      embed_url: `https://www.youtube-nocookie.com/embed/${vid}`,
      watch_url: `https://www.youtube.com/watch?v=${vid}`,
      transcript_excerpt:
        "Watch or open the video in YouTube, then speak a crisp 30–60 second summary covering the main argument, vocabulary, and key takeaway.",
      vocabulary: [],
      questions: [],
    };
    setSelected(customItem);
    setAnswers({});
    setSummaryTranscript("");
    setResult(null);
  }

  if (!isAuthenticated) return <RequireAuthNotice title="Video Learning" />;
  if (loading && videos.length === 0) return <div className="h-72 animate-pulse rounded-2xl bg-[#151E30]" />;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-4 py-3 text-xs text-[#FBBF24]">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button type="button" onClick={loadVideos} className="rounded-lg bg-[#FBBF24]/20 px-3 py-1 font-semibold">
            Retry
          </button>
        </div>
      )}

      {/* Custom Any-YouTube Practice Bar */}
      <Card>
        <form onSubmit={handleLoadCustomVideo} className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-[#25334C] bg-[#090D18] px-3 py-2">
            <Link2 className="h-4 w-4 shrink-0 text-[#60A5FA]" aria-hidden="true" />
            <input
              type="text"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder="Paste ANY YouTube URL (TED Talk, Podcast, Tech Talk) to practice speaking summary..."
              className="w-full bg-transparent text-xs text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none sm:text-sm"
            />
          </div>
          <button
            type="submit"
            className="min-h-[44px] shrink-0 rounded-xl bg-gradient-to-r from-[#60A5FA] to-[#A78BFA] px-4 py-2 text-xs font-semibold text-[#090D18]"
          >
            Load Video
          </button>
        </form>
        {urlError && <p className="mt-2 text-xs text-[#FBBF24]">{urlError}</p>}
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader
            title="Video Library"
            subtitle="Podcasts, movies, series, TED, System Design & AI talks"
            badge={<PlaySquare className="h-4 w-4 text-[#60A5FA]" aria-hidden="true" />}
          />
          <div className="mb-3 flex flex-wrap gap-1.5">
            {["All", "TED Talk", "Podcast", "Movie Clip", "Web-Series", "Communication Talk", "Tech & AI"].map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormatFilter(fmt)}
                className={`rounded-lg border px-2 py-1 text-[11px] font-medium ${
                  formatFilter === fmt
                    ? "border-[#60A5FA] bg-[#60A5FA]/20 text-[#60A5FA]"
                    : "border-white/10 bg-[#090D18] text-[#94A3B8]"
                }`}
              >
                {fmt}
              </button>
            ))}
          </div>
          <div className="space-y-2.5">
            {videos
              .filter((v) => formatFilter === "All" || v.format_tag === formatFilter)
              .map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  setSelected(v);
                  setAnswers({});
                  setSummaryTranscript("");
                  setResult(null);
                }}
                className={`w-full rounded-xl border p-3 text-left text-xs transition-colors ${
                  selected?.id === v.id
                    ? "border-[#60A5FA] bg-[#60A5FA]/15"
                    : "border-white/[0.07] bg-[#090D18]/50 hover:border-white/20"
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <Badge variant="purple">{v.format_tag}</Badge>
                  {v.is_daily_pick && <Badge variant="warning">Today's Clip</Badge>}
                </div>
                <div className="font-semibold text-[#F8FAFC]">{v.title}</div>
                <div className="mt-1 text-[#94A3B8]">
                  {v.speaker} · {v.duration_label}
                </div>
              </button>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-2">
          {selected && (
            <div className="space-y-5">
              <CardHeader
                title={selected.title}
                subtitle={selected.category}
                action={
                  <a
                    href={selected.watch_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl border border-white/10 px-3 py-1.5 text-xs text-[#60A5FA]"
                  >
                    YouTube
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                }
              />

              <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#090D18]">
                <iframe
                  title={selected.title}
                  src={selected.embed_url}
                  referrerPolicy="strict-origin-when-cross-origin"
                  className="aspect-video w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                />
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#94A3B8] uppercase">
                    Key Subtitles &amp; Excerpt
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowTranscript((p) => !p)}
                    className="text-xs text-[#60A5FA]"
                  >
                    {showTranscript ? "Hide" : "Show"}
                  </button>
                </div>
                {showTranscript && (
                  <p className="rounded-xl border border-white/10 bg-[#090D18]/60 p-3.5 text-xs leading-relaxed text-[#F8FAFC]">
                    {selected.transcript_excerpt}
                  </p>
                )}
              </div>

              {selected.vocabulary?.length > 0 && (
                <div>
                  <div className="mb-2 text-xs font-semibold text-[#94A3B8] uppercase">
                    Extracted Vocabulary
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {selected.vocabulary.map((item) => (
                      <div key={item.term} className="rounded-xl border border-white/10 bg-[#090D18]/50 p-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#60A5FA]">{item.term}</span>
                          <button
                            type="button"
                            onClick={() => speakText(item.term, { rate: 0.9 })}
                            className="text-[#A78BFA]"
                            aria-label={`Pronounce ${item.term}`}
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="mt-1 text-[#F8FAFC]">{item.meaning}</p>
                        <p className="mt-1 text-[11px] text-[#94A3B8] italic">{item.example}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4 border-t border-white/10 pt-4">
                <div className="text-xs font-semibold text-[#F8FAFC]">
                  Comprehension &amp; Spoken Summary Task
                </div>
                {selected.questions.map((q) => (
                  <div key={q.id} className="rounded-xl border border-white/10 bg-[#090D18]/50 p-3 text-xs">
                    <p className="mb-2 font-medium text-[#F8FAFC]">{q.prompt}</p>
                    <div className="space-y-1.5">
                      {q.options.map((opt, idx) => (
                        <label key={opt} className="flex items-center gap-2 text-[#94A3B8]">
                          <input
                            type="radio"
                            name={q.id}
                            checked={answers[q.id] === idx}
                            onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: idx }))}
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}

                <VoiceRecorderBox
                  value={summaryTranscript}
                  onChange={setSummaryTranscript}
                  onMetricsChange={setMetrics}
                  rows={3}
                  placeholder="Speak a 30-second summary of what you learned from this video..."
                />

                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-gradient-to-r from-[#60A5FA] to-[#A78BFA] px-5 py-2.5 text-xs font-semibold text-[#090D18]"
                >
                  {submitting ? "Evaluating..." : "Save Video Comprehension & Summary"}
                </button>
              </form>

              {result && (
                <div className="rounded-xl border border-[#4ADE80]/30 bg-[#4ADE80]/10 p-4 text-xs">
                  <Badge variant="success">Comprehension: {result.comprehension_score}%</Badge>
                  {result.summary_wpm > 0 && (
                    <p className="mt-2 text-[#F8FAFC]">
                      Summary Pace: {result.summary_wpm} WPM · Fluency:{" "}
                      {result.summary_feedback?.fluency_score ?? "—"}/100
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
