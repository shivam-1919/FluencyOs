export const MODULES = [
  {
    id: "dashboard",
    title: "Dashboard",
    shortTitle: "Home",
    route: "/",
    phase: 1,
    active: true,
    group: "Overview",
    description:
      "Daily adaptive tasks, streak, study time, CEFR baseline status, skill breakdown, upcoming interview, and adaptive recommendations.",
  },
  {
    id: "assessment",
    title: "Initial Assessment",
    shortTitle: "Assess",
    route: "/assessment",
    phase: 3,
    active: true,
    group: "Core Coaching",
    description:
      "Diagnostic evaluation across grammar, vocabulary, speaking, reading, listening, and pronunciation to estimate CEFR level (A1–C2).",
  },
  {
    id: "reading",
    title: "Reading Studio",
    shortTitle: "Reading",
    route: "/reading",
    phase: 3,
    active: true,
    group: "Core Coaching",
    description:
      "Level-matched technical & general passages with microphone read-aloud, speed tracking, pauses, and difficult-word pronunciation feedback.",
  },
  {
    id: "speaking",
    title: "Speaking Studio",
    shortTitle: "Speak",
    route: "/speaking",
    phase: 4,
    active: true,
    group: "Core Coaching",
    description:
      "Daily speaking challenges with voice recording, transcription, filler-word detection, hesitation timing, grammar, and pace metrics.",
  },
  {
    id: "conversation",
    title: "AI Conversation",
    shortTitle: "Chat AI",
    route: "/conversation",
    phase: 5,
    active: true,
    group: "Core Coaching",
    description:
      "Context-aware conversational AI partner for everyday, social, professional, and opinion discussions with post-session feedback.",
  },
  {
    id: "interview",
    title: "AI Interview Studio",
    shortTitle: "Interview",
    route: "/interview",
    phase: 6,
    active: true,
    group: "Interview Suite",
    description:
      "Realistic webcam + microphone mock interviews across HR, Technical, Behavioral, Project-Based, and Pressure modes.",
  },
  {
    id: "evaluation",
    title: "Interview Evaluation",
    shortTitle: "Eval",
    route: "/evaluation",
    phase: 6,
    active: true,
    group: "Interview Suite",
    description:
      "Deep answer-by-answer review tracking hesitation, pauses, filler words, technical correctness, relevance, and stronger rewrites.",
  },
  {
    id: "videos",
    title: "Video Learning",
    shortTitle: "Videos",
    route: "/videos",
    phase: 8,
    active: true,
    group: "Immersion & Drills",
    description:
      "Curated TED Talks, tech explanations, and communication lessons via official embeds with vocabulary extraction and speaking summaries.",
  },
  {
    id: "quiz",
    title: "Daily Quiz",
    shortTitle: "Quiz",
    route: "/quiz",
    phase: 3,
    active: true,
    group: "Immersion & Drills",
    description:
      "Adaptive grammar, vocabulary, sentence formation, word choice, listening, and situational drills with automatic mistake revision.",
  },
  {
    id: "analytics",
    title: "Progress Analytics",
    shortTitle: "Analytics",
    route: "/analytics",
    phase: 8,
    active: true,
    group: "Insights & Voice",
    description:
      "Daily, weekly, and monthly trends across fluency, grammar, pronunciation, vocabulary, interview readiness, and searchable mistake logs.",
  },
  {
    id: "vocal",
    title: "Vocal Exercises",
    shortTitle: "Vocal",
    route: "/vocal",
    phase: 8,
    active: true,
    group: "Insights & Voice",
    description:
      "Independent voice warm-ups: breathing, humming, lip trills, articulation, tongue twisters, projection, and controlled pace.",
  },
  {
    id: "profile",
    title: "Learner Profile",
    shortTitle: "Profile",
    route: "/profile",
    phase: 2,
    active: true,
    group: "Insights & Voice",
    description:
      "Authentication, CS/AI-ML career preferences, target roles, database persistence, and AI/speech provider settings.",
  },
];

export const PRIMARY_MOBILE_ROUTES = ["/", "/speaking", "/interview", "/quiz"];
