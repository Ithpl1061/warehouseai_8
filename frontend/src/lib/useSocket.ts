"use client";
import { useEffect, useRef } from "react";
import { io, Socket } from "socket.io-client";

let sharedSocket: Socket | null = null;

function getSocket() {
  if (!sharedSocket) {
    const backendUrl = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001/api").replace(/\/api$/, "");
    sharedSocket = io(backendUrl, { transports: ["websocket", "polling"] });
  }
  return sharedSocket;
}

// Subscribes to a real backend socket.io event for the lifetime of the component.
// Event names emitted by backend/src/services/*.js: 'camera:status', 'alert:new',
// 'inventory:scan', 'ocr:new'.
export default function useSocket<T = any>(event: string, handler: (payload: T) => void) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const socket = getSocket();
    const wrapped = (payload: T) => handlerRef.current(payload);
    socket.on(event, wrapped);
    return () => {
      socket.off(event, wrapped);
    };
  }, [event]);
}
