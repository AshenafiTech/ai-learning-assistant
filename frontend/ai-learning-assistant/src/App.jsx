import React, { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import PublicOrAppLayout from "./components/layout/PublicLayout";
import RouteErrorBoundary from "./components/layout/RouteErrorBoundary";
import { PageSpinner } from "./components/ui";
import { exitTrackFor, usePrepTracks } from "./components/prep/usePrepTracks";

// Each page is its own chunk, so visitors only download what they open
const LandingPage = lazy(() => import("./pages/LandingPage"));
const LoginPage = lazy(() => import("./pages/Auth/LoginPage"));
const RegisterPage = lazy(() => import("./pages/Auth/RegisterPage"));
const PrivacyPage = lazy(() => import("./pages/PrivacyPage"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));
const DashboardPage = lazy(() => import("./pages/Dashboard/DashboardPage"));
const DocumentListPage = lazy(() => import("./pages/Documents/DocumentListPage"));
const DocumentDetailPage = lazy(() => import("./pages/Documents/DocumentDetailPage"));
const FlashcardsListPage = lazy(() => import("./pages/Flashcards/FlashcardsListPage"));
const FlashcardPage = lazy(() => import("./pages/Flashcards/FlashcardPage"));
const QuizzesPage = lazy(() => import("./pages/Quizzes/QuizzesPage"));
const QuizTakePage = lazy(() => import("./pages/Quizzes/QuizTakePage"));
const QuizResultPage = lazy(() => import("./pages/Quizzes/QuizResultPage"));
const ProfilePage = lazy(() => import("./pages/Profile/ProfilePage"));
const LibraryPage = lazy(() => import("./pages/Library/LibraryPage"));
const LibraryTopicPage = lazy(() => import("./pages/Library/LibraryTopicPage"));
const ReviewPage = lazy(() => import("./pages/Review/ReviewPage"));
const LearnPage = lazy(() => import("./pages/Learn/LearnPage"));
const StartPage = lazy(() => import("./pages/Prep/StartPage"));
const PrepTrackPage = lazy(() => import("./pages/Prep/PrepTrackPage"));
const ExitExamPage = lazy(() => import("./pages/Prep/ExitExamPage"));
const ReportsPage = lazy(() => import("./pages/Admin/ReportsPage"));

/** /prep: straight to what the student is preparing for, or ask them first. */
const PrepHome = () => {
  const { user } = useAuth();
  const exit = user?.studyGoal === "exit";
  // Exit exam students go straight to their department's practice once there is one
  const { data: tracks, isPending } = usePrepTracks({ enabled: exit });
  if (exit && isPending) return <PageSpinner />;
  const exitTrack = exit ? exitTrackFor(tracks, user?.examDepartment) : null;
  const to = exitTrack ? `/prep/${exitTrack.id}` : { driving: "/prep/driving", exit: "/prep/exit" }[user?.studyGoal] || "/start";
  return <Navigate to={to} replace />;
};

/**
 * Login/register: signed-in users continue to where they were going (default: `fallback`). This
 * also runs right after signing in, so it decides where a new account lands.
 */
const PublicOnly = ({ children, fallback = "/dashboard" }) => {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  return isAuthenticated ? <Navigate to={location.state?.from || fallback} replace /> : children;
};

const App = () => {
  const { isAuthenticated } = useAuth();
  const { pathname } = useLocation();

  return (
    <RouteErrorBoundary resetKey={pathname}>
      <Suspense fallback={<PageSpinner />}>
        <Routes>
          <Route path="/" element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <LandingPage />} />
          <Route path="/login" element={<PublicOnly><LoginPage /></PublicOnly>} />
          <Route path="/register" element={<PublicOnly fallback="/start"><RegisterPage /></PublicOnly>} />
          <Route path="/privacy" element={<PrivacyPage />} />

          {/* The library works for visitors and signed-in users */}
          <Route element={<PublicOrAppLayout />}>
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/library/:slug" element={<LibraryTopicPage />} />
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/review" element={<ReviewPage />} />
            <Route path="/documents" element={<DocumentListPage />} />
            <Route path="/documents/:id" element={<DocumentDetailPage />} />
            <Route path="/documents/:id/flashcards" element={<FlashcardPage />} />
            <Route path="/flashcards" element={<FlashcardsListPage />} />
            <Route path="/learn/:deckId" element={<LearnPage />} />
            <Route path="/quizzes" element={<QuizzesPage />} />
            <Route path="/quizzes/:quizId" element={<QuizTakePage />} />
            <Route path="/quizzes/:quizId/results" element={<QuizResultPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/start" element={<StartPage />} />
            <Route path="/prep" element={<PrepHome />} />
            <Route path="/prep/exit" element={<ExitExamPage />} />
            <Route path="/prep/:track" element={<PrepTrackPage />} />
            <Route path="/admin/reports" element={<ReportsPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </RouteErrorBoundary>
  );
};

export default App;
