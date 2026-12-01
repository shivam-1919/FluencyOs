import { useNavigate } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Layers } from "lucide-react";
import { Card, CardHeader } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { ModuleIcon } from "../components/ui/ModuleIcon";

export function ModulePlaceholderPage({ module }) {
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card>
        <CardHeader
          title={module.title}
          subtitle={`Scheduled for Phase ${module.phase} of the FluencyOS incremental build`}
          badge={<Badge variant="purple">Phase {module.phase} Roadmap</Badge>}
          action={
            <button
              type="button"
              onClick={() => navigate("/")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#090D18] px-3 py-1.5 text-xs font-medium text-[#F8FAFC] hover:border-[#60A5FA]/40"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Dashboard
            </button>
          }
        />

        <div className="flex items-start gap-4 rounded-2xl border border-white/[0.07] bg-[#090D18]/60 p-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#60A5FA]/15 text-[#60A5FA]">
            <ModuleIcon id={module.id} className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm leading-relaxed text-[#F8FAFC]">
              {module.description}
            </p>
            <p className="mt-2 text-xs text-[#94A3B8]">
              In Phase 1, navigation, dark theme tokens, and the FastAPI dashboard contract are active. This module will be implemented with real persistence and AI/speech integration in Phase {module.phase}.
            </p>
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wider text-[#94A3B8] uppercase">
            <Layers className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
            Planned Capabilities
          </div>
          <ul className="space-y-2">
            {module.capabilities.map((cap) => (
              <li
                key={cap}
                className="flex items-start gap-2.5 rounded-xl border border-white/[0.06] bg-[#090D18]/40 px-3.5 py-2.5 text-sm text-[#F8FAFC]"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#4ADE80]"
                  aria-hidden="true"
                />
                <span>{cap}</span>
              </li>
            ))}
          </ul>
        </div>
      </Card>
    </div>
  );
}
