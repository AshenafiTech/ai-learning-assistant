import React, { Suspense } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import AppLayout from "../layout/AppLayout";
import { PageSpinner } from "../ui";

/** Pages for signed-in users, rendered inside the app shell. */
const ProtectedRoute = () => {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return (
    <AppLayout>
      {/* Keep the shell visible while a page's code loads */}
      <Suspense fallback={<PageSpinner />}>
        <Outlet />
      </Suspense>
    </AppLayout>
  );
};

export default ProtectedRoute;
