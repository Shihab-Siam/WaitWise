import type { Server as HttpServer } from "node:http";
import { Server as IOServer, type Socket } from "socket.io";
import { verifyAccessToken } from "../utils/jwt.ts";

type AuthenticatedSocket = Socket & {
  user?: { sub: number; email: string; role: string };
};

let io: IOServer | null = null;

export function initSocket(server: HttpServer) {
  io = new IOServer(server, {
    cors: { origin: "*", credentials: false },
  });

  io.use((socket, next) => {
    const token =
      (socket.handshake.auth?.token as string) ||
      (socket.handshake.headers?.authorization?.replace("Bearer ", "") as string);

    if (!token) {
      return next(new Error("Missing auth token"));
    }

    try {
      const payload = verifyAccessToken(token);
      (socket as AuthenticatedSocket).user = payload;
      next();
    } catch {
      next(new Error("Invalid or expired token"));
    }
  });

  io.on("connection", (socket) => {
    const s = socket as AuthenticatedSocket;
    console.log(`🔌 socket connected: ${s.id} (user ${s.user?.sub})`);

    socket.on("queue:join", ({ doctorId, date }: { doctorId: number; date: string }) => {
      socket.join(roomName(doctorId, date));
    });

    socket.on("queue:leave", ({ doctorId, date }: { doctorId: number; date: string }) => {
      socket.leave(roomName(doctorId, date));
    });

    socket.on("post:join", ({ postId }: { postId: number }) => {
      socket.join(postRoom(postId));
    });

    socket.on("post:leave", ({ postId }: { postId: number }) => {
      socket.leave(postRoom(postId));
    });

    socket.on("announcement:subscribe", ({ clinicId }: { clinicId?: number }) => {
      console.log(`→ ${s.id} subscribed to announcements`);
    });

    socket.on("disconnect", () => {
      console.log(`✖ socket disconnected: ${s.id}`);
    });
  });

  return io;
}

export function roomName(doctorId: number, date: string) {
  return `queue:${doctorId}:${date}`;
}

export function postRoom(postId: number) {
  return `post:${postId}`;
}

export function broadcastQueueUpdate(doctorId: number, date: string, payload: unknown) {
  if (!io) return;
  io.to(roomName(doctorId, date)).emit("queue:update", payload);
}

export function broadcastPostUpdate(postId: number, payload: unknown) {
  if (!io) return;
  io.to(postRoom(postId)).emit("post:update", payload);
}

export function broadcastFeedNewPost(payload: unknown) {
  if (!io) return;
  io.emit("feed:new-post", payload);
}

export function broadcastAnnouncement(payload: unknown) {
  if (!io) return;
  io.emit("announcement:new", payload);
}

export function broadcastAnnouncementDeleted(id: number) {
  if (!io) return;
  io.emit("announcement:deleted", { id });
}

export function getIo() {
  return io;
}
