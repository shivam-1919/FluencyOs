import { Suspense, lazy, useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { fetchHealth } from "./api/client";
import { AuthProvider } from "./context/AuthContext";
import { AppShell } from "./components/layout/AppShell";

const lazyPage = (importer, exportName) =>
  lazy(() => importer().then((mod) => ({ default: mod[exportName] })));

const DashboardPage = lazyPage(() => import("./pages/DashboardPage"), "DashboardPage");
const AuthPage = lazyPage(() => import("./pages/AuthPage"), "AuthPage");
const ProfilePage = lazyPage(() => import("./pages/ProfilePage"), "ProfilePage");
const AssessmentPage = lazyPage(() => import("./pages/AssessmentPage"), "AssessmentPage");
const ReadingPage = lazyPage(() => import("./pages/ReadingPage"), "ReadingPage");
const SpeakingPage = lazyPage(() => import("./pages/SpeakingPage"), "SpeakingPage");
const ConversationPage = lazyPage(() => import("./pages/ConversationPage"), "ConversationPage");
const InterviewStudioPage = lazyPage(() => import("./pages/InterviewStudioPage"), "InterviewStudioPage");
const EvaluationPage = lazyPage(() => import("./pages/EvaluationPage"), "EvaluationPage");
const VideosPage = lazyPage(() => import("./pages/VideosPage"), "VideosPage");
const QuizPage = lazyPage(() => import("./pages/QuizPage"), "QuizPage");
const AnalyticsPage = lazyPage(() => import("./pages/AnalyticsPage"), "AnalyticsPage");
const VocalPage = lazyPage(() => import("./pages/VocalPage"), "VocalPage");

function RouteFallback() {
  return (
    <div className="space-y-4">
      <div className="h-24 animate-pulse rounded-2xl bg-[#151E30]" />
      <div className="h-64 animate-pulse rounded-2xl bg-[#151E30]" />
    </div>
  );
}

export function App() {
  const [health, setHealth] = useState(null);

  useEffect(() => {
    let mounted = true;
    fetchHealth()
      .then((res) => {
        if (mounted) setHealth(res);
      })
      .catch(() => {
        if (mounted) setHealth(null);
      });
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <AuthProvider>
      <BrowserRouter>
        <AppShell health={health}>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/assessment" element={<AssessmentPage />} />
              <Route path="/reading" element={<ReadingPage />} />
              <Route path="/speaking" element={<SpeakingPage />} />
              <Route path="/conversation" element={<ConversationPage />} />
              <Route path="/interview" element={<InterviewStudioPage />} />
              <Route path="/evaluation" element={<EvaluationPage />} />
              <Route path="/videos" element={<VideosPage />} />
              <Route path="/quiz" element={<QuizPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="/vocal" element={<VocalPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </AppShell>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
