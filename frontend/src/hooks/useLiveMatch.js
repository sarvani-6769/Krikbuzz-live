import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { DEMO_MATCH_ID, SOCKET_URL, matchApi } from "../services/api";

/**
 * Connects to the backend via Socket.IO with automatic reconnection replay
 * using the last seen ball sequence number (zero duplicates, zero lost balls).
 */
export function useLiveMatch(matchId = DEMO_MATCH_ID) {
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [connectionState, setConnectionState] = useState("connecting");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const lastSeqRef = useRef(0);
  const seenSeqsRef = useRef(new Set());

  const mergeBall = (ball) => {
    if (!ball || typeof ball.seq !== "number") return;
    if (seenSeqsRef.current.has(ball.seq)) return;
    seenSeqsRef.current.add(ball.seq);
    if (ball.seq > lastSeqRef.current) {
      lastSeqRef.current = ball.seq;
    }
    setBalls((prev) => {
      const next = [...prev, ball];
      next.sort((a, b) => b.seq - a.seq);
      return next.slice(0, 60);
    });
    if (ball.scoreboard) {
      setMatch(ball.scoreboard);
    }
  };

  useEffect(() => {
    let active = true;
    seenSeqsRef.current = new Set();
    lastSeqRef.current = 0;

    async function loadInitial() {
      setLoading(true);
      setError(null);
      try {
        const res = await matchApi.get(matchId);
        if (!active) return;
        const data = res.data;
        setMatch(data);
        const initialBalls = data.recent_balls || [];
        initialBalls.forEach((b) => {
          seenSeqsRef.current.add(b.seq);
          if (b.seq > lastSeqRef.current) lastSeqRef.current = b.seq;
        });
        if (data.last_seq && data.last_seq > lastSeqRef.current) {
          lastSeqRef.current = data.last_seq;
        }
        setBalls(initialBalls);
      } catch (err) {
        if (!active) return;
        setError(err?.response?.data?.error || "Unable to connect to Krikbuzz Live server.");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadInitial();

    // Start with HTTP long-polling and upgrade to WebSocket (official Socket.IO recommendation).
    // Putting "websocket" first causes stuck "Connecting" behind Render/proxy servers that
    // reject direct WebSocket handshakes without an Engine.IO polling session.
    const socket = io(SOCKET_URL, {
      transports: ["polling", "websocket"],
      upgrade: true,
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: Infinity,
      timeout: 20000,
      withCredentials: false,
    });

    // Safety-net replay poller: only kicks in while Socket.IO is not connected,
    // so live matches still update smoothly behind strict proxies or during cold starts.
    let socketConnected = false;
    const fallbackTimer = setInterval(async () => {
      if (!active || socketConnected) return;
      try {
        const res = await matchApi.get(matchId);
        if (!active) return;
        if (res.data && res.data.id) {
          setMatch(res.data);
          setError(null);
          const recent = res.data.recent_balls || [];
          recent.forEach(mergeBall);
          setConnectionState("live");
        }
      } catch {
        if (!active || socketConnected) return;
        setConnectionState("connecting");
      }
    }, 3000);

    socket.on("connect", () => {
      socketConnected = true;
      setConnectionState("live");
      setError(null);
      socket.emit("join_match", { matchId, since: lastSeqRef.current });
    });

    socket.on("disconnect", () => {
      socketConnected = false;
      setConnectionState("offline");
    });

    socket.on("connect_error", () => {
      socketConnected = false;
      setConnectionState((prev) => (prev === "live" ? prev : "connecting"));
    });

    socket.on("replay_balls", (payload) => {
      const list = payload?.balls || [];
      list.forEach(mergeBall);
      // Refresh full snapshot after replay so scoreboard stays exact
      matchApi
        .get(matchId)
        .then((res) => active && setMatch(res.data))
        .catch(() => {});
    });

    socket.on("ball", (ball) => {
      mergeBall(ball);
    });

    socket.on("commentary_update", (update) => {
      if (!update?.seq) return;
      setBalls((prev) =>
        prev.map((b) => (b.seq === update.seq ? { ...b, commentary: update.commentary } : b))
      );
    });

    socket.on("match_status", (payload) => {
      if (payload?.scoreboard) {
        setMatch(payload.scoreboard);
      }
    });

    socket.on("chat", (msg) => {
      setChatMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
    });

    socket.on("chat_deleted", (payload) => {
      if (!payload?.id) return;
      setChatMessages((prev) => prev.filter((m) => m.id !== payload.id));
    });

    socket.on("leaderboard", (payload) => {
      if (Array.isArray(payload?.leaderboard)) {
        setLeaderboard(payload.leaderboard);
      }
    });

    return () => {
      active = false;
      clearInterval(fallbackTimer);
      socket.disconnect();
    };
  }, [matchId]);

  const refreshMatch = async () => {
    try {
      const res = await matchApi.get(matchId);
      setMatch(res.data);
    } catch {
      // ignore transient error
    }
  };

  return {
    match,
    balls,
    chatMessages,
    setChatMessages,
    leaderboard,
    setLeaderboard,
    connectionState,
    loading,
    error,
    refreshMatch,
  };
}
