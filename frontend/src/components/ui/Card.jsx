export function Card({ children, className = "", hover = false }) {
  return (
    <section
      className={`card-surface rounded-2xl p-5 sm:p-6 ${
        hover ? "card-surface-hover" : ""
      } ${className}`}
    >
      {children}
    </section>
  );
}

export function CardHeader({ title, subtitle, badge, action }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-base font-semibold tracking-tight text-[#F8FAFC] sm:text-lg">
            {title}
          </h2>
          {badge}
        </div>
        {subtitle && (
          <p className="mt-0.5 text-xs text-[#94A3B8] sm:text-sm">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
