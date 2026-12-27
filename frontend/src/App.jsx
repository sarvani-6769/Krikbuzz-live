import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router-dom";
import {
  Activity,
  Bot,
  LayoutDashboard,
  MessageSquare,
  Radio,
  Shield,
  ShieldCheck,
  Target,
  Trophy,
  User,
  Users,
} from "lucide-react";
import Navbar from "./components/Navbar";
import PortalLayout from "./components/PortalLayout";
import ProtectedRoute from "./components/ProtectedRoute";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { useLiveMatch } from "./hooks/useLiveMatch";
import AdminDashboard from "./pages/AdminDashboard";
import AIMonitoringPage from "./pages/admin/AIMonitoringPage";
import ChatModerationPage from "./pages/admin/ChatModerationPage";
import MatchManagementPage from "./pages/admin/MatchManagementPage";
import PredictionManagementPage from "./pages/admin/PredictionManagementPage";
import SimulatorMonitorPage from "./pages/admin/SimulatorMonitorPage";
import UserManagementPage from "./pages/admin/UserManagementPage";
import AskAIPage from "./pages/AskAIPage";
import ChatPage from "./pages/ChatPage";
import AvailableMatchesPage from "./pages/fan/AvailableMatchesPage";
import CommentaryPage from "./pages/fan/CommentaryPage";
import FanDashboard from "./pages/fan/FanDashboard";
import LeaderboardPage from "./pages/LeaderboardPage";
import LiveDashboard from "./pages/LiveDashboard";
import LoginPage from "./pages/LoginPage";
import PredictionsPage from "./pages/PredictionsPage";
import ProfilePage from "./pages/ProfilePage";
import SignupPage from "./pages/SignupPage";
import { DEMO_MATCH_ID } from "./services/api";

const FAN_NAV = [
  { to: "/fan/dashboard", label: "Fan Dashboard", icon: LayoutDashboard },
  { to: "/fan/matches", label: "Available Matches", icon: Radio },
  { to: "/fan/scoreboard", label: "Live Scoreboard", icon: Activity },
  { to: "/fan/commentary", label: "Ball-by-Ball Commentary", icon: Trophy },
  { to: "/fan/predictions", label: "Next Over Predictions", icon: Target },
  { to: "/fan/leaderboard", label: "Leaderboard", icon: Trophy },
  { to: "/fan/chat", label: "Fan Chat", icon: MessageSquare },
  { to: "/fan/ai", label: "AI Cricket Assistant", icon: Bot },
  { to: "/fan/profile", label: "Fan Profile", icon: User },
];

const ADMIN_NAV = [
  { to: "/admin/dashboard", label: "Admin Dashboard", icon: LayoutDashboard },
  { to: "/admin/matches", label: "Match Management", icon: Trophy },
  { to: "/admin/simulator", label: "Simulator Monitor", icon: Activity },
  { to: "/admin/users", label: "User Management", icon: Users },
  { to: "/admin/moderation", label: "Chat Moderation", icon: ShieldCheck },
  { to: "/admin/predictions", label: "Prediction Management", icon: Target },
  { to: "/admin/ai", label: "AI Monitoring", icon: Bot },
  { to: "/admin/profile", label: "Admin Profile", icon: Shield },
];

function PublicLayout({ connectionState }) {
  return (
    <div className="app-shell">
      <Navbar connectionState={connectionState} />
      <main className="main-container">
        <Outlet />
      </main>
      <footer className="footer">
        Krikbuzz Live — Real-Time Cricket Match Centre with AI • Demo Match ID: <strong>demo</strong>
      </footer>
    </div>
  );
}

function HomeRoute({ match, balls, loading, error, refreshMatch }) {
  const { user, loading: authLoading } = useAuth();
  if (authLoading) {
    return (
      <div className="loading-state card">
        <div className="spinner" />
        <p>Loading Krikbuzz Live...</p>
      </div>
    );
  }
  if (user?.role === "admin") {
    return <Navigate to="/admin/dashboard" replace />;
  }
  if (user?.role === "fan") {
    return <Navigate to="/fan/dashboard" replace />;
  }
  return (
    <LiveDashboard
      match={match}
      balls={balls}
      loading={loading}
      error={error}
      refreshMatch={refreshMatch}
    />
  );
}

function AppContent() {
  const {
    match,
    balls,
    chatMessages,
    setChatMessages,
    leaderboard,
    connectionState,
    loading,
    error,
    refreshMatch,
  } = useLiveMatch(DEMO_MATCH_ID);

  return (
    <Routes>
      {/* Public & Shared Auth Shell */}
      <Route element={<PublicLayout connectionState={connectionState} />}>
        <Route
          path="/"
          element={
            <HomeRoute
              match={match}
              balls={balls}
              loading={loading}
              error={error}
              refreshMatch={refreshMatch}
            />
          }
        />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/ask" element={<AskAIPage match={match} />} />
        <Route path="/leaderboard" element={<LeaderboardPage liveLeaderboard={leaderboard} />} />
        <Route path="/predictions" element={<Navigate to="/fan/predictions" replace />} />
        <Route path="/chat" element={<Navigate to="/fan/chat" replace />} />
      </Route>

      {/* FAN PORTAL (/fan/*) — Separate Sidebar, Protected for role='fan' */}
      <Route
        path="/fan"
        element={
          <ProtectedRoute allowedRoles={["fan"]}>
            <PortalLayout
              portalVariant="fan"
              portalTitle="Fan Match Centre"
              portalBadge="Fan Portal"
              navItems={FAN_NAV}
              connectionState={connectionState}
            />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/fan/dashboard" replace />} />
        <Route
          path="dashboard"
          element={<FanDashboard match={match} balls={balls} loading={loading} />}
        />
        <Route path="matches" element={<AvailableMatchesPage />} />
        <Route
          path="scoreboard"
          element={
            <LiveDashboard
              match={match}
              balls={balls}
              loading={loading}
              error={error}
              refreshMatch={refreshMatch}
            />
          }
        />
        <Route
          path="commentary"
          element={<CommentaryPage match={match} balls={balls} loading={loading} />}
        />
        <Route path="predictions" element={<PredictionsPage match={match} />} />
        <Route
          path="leaderboard"
          element={<LeaderboardPage liveLeaderboard={leaderboard} />}
        />
        <Route
          path="chat"
          element={<ChatPage messages={chatMessages} setMessages={setChatMessages} />}
        />
        <Route path="ai" element={<AskAIPage match={match} />} />
        <Route path="profile" element={<ProfilePage portal="fan" />} />
      </Route>

      {/* ADMIN PORTAL (/admin/*) — Separate Sidebar, Protected for role='admin' */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute allowedRoles={["admin"]}>
            <PortalLayout
              portalVariant="admin"
              portalTitle="Admin Command Centre"
              portalBadge="Admin Portal"
              navItems={ADMIN_NAV}
              connectionState={connectionState}
            />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/admin/dashboard" replace />} />
        <Route
          path="dashboard"
          element={<AdminDashboard liveMatch={match} refreshMatch={refreshMatch} />}
        />
        <Route path="matches" element={<MatchManagementPage />} />
        <Route
          path="simulator"
          element={
            <SimulatorMonitorPage
              match={match}
              balls={balls}
              refreshMatch={refreshMatch}
            />
          }
        />
        <Route path="users" element={<UserManagementPage />} />
        <Route path="moderation" element={<ChatModerationPage />} />
        <Route path="predictions" element={<PredictionManagementPage />} />
        <Route path="ai" element={<AIMonitoringPage />} />
        <Route path="profile" element={<ProfilePage portal="admin" />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </BrowserRouter>
  );
}
