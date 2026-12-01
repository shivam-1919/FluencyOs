import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { fetchHealth } from "./api/client";
import { AuthProvider } from "./context/AuthContext";
import { AppShell } from "./components/layout/AppShell";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { AssessmentPage } from "./pages/AssessmentPage";
import { AuthPage } from "./pages/AuthPage";
import { ConversationPage } from "./pages/ConversationPage";
import { DashboardPage } from "./pages/DashboardPage";
import { EvaluationPage } from "./pages/EvaluationPage";
import { InterviewStudioPage } from "./pages/InterviewStudioPage";
import { ProfilePage } from "./pages/ProfilePage";
import { QuizPage } from "./pages/QuizPage";
import { ReadingPage } from "./pages/ReadingPage";
import { SpeakingPage } from "./pages/SpeakingPage";
import { VideosPage } from "./pages/VideosPage";
import { VocalPage } from "./pages/VocalPage";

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
        </AppShell>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
