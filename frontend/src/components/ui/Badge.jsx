const VARIANT_CLASSES = {
  blue: "bg-[#60A5FA]/15 text-[#60A5FA] border-[#60A5FA]/30",
  purple: "bg-[#A78BFA]/15 text-[#A78BFA] border-[#A78BFA]/30",
  success: "bg-[#4ADE80]/15 text-[#4ADE80] border-[#4ADE80]/30",
  warning: "bg-[#FBBF24]/15 text-[#FBBF24] border-[#FBBF24]/30",
  neutral: "bg-slate-800/80 text-[#94A3B8] border-slate-700/80",
};

export function Badge({ children, variant = "neutral", className = "" }) {
  const styles = VARIANT_CLASSES[variant] || VARIANT_CLASSES.neutral;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide ${styles} ${className}`}
    >
      {children}
    </span>
  );
}
