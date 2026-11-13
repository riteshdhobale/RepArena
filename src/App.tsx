import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/hooks/use-auth';
import { Toaster } from '@/components/ui/sonner';
import LandingPage from '@/pages/LandingPage';
import AuthPage from '@/pages/AuthPage';
import DashboardPage from '@/pages/DashboardPage';
import ExerciseLabPage from '@/pages/ExerciseLabPage';
import GameLobbyPage from '@/pages/GameLobbyPage';
import BossBattlePage from '@/pages/BossBattlePage';
import ResultsPage from '@/pages/ResultsPage';
import LeaderboardPage from '@/pages/LeaderboardPage';
import AIEvaluationPage from '@/pages/AIEvaluationPage';
import AppLayout from '@/components/AppLayout';

function ProtectedRoutes() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-primary font-display text-2xl animate-glow-pulse">REPARENA</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  return (
    <AppLayout>
      <Routes>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/exercise-lab" element={<ExerciseLabPage />} />
        <Route path="/lobby" element={<GameLobbyPage />} />
        <Route path="/battle/:roomCode" element={<BossBattlePage />} />
        <Route path="/results/:workoutId" element={<ResultsPage />} />
        <Route path="/leaderboard" element={<LeaderboardPage />} />
        <Route path="/evaluation" element={<AIEvaluationPage />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AppLayout>
  );
}

function AppRoutes() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-primary font-display text-2xl animate-glow-pulse">REPARENA</div>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/auth" element={<AuthPage />} />
      <Route path="/*" element={<ProtectedRoutes />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
      <Toaster richColors position="top-center" />
    </AuthProvider>
  );
}
