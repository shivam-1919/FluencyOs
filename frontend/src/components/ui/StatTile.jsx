import { Badge } from "./Badge";

export function StatTile({
  label,
  value,
  sublabel,
  icon: Icon,
  accent = "blue",
  isSample = false,
}) {
  const accentMap = {
    blue: "text-[#60A5FA] bg-[#60A5FA]/10 border-[#60A5FA]/20",
    purple: "text-[#A78BFA] bg-[#A78BFA]/10 border-[#A78BFA]/20",
    success: "text-[#4ADE80] bg-[#4ADE80]/10 border-[#4ADE80]/20",
    warning: "text-[#FBBF24] bg-[#FBBF24]/10 border-[#FBBF24]/20",
  };

  return (
    <div className="card-surface card-surface-hover flex flex-col justify-between rounded-2xl p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-[#94A3B8]">{label}</span>
        <div className="flex items-center gap-1.5">
          {isSample && <Badge variant="warning">SAMPLE</Badge>}
          {Icon && (
            <div className={`rounded-xl border p-2 ${accentMap[accent] || accentMap.blue}`}>
              <Icon className="h-4 w-4" aria-hidden="true" />
            </div>
          )}
        </div>
      </div>
      <div className="mt-3">
        <div className="font-display tabular-nums text-2xl font-bold tracking-tight text-[#F8FAFC] sm:text-3xl">
          {value}
        </div>
        {sublabel && <p className="mt-1 text-xs text-[#94A3B8]">{sublabel}</p>}
      </div>
    </div>
  );
}
