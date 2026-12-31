import "./App.css";
import { useEffect } from "react";
import { Routes, Route, Link, useLocation } from "react-router-dom";
import { Shell } from "./components/Shell";
import { Landing } from "./pages/Landing";
import { Profile } from "./pages/Profile";
import { Studio } from "./pages/Studio";
import { Arena } from "./pages/Arena";
import { AdminPage } from "./pages/AdminPage";
import { Access } from "./pages/Access";
import { LeaderboardPage } from "./pages/LeaderboardPage";
import { LoginRedirect, ProtectedRoute } from "./components/ProtectedRoute";
import { useAuthStore } from "./store";
import { isWorkspace } from "./services/workspace";

export default function App() {
  const { pathname } = useLocation();
  const expired = useAuthStore((s) => s.status === "expired");
  const resume = expired && isWorkspace(pathname);
  useEffect(() => {
    // Consume the expiry once, on the login screen or an unaffected public page.
    if (expired && !resume && useAuthStore.getState().status === "expired")
      useAuthStore.setState({ status: "ready" });
  }, [expired, resume]);
  if (resume) return <LoginRedirect expired />;
  return (
    <>
      <Shell />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Access key="login" />} />
        <Route path="/register" element={<Access key="register" register />} />
        <Route path="/practice/:id?" element={<Studio />} />
        <Route
          path="/duel"
          element={
            <ProtectedRoute>
              <Arena />
            </ProtectedRoute>
          }
        />
        <Route path="/players/:id" element={<Profile />} />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <Arena profile />
            </ProtectedRoute>
          }
        />
        <Route path="/leaderboard" element={<LeaderboardPage />} />
        <Route
          path="/admin"
          element={
            <ProtectedRoute>
              <AdminPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="*"
          element={
            <main className="page">
              <small>404</small>
              <h1>Route missing.</h1>
              <Link to="/">Return to CodeDuel ↗</Link>
            </main>
          }
        />
      </Routes>
    </>
  );
}
