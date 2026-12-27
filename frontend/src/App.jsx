import { BrowserRouter, Route, Routes } from "react-router-dom";
import Navbar from "./components/Navbar";
import { AuthProvider } from "./context/AuthContext";
import { useLiveMatch } from "./hooks/useLiveMatch";
import AdminDashboard from "./pages/AdminDashboard";
import AskAIPage from "./pages/AskAIPage";
import ChatPage from "./pages/ChatPage";
import LeaderboardPage from "./pages/LeaderboardPage";
import LiveDashboard from "./pages/LiveDashboard";
import LoginPage from "./pages/LoginPage";
import PredictionsPage from "./pages/PredictionsPage";
import SignupPage from "./pages/SignupPage";
import { DEMO_MATCH_ID } from "./services/api";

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
    <div className="app-shell">
      <Navbar connectionState={connectionState} />
      <main className="main-container">
        <Routes>
          <Route
            path="/"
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
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/predictions" element={<PredictionsPage match={match} />} />
          <Route
            path="/leaderboard"
            element={<LeaderboardPage liveLeaderboard={leaderboard} />}
          />
          <Route
            path="/chat"
            element={<ChatPage messages={chatMessages} setMessages={setChatMessages} />}
          />
          <Route path="/ask" element={<AskAIPage match={match} />} />
          <Route
            path="/admin"
            element={<AdminDashboard liveMatch={match} refreshMatch={refreshMatch} />}
          />
        </Routes>
      </main>
      <footer className="footer">
        Krikbuzz Live — Real-Time Cricket Match Centre with AI • Demo Match ID: <strong>demo</strong>
      </footer>
    </div>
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
