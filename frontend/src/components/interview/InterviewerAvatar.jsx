import { useEffect, useState } from "react";
import { Mic, MicOff, Sparkles, Volume2 } from "lucide-react";

const LEFT_BARS = [0.28, 0.52, 0.82, 1.0, 0.72, 0.45, 0.68, 0.36];
const RIGHT_BARS = [0.36, 0.68, 0.45, 0.72, 1.0, 0.82, 0.52, 0.28];
const USER_WAVE = [0.3, 0.65, 1.0, 0.55, 0.85, 0.45, 0.75, 0.35];

export function InterviewerAvatar({
  name = "Alex Rivera",
  role = "AI Interview Coach",
  voiceLabel = "Aoede",
  isSpeaking = false,
  volumeLevel = 0,
  micLevel = 0,
  micMuted = false,
  camEnabled = true,
  eyeContactPct = 0,
  facePresentPct = 100,
  headStabilityPct = 100,
  gazeHint = "Camera ready",
  statusText = "Listening — speak naturally",
}) {
  const [blink, setBlink] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setBlink(true);
      setTimeout(() => setBlink(false), 140);
    }, 3400);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => (t + 1) % 100), 110);
    return () => clearInterval(id);
  }, []);

  const ringRadius = 28;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const scorePct = camEnabled ? Math.max(0, Math.min(100, Math.round(eyeContactPct || 0))) : 100;
  const ringOffset = ringCircumference * (1 - scorePct / 100);
  const userTalking = !micMuted && micLevel > 0.06;
  const aiGlow = isSpeaking ? 0.45 + volumeLevel * 0.45 : 0.22;

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-3xl border border-[#25334C] bg-[#090D18] p-4 select-none sm:p-6">
      {/* Studio Cyan-Purple Atmospheric Glow anchored to #090D18 */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 46%, rgba(34, 211, 238, ${aiGlow * 0.36}), rgba(167, 139, 250, 0.14) 38%, rgba(9, 13, 24, 0.96) 76%)`,
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(96,165,250,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(167,139,250,0.12) 1px, transparent 1px)",
          backgroundSize: "38px 38px",
          maskImage: "radial-gradient(circle at 50% 48%, black 30%, transparent 78%)",
        }}
      />

      {/* Top-Left Floating Ring Card (Honest Eye-Contact Estimate Label) */}
      <div className="absolute top-3 left-3 z-10 flex items-center gap-2.5 rounded-2xl border border-[#25334C] bg-[#0C1220]/85 px-3 py-2.5 shadow-xl backdrop-blur-md sm:top-5 sm:left-5">
        <div className="relative flex h-14 w-14 items-center justify-center sm:h-16 sm:w-16">
          <svg className="h-full w-full -rotate-90" viewBox="0 0 68 68" aria-hidden="true">
            <defs>
              <linearGradient id="scoreRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#22D3EE" />
                <stop offset="100%" stopColor="#4ADE80" />
              </linearGradient>
            </defs>
            <circle
              cx="34"
              cy="34"
              r={ringRadius}
              fill="none"
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="5"
            />
            <circle
              cx="34"
              cy="34"
              r={ringRadius}
              fill="none"
              stroke="url(#scoreRingGrad)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              className="transition-all duration-300"
            />
          </svg>
          <span className="font-display absolute text-xs font-bold text-[#F8FAFC] sm:text-sm">
            {camEnabled ? `${scorePct}%` : "ON"}
          </span>
        </div>
        <div className="hidden pr-1 sm:block">
          <div className="text-[10px] font-medium text-[#94A3B8]">
            {camEnabled ? "Eye Contact [Est]" : "Voice Mode"}
          </div>
          <div className="text-xs font-semibold text-[#60A5FA]">
            {camEnabled ? (scorePct >= 70 ? "Focused" : "Look at Cam") : "Audio Active"}
          </div>
        </div>
      </div>

      {/* Top-Right Floating AI Voice Waveform Card */}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-2.5 rounded-2xl border border-[#25334C] bg-[#0C1220]/85 px-3 py-2 shadow-xl backdrop-blur-md sm:top-5 sm:right-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400/25 to-violet-500/25 text-cyan-300">
          <Volume2 className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <div className="text-[10px] text-[#94A3B8]">{voiceLabel} AI</div>
          <div className="mt-0.5 flex h-4 items-center gap-0.5">
            {USER_WAVE.map((factor, i) => {
              const phase = Math.abs(Math.sin((tick + i * 3) * 0.45));
              const h = isSpeaking ? 4 + (volumeLevel * 10 + phase * 4) * factor : 3 + phase * 3;
              return (
                <span
                  key={i}
                  className="w-1 rounded-full bg-gradient-to-t from-violet-400 to-cyan-300 transition-all duration-100"
                  style={{ height: `${Math.min(16, Math.round(h))}px` }}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Center Stage: Symmetrical Audio Waveform + Glowing Bot/Orb */}
      <div className="relative z-10 flex flex-col items-center justify-center">
        <div className="relative flex items-center justify-center gap-3 sm:gap-5">
          {/* Left Equalizer Bars */}
          <div className="flex h-20 items-center gap-1 sm:gap-1.5" aria-hidden="true">
            {LEFT_BARS.map((base, idx) => {
              const wave = Math.abs(Math.sin((tick + idx * 2) * 0.4));
              const boost = isSpeaking ? volumeLevel * 44 * base + wave * 14 : 6 + wave * 8 * base;
              return (
                <span
                  key={idx}
                  className="w-1 rounded-full bg-gradient-to-t from-violet-500 via-cyan-400 to-cyan-200 transition-all duration-100 sm:w-1.5"
                  style={{
                    height: `${Math.min(68, Math.max(8, Math.round(boost)))}px`,
                    opacity: isSpeaking ? 0.95 : 0.45,
                  }}
                />
              );
            })}
          </div>

          {/* Glowing Luminous AI Companion Bot */}
          <div className="relative flex items-center justify-center">
            <div
              className="absolute h-44 w-44 rounded-full border border-cyan-300/30 transition-transform duration-150 sm:h-52 sm:w-52"
              style={{
                transform: `scale(${1 + (isSpeaking ? volumeLevel * 0.16 : 0.02)})`,
                boxShadow: isSpeaking
                  ? "0 0 60px rgba(34, 211, 238, 0.35), inset 0 0 36px rgba(139, 92, 246, 0.25)"
                  : "0 0 36px rgba(56, 189, 248, 0.18)",
              }}
            />
            <div
              className="absolute h-56 w-56 rounded-full border border-violet-400/20 transition-transform duration-200 sm:h-64 sm:w-64"
              style={{
                transform: `scale(${1 + (isSpeaking ? volumeLevel * 0.24 : 0)})`,
                opacity: isSpeaking ? 0.75 : 0.25,
              }}
            />

            <div className="relative flex h-32 w-32 items-center justify-center rounded-full border border-cyan-300/50 bg-gradient-to-b from-cyan-400/20 via-[#141B38]/90 to-violet-600/30 shadow-[0_0_50px_rgba(34,211,238,0.35)] backdrop-blur-md sm:h-36 sm:w-36">
              <svg viewBox="0 0 140 140" className="h-full w-full p-2" aria-label={`${name} AI Coach`}>
                <defs>
                  <linearGradient id="orbRim" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#67E8F9" />
                    <stop offset="55%" stopColor="#A78BFA" />
                    <stop offset="100%" stopColor="#38BDF8" />
                  </linearGradient>
                  <linearGradient id="botFace" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#1B254B" />
                    <stop offset="100%" stopColor="#090D1E" />
                  </linearGradient>
                </defs>
                {/* Side glowing ears/pods matching Pic 2 bot silhouette */}
                <rect x="12" y="54" width="12" height="32" rx="6" fill="url(#orbRim)" opacity="0.85" />
                <rect x="116" y="54" width="12" height="32" rx="6" fill="url(#orbRim)" opacity="0.85" />
                {/* Rounded futuristic bot head shell */}
                <rect
                  x="22"
                  y="24"
                  width="96"
                  height="90"
                  rx="38"
                  fill="url(#orbRim)"
                  opacity="0.92"
                />
                {/* Inner dark screen visor */}
                <rect
                  x="31"
                  y="35"
                  width="78"
                  height="68"
                  rx="28"
                  fill="url(#botFace)"
                />
                {/* Expressive glowing eyes (happy crescent arcs like Pic 2!) */}
                {blink ? (
                  <>
                    <line x1="46" y1="64" x2="61" y2="64" stroke="#67E8F9" strokeWidth="3.5" strokeLinecap="round" />
                    <line x1="79" y1="64" x2="94" y2="64" stroke="#67E8F9" strokeWidth="3.5" strokeLinecap="round" />
                  </>
                ) : (
                  <>
                    <path
                      d="M45 66 Q53 54 61 66"
                      fill="none"
                      stroke="#67E8F9"
                      strokeWidth="4.2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M79 66 Q87 54 95 66"
                      fill="none"
                      stroke="#67E8F9"
                      strokeWidth="4.2"
                      strokeLinecap="round"
                    />
                  </>
                )}
                {/* Voice-reactive luminous smile/waveform mouth */}
                {isSpeaking ? (
                  <ellipse
                    cx="70"
                    cy="83"
                    rx={Math.round(9 + volumeLevel * 7)}
                    ry={Math.max(4, Math.round(4 + volumeLevel * 8))}
                    fill="#67E8F9"
                    opacity="0.92"
                  />
                ) : (
                  <path
                    d="M60 80 Q70 89 80 80"
                    fill="none"
                    stroke="#A5F3FC"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                )}
              </svg>
            </div>
          </div>

          {/* Right Equalizer Bars */}
          <div className="flex h-20 items-center gap-1 sm:gap-1.5" aria-hidden="true">
            {RIGHT_BARS.map((base, idx) => {
              const wave = Math.abs(Math.sin((tick + idx * 2 + 1) * 0.4));
              const boost = isSpeaking ? volumeLevel * 44 * base + wave * 14 : 6 + wave * 8 * base;
              return (
                <span
                  key={idx}
                  className="w-1 rounded-full bg-gradient-to-t from-violet-500 via-cyan-400 to-cyan-200 transition-all duration-100 sm:w-1.5"
                  style={{
                    height: `${Math.min(68, Math.max(8, Math.round(boost)))}px`,
                    opacity: isSpeaking ? 0.95 : 0.45,
                  }}
                />
              );
            })}
          </div>
        </div>

        {/* Agent Name & Live Voice Status Pill */}
        <div className="mt-5 text-center">
          <div className="font-display flex items-center justify-center gap-1.5 text-base font-bold text-[#F8FAFC] sm:text-lg">
            <Sparkles className="h-4 w-4 text-cyan-300" aria-hidden="true" />
            <span>{name}</span>
          </div>
          <p className="text-[11px] text-[#94A3B8]">{role}</p>
          <div className="mt-2 inline-flex items-center gap-2 rounded-full border border-cyan-400/25 bg-[#0F1733]/85 px-3.5 py-1 text-xs font-medium backdrop-blur-md">
            <span
              className={`h-2 w-2 rounded-full ${
                isSpeaking
                  ? "animate-ping bg-cyan-300"
                  : userTalking
                  ? "animate-pulse bg-[#4ADE80]"
                  : "bg-violet-400"
              }`}
            />
            <span className={isSpeaking ? "text-cyan-200" : userTalking ? "text-[#4ADE80]" : "text-[#CBD5E1]"}>
              {userTalking && !isSpeaking ? "Hearing your voice..." : statusText}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom-Left Floating Speaking Pill (Pic 2 Style: Mic + Live Voice Bars) */}
      <div className="absolute bottom-24 left-3 z-10 hidden items-center gap-2.5 rounded-2xl border border-white/15 bg-[#0E132B]/75 px-3 py-2 shadow-xl backdrop-blur-xl sm:bottom-5 sm:left-5 sm:flex">
        <div
          className={`flex h-8 w-8 items-center justify-center rounded-xl ${
            micMuted
              ? "bg-amber-400/20 text-amber-300"
              : userTalking
              ? "bg-emerald-400/25 text-emerald-300"
              : "bg-cyan-400/15 text-cyan-300"
          }`}
        >
          {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </div>
        <span className="text-xs font-medium text-[#E2E8F0]">
          {micMuted ? "muted" : userTalking ? "speaking" : "ready"}
        </span>
        <div className="flex h-4 items-center gap-0.5">
          {USER_WAVE.slice(0, 6).map((f, i) => {
            const h = micMuted
              ? 3
              : 4 + micLevel * 14 * f + (userTalking ? Math.abs(Math.sin(tick + i)) * 3 : 0);
            return (
              <span
                key={i}
                className={`w-1 rounded-full transition-all duration-75 ${
                  userTalking ? "bg-emerald-300" : "bg-cyan-300/60"
                }`}
                style={{ height: `${Math.min(16, Math.round(h))}px` }}
              />
            );
          })}
        </div>
      </div>

      {/* Bottom-Right Feedback Bars (hidden on tiny phones where PiP lives, shown on larger viewports) */}
      <div className="pointer-events-none absolute top-24 right-3 z-10 hidden w-44 rounded-2xl border border-white/15 bg-[#0E132B]/70 p-3 shadow-xl backdrop-blur-xl md:top-auto md:bottom-5 md:right-60 md:block">
        <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-[#F8FAFC]">
          <span>Live Presence</span>
          <span className="text-[10px] text-cyan-300">{camEnabled ? gazeHint : "Mic Only"}</span>
        </div>
        <div className="space-y-1.5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-300"
              style={{ width: `${camEnabled ? Math.round(facePresentPct || 0) : 100}%` }}
            />
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all duration-300"
              style={{ width: `${camEnabled ? Math.round(headStabilityPct || 0) : 90}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
