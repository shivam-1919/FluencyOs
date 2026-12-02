import { useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { Grid2X2, LogIn, LogOut, Sparkles, UserCircle, X } from "lucide-react";
import { MODULES, PRIMARY_MOBILE_ROUTES } from "../../data/modules";
import { useAuth } from "../../context/AuthContext";
import { ModuleIcon } from "../ui/ModuleIcon";
import { Badge } from "../ui/Badge";

const GROUP_ORDER = [
  "Overview",
  "Core Coaching",
  "Interview Suite",
  "Immersion & Drills",
  "Insights & Voice",
];

export function AppShell({ children, health }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();

  const currentModule =
    MODULES.find((mod) => mod.route === location.pathname) ||
    (location.pathname === "/auth"
      ? { title: "Account Access", phase: 2, active: true }
      : MODULES[0]);

  const primaryMobileModules = MODULES.filter((m) =>
    PRIMARY_MOBILE_ROUTES.includes(m.route)
  );

  const groupedModules = GROUP_ORDER.map((group) => ({
    group,
    items: MODULES.filter((m) => m.group === group),
  }));

  const backendOnline = health?.status === "ok";

  return (
    <div className="app-ambient-bg min-h-dvh text-[#F8FAFC] lg:grid lg:grid-cols-[268px_minmax(0,1fr)]">
      {/* Desktop Left Sidebar */}
      <aside
        aria-label="Primary Sidebar"
        className="hidden border-r border-violet-400/15 bg-[#09071A]/95 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col"
      >
        <div className="flex items-center gap-3 border-b border-violet-400/15 px-5 py-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#7C3AED] to-[#22D3EE] shadow-lg shadow-violet-500/25">
            <Sparkles className="h-5 w-5 text-white" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-lg font-bold tracking-tight text-[#F8FAFC]">
              FluencyOS
            </div>
            <div className="text-[11px] text-[#94A3B8]">
              AI English &amp; Interview Coach
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Modules">
          <div className="space-y-5">
            {groupedModules.map(({ group, items }) => (
              <div key={group}>
                <div className="mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-[#94A3B8]/70 uppercase">
                  {group}
                </div>
                <ul className="space-y-1">
                  {items.map((mod) => (
                    <li key={mod.id}>
                      <NavLink
                        to={mod.route}
                        end={mod.route === "/"}
                        className={({ isActive }) =>
                          `group flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                            isActive
                              ? "border border-[#60A5FA]/30 bg-gradient-to-r from-[#60A5FA]/15 to-[#A78BFA]/10 text-[#F8FAFC]"
                              : "border border-transparent text-[#94A3B8] hover:bg-white/[0.04] hover:text-[#F8FAFC]"
                          }`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <span className="flex min-w-0 items-center gap-2.5">
                              <ModuleIcon
                                id={mod.id}
                                className={`h-4 w-4 shrink-0 ${
                                  isActive
                                    ? "text-[#60A5FA]"
                                    : "text-[#94A3B8] group-hover:text-[#F8FAFC]"
                                }`}
                              />
                              <span className="truncate">{mod.title}</span>
                            </span>
                            {!mod.active && (
                              <span className="shrink-0 rounded-md bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-medium text-[#94A3B8]">
                                P{mod.phase}
                              </span>
                            )}
                          </>
                        )}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>

        <div className="space-y-2.5 border-t border-white/[0.07] p-4">
          <div className="rounded-xl border border-white/[0.07] bg-[#151E30]/90 p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-[#F8FAFC]">Backend &amp; DB</span>
              <span className="inline-flex items-center gap-1.5 text-[11px]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    backendOnline ? "bg-[#4ADE80]" : "bg-[#FBBF24]"
                  }`}
                />
                <span className={backendOnline ? "text-[#4ADE80]" : "text-[#FBBF24]"}>
                  {backendOnline ? health?.database?.dialect || "Connected" : "Checking"}
                </span>
              </span>
            </div>
            <p className="mt-1 truncate text-[11px] text-[#94A3B8]">
              AI: {health?.ai_provider?.active || "gemini"} (
              {health?.ai_provider?.configured ? "key ready" : "key unset"})
            </p>
          </div>

          {isAuthenticated ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#151E30]/60 px-3 py-2 text-xs">
              <button
                type="button"
                onClick={() => navigate("/profile")}
                className="flex min-w-0 items-center gap-2 text-left hover:text-[#60A5FA]"
              >
                <UserCircle className="h-4 w-4 shrink-0 text-[#60A5FA]" aria-hidden="true" />
                <span className="truncate font-medium text-[#F8FAFC]">{user?.full_name}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate("/auth");
                }}
                title="Sign Out"
                aria-label="Sign Out"
                className="rounded-lg p-1 text-[#94A3B8] hover:text-[#FBBF24]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => navigate("/auth")}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#60A5FA]/15 px-3 py-2 text-xs font-semibold text-[#60A5FA] hover:bg-[#60A5FA]/25"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              Sign In / Create Account
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-col pb-24 lg:pb-8">
        <header className="sticky top-0 z-20 border-b border-violet-400/15 bg-[#070614]/88 pt-[env(safe-area-inset-top,0px)] backdrop-blur-xl">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#7C3AED] to-[#22D3EE] shadow-md shadow-violet-500/25 lg:hidden">
                <Sparkles className="h-4 w-4 text-white" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="font-display truncate text-base font-bold text-[#F8FAFC] sm:text-lg">
                    {currentModule.title}
                  </h1>
                  <Badge variant={currentModule.active ? "success" : "purple"}>
                    {currentModule.active ? `Phase ${currentModule.phase} Active` : `Phase ${currentModule.phase}`}
                  </Badge>
                </div>
                <p className="hidden truncate text-xs text-[#94A3B8] sm:block">
                  CS &amp; AI/ML Track · Natural International English
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {!isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => navigate("/auth")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#60A5FA] px-3 py-1.5 text-xs font-semibold text-[#090D18] hover:opacity-90"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign In
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate("/profile")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#151E30] px-3 py-1.5 text-xs font-medium text-[#F8FAFC] hover:border-[#60A5FA]/40"
                >
                  <UserCircle className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
                  <span className="max-w-[120px] truncate">{user?.full_name}</span>
                </button>
              )}
              <Badge variant={backendOnline ? "success" : "warning"} className="hidden sm:inline-flex">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    backendOnline ? "bg-[#4ADE80]" : "bg-[#FBBF24]"
                  }`}
                />
                {backendOnline ? "API + DB Online" : "API Offline"}
              </Badge>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (Pic 1 App Tab Bar with Safe Area Insets) */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-violet-400/20 bg-[#09071B]/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] backdrop-blur-xl lg:hidden"
      >
        <ul className="grid grid-cols-5 gap-1">
          {primaryMobileModules.map((mod) => (
            <li key={mod.id}>
              <NavLink
                to={mod.route}
                end={mod.route === "/"}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-2xl py-1.5 text-[11px] font-medium transition-colors ${
                    isActive
                      ? "bg-[#7C3AED]/25 text-[#A78BFA] shadow-inner shadow-violet-500/20"
                      : "text-[#94A3B8] hover:text-[#F8FAFC]"
                  }`
                }
              >
                <ModuleIcon id={mod.id} className="h-4 w-4" />
                <span className="truncate">{mod.shortTitle}</span>
              </NavLink>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-all-modules"
              className={`flex min-h-[44px] w-full flex-col items-center justify-center gap-1 rounded-2xl py-1.5 text-[11px] font-medium transition-colors ${
                mobileMenuOpen
                  ? "bg-cyan-400/20 text-cyan-300"
                  : "text-[#94A3B8] hover:text-[#F8FAFC]"
              }`}
            >
              <Grid2X2 className="h-4 w-4" aria-hidden="true" />
              <span>Modules</span>
            </button>
          </li>
        </ul>
      </nav>

      {/* Mobile All-Modules Drawer */}
      {mobileMenuOpen && (
        <div
          id="mobile-all-modules"
          role="dialog"
          aria-modal="true"
          aria-label="All FluencyOS Modules"
          className="fixed inset-0 z-40 flex flex-col justify-end bg-black/60 backdrop-blur-sm lg:hidden"
        >
          <div className="max-h-[78dvh] overflow-y-auto rounded-t-3xl border-t border-white/[0.1] bg-[#0F1629] p-5 pb-24">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-bold text-[#F8FAFC]">
                  All FluencyOS Modules
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  12-module personalized English &amp; interview roadmap
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl border border-white/10 p-2 text-[#94A3B8] hover:text-[#F8FAFC]"
                aria-label="Close modules drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {MODULES.map((mod) => (
                <NavLink
                  key={mod.id}
                  to={mod.route}
                  end={mod.route === "/"}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center justify-between gap-2 rounded-xl border p-3 text-left text-xs font-medium ${
                      isActive
                        ? "border-[#60A5FA]/40 bg-[#60A5FA]/15 text-[#F8FAFC]"
                        : "border-white/[0.07] bg-[#151E30] text-[#94A3B8] hover:text-[#F8FAFC]"
                    }`
                  }
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <ModuleIcon id={mod.id} className="h-4 w-4 shrink-0 text-[#60A5FA]" />
                    <span className="truncate">{mod.title}</span>
                  </span>
                  {!mod.active && (
                    <span className="shrink-0 text-[10px] text-[#94A3B8]">P{mod.phase}</span>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
