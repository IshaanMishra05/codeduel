import "./App.css";
import { Routes, Route, Link } from "react-router-dom";
import { Shell } from "./components/Shell";
import { Landing } from "./pages/Landing";
import { Profile } from "./pages/Profile";
import { Studio } from "./pages/Studio";
import { Arena } from "./pages/Arena";
import { AdminPage } from "./pages/AdminPage";
import { Access } from "./pages/Access";
import { LeaderboardPage } from "./pages/LeaderboardPage";
import { ProtectedRoute } from "./components/ProtectedRoute";
export default function App() {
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
