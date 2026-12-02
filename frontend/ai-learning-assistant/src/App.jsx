import React, { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import { PageSpinner } from "./components/ui";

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

/** Login/register: signed-in users go straight to the dashboard. */
const PublicOnly = ({ children }) => {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <Navigate to="/dashboard" replace /> : children;
};

const App = () => {
  const { isAuthenticated } = useAuth();

  return (
    <Suspense fallback={<PageSpinner />}>
      <Routes>
        <Route path="/" element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <LandingPage />} />
        <Route path="/login" element={<PublicOnly><LoginPage /></PublicOnly>} />
        <Route path="/register" element={<PublicOnly><RegisterPage /></PublicOnly>} />
        <Route path="/privacy" element={<PrivacyPage />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/documents" element={<DocumentListPage />} />
          <Route path="/documents/:id" element={<DocumentDetailPage />} />
          <Route path="/documents/:id/flashcards" element={<FlashcardPage />} />
          <Route path="/flashcards" element={<FlashcardsListPage />} />
          <Route path="/quizzes" element={<QuizzesPage />} />
          <Route path="/quizzes/:quizId" element={<QuizTakePage />} />
          <Route path="/quizzes/:quizId/results" element={<QuizResultPage />} />
          <Route path="/profile" element={<ProfilePage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
};

export default App;
