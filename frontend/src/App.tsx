import { Routes, Route, Link } from "react-router-dom";
import { Shell } from "./components/Shell";
import { Landing } from "./pages/Landing";
import { Profile } from "./pages/Profile";
import { Studio } from "./pages/Studio";
import { Arena } from "./pages/Arena";
import { AdminPage } from "./pages/AdminPage";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { LeaderboardPage } from "./pages/LeaderboardPage";
import { ProtectedRoute } from "./components/ProtectedRoute";
import "./App.css";
export default function App() {
  return (
    <>
      <Shell />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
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
