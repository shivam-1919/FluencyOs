import { useNavigate } from "react-router-dom";
import { LogIn } from "lucide-react";
import { Badge } from "./Badge";
import { Card, CardHeader } from "./Card";

export function RequireAuthNotice({ title }) {
  const navigate = useNavigate();
  return (
    <div className="mx-auto max-w-2xl">
      <Card>
        <CardHeader
          title={title}
          subtitle="Sign in or create an account to run and save your coaching sessions"
          badge={<Badge variant="warning">Account Required</Badge>}
        />
        <p className="text-sm text-[#94A3B8]">
          FluencyOS saves every assessment, speech metric, mistake revision, and interview evaluation in your personal database profile so the Adaptive Engine can personalize future lessons.
        </p>
        <button
          type="button"
          onClick={() => navigate("/auth")}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#60A5FA] to-[#A78BFA] px-4 py-2 text-xs font-semibold text-[#090D18]"
        >
          <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
          Sign In / Create Account
        </button>
      </Card>
    </div>
  );
}
