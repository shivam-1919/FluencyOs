import { useEffect, useState } from "react";

export function InterviewerAvatar({
  name = "Alex Rivera",
  role = "Staff AI & Engineering Interviewer",
  voiceLabel = "Aoede",
  isSpeaking = false,
  volumeLevel = 0,
  statusText = "Listening...",
}) {
  const [blink, setBlink] = useState(false);

  useEffect(() => {
    const id = setInterval(() => {
      setBlink(true);
      setTimeout(() => setBlink(false), 140);
    }, 3600);
    return () => clearInterval(id);
  }, []);

  const mouthHeight = isSpeaking ? Math.max(4, Math.round(4 + volumeLevel * 18)) : 3;
  const mouthWidth = isSpeaking ? Math.round(24 + volumeLevel * 8) : 22;
  const headTilt = isSpeaking ? Math.sin(Date.now() / 300) * (volumeLevel * 1.4) : 0;
  const glowOpacity = isSpeaking ? 0.25 + volumeLevel * 0.45 : 0.12;

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-[#131C31] via-[#0E1628] to-[#080C17] p-6 select-none">
      {/* Studio Ambient Bokeh Backdrop */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          background: `radial-gradient(circle at 50% 42%, rgba(96, 165, 250, ${glowOpacity}), transparent 58%), radial-gradient(circle at 78% 22%, rgba(167, 139, 250, 0.14), transparent 45%)`,
        }}
      />

      {/* Audio-Reactive Pulse Rings */}
      <div className="relative flex items-center justify-center">
        <div
          className="absolute rounded-full border border-[#60A5FA]/30 transition-transform duration-100"
          style={{
            width: "260px",
            height: "260px",
            transform: `scale(${1 + (isSpeaking ? volumeLevel * 0.16 : 0)})`,
            opacity: isSpeaking ? 0.65 : 0.18,
          }}
        />
        <div
          className="absolute rounded-full border border-[#A78BFA]/25 transition-transform duration-150"
          style={{
            width: "305px",
            height: "305px",
            transform: `scale(${1 + (isSpeaking ? volumeLevel * 0.24 : 0)})`,
            opacity: isSpeaking ? 0.45 : 0.08,
          }}
        />

        {/* Animated Studio Interviewer Portrait */}
        <div
          className="relative flex h-56 w-56 items-center justify-center overflow-hidden rounded-full border-2 border-[#60A5FA]/35 bg-gradient-to-b from-[#1B2844] to-[#0E1526] shadow-2xl sm:h-64 sm:w-64"
          style={{
            transform: `rotate(${headTilt}deg)`,
            transition: "transform 120ms ease-out",
          }}
        >
          <svg
            viewBox="0 0 220 220"
            className="h-full w-full"
            aria-label={`${name} AI Interviewer`}
          >
            {/* Shoulders & Blazer */}
            <path
              d="M35 220 C38 172, 68 156, 110 156 C152 156, 182 172, 185 220 Z"
              fill="#1E293B"
            />
            <path
              d="M84 158 L110 198 L136 158 Z"
              fill="#E2E8F0"
            />
            <path
              d="M104 168 L110 212 L116 168 Z"
              fill="#3B82F6"
            />
            {/* Neck */}
            <rect x="95" y="132" width="30" height="32" rx="12" fill="#D9A78B" />
            {/* Ears */}
            <ellipse cx="64" cy="102" rx="8" ry="13" fill="#CE977A" />
            <ellipse cx="156" cy="102" rx="8" ry="13" fill="#CE977A" />
            {/* Head */}
            <rect x="66" y="48" width="88" height="100" rx="42" fill="#E3B396" />
            {/* Hair */}
            <path
              d="M64 88 C62 50, 86 34, 112 34 C140 34, 158 50, 156 88 C150 66, 136 58, 110 58 C84 58, 70 68, 64 88 Z"
              fill="#1E2436"
            />
            {/* Eyebrows */}
            <path
              d={isSpeaking ? "M80 82 Q90 77 100 81" : "M80 83 Q90 80 100 83"}
              stroke="#1E2436"
              strokeWidth="3.2"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d={isSpeaking ? "M120 81 Q130 77 140 82" : "M120 83 Q130 80 140 83"}
              stroke="#1E2436"
              strokeWidth="3.2"
              strokeLinecap="round"
              fill="none"
            />
            {/* Eyes (with natural blink) */}
            {blink ? (
              <>
                <line x1="82" y1="96" x2="98" y2="96" stroke="#1E2436" strokeWidth="3" strokeLinecap="round" />
                <line x1="122" y1="96" x2="138" y2="96" stroke="#1E2436" strokeWidth="3" strokeLinecap="round" />
              </>
            ) : (
              <>
                <ellipse cx="90" cy="96" rx="6.5" ry="5.5" fill="#FFFFFF" />
                <circle cx="90" cy="96" r="3.6" fill="#1E293B" />
                <circle cx="91.5" cy="94.5" r="1.2" fill="#FFFFFF" />
                <ellipse cx="130" cy="96" rx="6.5" ry="5.5" fill="#FFFFFF" />
                <circle cx="130" cy="96" r="3.6" fill="#1E293B" />
                <circle cx="131.5" cy="94.5" r="1.2" fill="#FFFFFF" />
              </>
            )}
            {/* Nose */}
            <path
              d="M110 95 L107 112 Q110 115 114 112"
              stroke="#BA856A"
              strokeWidth="2.4"
              strokeLinecap="round"
              fill="none"
            />
            {/* Audio-Reactive Mouth */}
            <rect
              x={110 - mouthWidth / 2}
              y={126 - mouthHeight / 2}
              width={mouthWidth}
              height={mouthHeight}
              rx={mouthHeight / 2}
              fill={isSpeaking ? "#7C2D36" : "#9E5B58"}
            />
            {isSpeaking && mouthHeight > 8 && (
              <rect
                x={110 - (mouthWidth - 8) / 2}
                y={126 - mouthHeight / 2 + 1.5}
                width={mouthWidth - 8}
                height={3}
                rx={1.5}
                fill="#F8FAFC"
              />
            )}
          </svg>
        </div>
      </div>

      {/* Name & Live Status Pill */}
      <div className="relative z-10 mt-5 text-center">
        <div className="font-display text-lg font-bold text-[#F8FAFC] sm:text-xl">
          {name}
        </div>
        <div className="text-xs text-[#94A3B8]">
          {role} · Voice: {voiceLabel}
        </div>
        <div className="mt-2.5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#090D18]/80 px-3.5 py-1 text-xs font-medium">
          <span
            className={`h-2 w-2 rounded-full ${
              isSpeaking ? "animate-pulse bg-[#60A5FA]" : "bg-[#4ADE80]"
            }`}
          />
          <span className={isSpeaking ? "text-[#60A5FA]" : "text-[#4ADE80]"}>
            {statusText}
          </span>
        </div>
      </div>
    </div>
  );
}
