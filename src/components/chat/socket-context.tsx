"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";

type SocketContextValue = {
    getSocket: () => Socket | null;
    joinSession: (sessionId: string) => void;
    connected: boolean;
};

const SocketContext = createContext<SocketContextValue>({
    getSocket: () => null,
    joinSession: () => {},
    connected: false,
});

export function useSocket() {
    return useContext(SocketContext);
}

export function SocketProvider({ children }: { children: React.ReactNode }) {
    const socketRef = useRef<Socket | null>(null);
    // Sessions this tab wants to follow. Re-joined on every (re)connect so a
    // dropped connection (proxy idle timeout, network change, server restart)
    // does not silently stop real-time updates.
    const joinedRef = useRef<Set<string>>(new Set());
    const [connected, setConnected] = useState(false);

    useEffect(() => {
        const socket = io({
            path: "/api/socket/io",
            addTrailingSlash: false,
            transports: ["websocket", "polling"],
        });

        socket.on("connect", () => {
            setConnected(true);
            joinedRef.current.forEach((id) => socket.emit("join-session", id));
        });

        socket.on("disconnect", (reason) => {
            setConnected(false);
            console.warn("[realtime] disconnected:", reason);
        });

        socket.on("connect_error", (err) => {
            console.warn("[realtime] connect_error:", err?.message);
        });

        socket.on("error", (payload: any) => {
            console.warn("[realtime] server error:", payload?.message ?? payload);
        });

        socketRef.current = socket;

        return () => {
            socket.disconnect();
            socketRef.current = null;
        };
    }, []);

    const getSocket = useCallback(() => socketRef.current, []);

    const joinSession = useCallback((sessionId: string) => {
        if (!sessionId) return;
        joinedRef.current.add(sessionId);
        const s = socketRef.current;
        if (s?.connected) {
            s.emit("join-session", sessionId);
        }
    }, []);

    return (
        <SocketContext.Provider value={{ getSocket, joinSession, connected }}>
            {children}
        </SocketContext.Provider>
    );
}
