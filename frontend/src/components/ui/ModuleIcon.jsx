import {
  Activity,
  AudioWaveform,
  BookOpen,
  Briefcase,
  CheckSquare,
  ClipboardCheck,
  Compass,
  LayoutDashboard,
  MessageSquare,
  Mic,
  PlaySquare,
  UserCircle,
} from "lucide-react";

const ICON_MAP = {
  dashboard: LayoutDashboard,
  assessment: Compass,
  reading: BookOpen,
  speaking: Mic,
  conversation: MessageSquare,
  interview: Briefcase,
  evaluation: ClipboardCheck,
  videos: PlaySquare,
  quiz: CheckSquare,
  analytics: Activity,
  vocal: AudioWaveform,
  profile: UserCircle,
};

export function ModuleIcon({ id, className = "h-4 w-4" }) {
  const Icon = ICON_MAP[id] || LayoutDashboard;
  return <Icon className={className} aria-hidden="true" />;
}
