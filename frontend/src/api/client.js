export function getApiBaseUrl() {
  const envUrl = (import.meta.env?.VITE_API_BASE_URL || "")
    .trim()
    .replace(/\/+$/, "");
  if (envUrl) {
    return envUrl.endsWith("/api/v1") ? envUrl : `${envUrl}/api/v1`;
  }
  if (typeof window !== "undefined") {
    const { origin, hostname, port } = window.location;
    if ((hostname === "localhost" || hostname === "127.0.0.1") && port === "5173") {
      return "http://127.0.0.1:8000/api/v1";
    }
    if (origin.startsWith("http://") || origin.startsWith("https://")) {
      return `${origin}/api/v1`;
    }
  }
  return "http://127.0.0.1:8000/api/v1";
}

const API_BASE_URL = getApiBaseUrl();

const TOKEN_STORAGE_KEY = "fluencyos_token";

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      if (data?.detail) {
        detail = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      // Ignore JSON parse failure
    }
    const err = new Error(detail);
    err.status = response.status;
    throw err;
  }

  return response.json();
}

export const fetchHealth = () => request("/health");

// Auth & Profile
export const registerAccount = (payload) =>
  request("/auth/register", { method: "POST", body: JSON.stringify(payload) });
export const loginAccount = (payload) =>
  request("/auth/login", { method: "POST", body: JSON.stringify(payload) });
export const fetchCurrentUser = () => request("/auth/me");
export const fetchProfile = () => request("/profile");
export const updateProfile = (payload) =>
  request("/profile", { method: "PUT", body: JSON.stringify(payload) });

// Dashboard
export const fetchDashboard = (mode = "actual") =>
  request(`/dashboard?mode=${encodeURIComponent(mode)}`);
export const toggleDailyTask = (taskId) =>
  request(`/dashboard/tasks/${encodeURIComponent(taskId)}/toggle`, { method: "PATCH" });
export const createDailyTask = (payload) =>
  request("/dashboard/tasks", { method: "POST", body: JSON.stringify(payload) });
export const updateInterviewTarget = (payload) =>
  request("/dashboard/interview-target", { method: "PUT", body: JSON.stringify(payload) });

// Phase 3: Assessment, Reading, Quiz
export const fetchAssessmentQuestions = () => request("/assessment/questions");
export const submitAssessment = (payload) =>
  request("/assessment/submit", { method: "POST", body: JSON.stringify(payload) });

export const fetchReadingPassage = (topic, level) => {
  const params = new URLSearchParams();
  if (topic) params.set("topic", topic);
  if (level && level !== "Auto") params.set("level", level);
  const qs = params.toString();
  return request(`/reading/passage${qs ? `?${qs}` : ""}`);
};
export const submitReadingSession = (payload) =>
  request("/reading/submit", { method: "POST", body: JSON.stringify(payload) });

export const fetchDailyQuiz = () => request("/quiz/daily");
export const submitDailyQuiz = (payload) =>
  request("/quiz/submit", { method: "POST", body: JSON.stringify(payload) });

// Phase 4: Speaking Studio
export const fetchSpeakingChallenge = () => request("/speaking/challenge");
export const submitSpeakingSession = (payload) =>
  request("/speaking/submit", { method: "POST", body: JSON.stringify(payload) });
export const fetchSpeakingHistory = () => request("/speaking/history");

export async function transcribeAudioBlob(blob) {
  const token = getStoredToken();
  const formData = new FormData();
  const ext = blob.type?.includes("mp4") ? "m4a" : "webm";
  formData.append("file", blob, `recording.${ext}`);

  const response = await fetch(`${API_BASE_URL}/speech/transcribe`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!response.ok) {
    let detail = `Transcription failed (${response.status})`;
    try {
      const data = await response.json();
      if (data?.detail) detail = data.detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return response.json();
}

// Phase 5: AI Conversation
export const startConversation = (payload) =>
  request("/conversation/start", { method: "POST", body: JSON.stringify(payload) });
export const sendConversationMessage = (sessionId, message) =>
  request(`/conversation/${encodeURIComponent(sessionId)}/message`, {
    method: "POST",
    body: JSON.stringify({ message }),
  });
export const endConversation = (sessionId) =>
  request(`/conversation/${encodeURIComponent(sessionId)}/end`, { method: "POST" });
export const fetchConversationHistory = () => request("/conversation/history");

// Phase 6: Interview Studio & Evaluation
export const startInterviewSession = (payload) =>
  request("/interview/start", { method: "POST", body: JSON.stringify(payload) });
export const submitInterviewAnswer = (sessionId, payload) =>
  request(`/interview/${encodeURIComponent(sessionId)}/answer`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
export const finishInterviewSession = (sessionId) =>
  request(`/interview/${encodeURIComponent(sessionId)}/finish`, { method: "POST" });
export const fetchInterviewHistory = () => request("/interview/history");
export const fetchInterviewDetail = (sessionId) =>
  request(`/interview/${encodeURIComponent(sessionId)}`);

// Phase 7: Adaptive Learning Engine
export const fetchAdaptiveInsights = () => request("/adaptive/insights");
export const generateAdaptivePlan = () =>
  request("/adaptive/generate-plan", { method: "POST" });

// Phase 8: Videos, Vocal, Analytics
export const fetchVideos = () => request("/videos");
export const submitVideoPractice = (payload) =>
  request("/videos/submit", { method: "POST", body: JSON.stringify(payload) });

export const fetchVocalExercises = () => request("/vocal/exercises");
export const logVocalExercise = (payload) =>
  request("/vocal/log", { method: "POST", body: JSON.stringify(payload) });
export const fetchVocalHistory = () => request("/vocal/history");

export const fetchAnalyticsOverview = (period = "weekly") =>
  request(`/analytics/overview?period=${encodeURIComponent(period)}`);
export const searchMistakes = (q = "", category = "all") =>
  request(`/analytics/mistakes?q=${encodeURIComponent(q)}&category=${encodeURIComponent(category)}`);
export const toggleMistakeMastered = (mistakeId) =>
  request(`/analytics/mistakes/${mistakeId}/master`, { method: "PATCH" });
