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

    if (!token) return next(new Error("Missing auth token"));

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
    const userId = s.user?.sub;
    console.log(`🔌 socket connected: ${s.id} (user ${userId})`);

    // ── Auto-join the user's personal room for notifications ──
	if (userId) {
	  socket.join(`user:${userId}`);
	  console.log("✅ joined room user:" + userId);
	}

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

    // ── Announcement room: actually join a room scoped to the clinic ──
    socket.on("announcement:subscribe", ({ clinicId }: { clinicId?: number }) => {
      if (typeof clinicId === "number") {
        socket.join(`clinic:${clinicId}:announcements`);
        console.log(`→ ${s.id} subscribed to clinic ${clinicId} announcements`);
      } else {
        console.log(`→ ${s.id} subscribed to announcements (no clinicId)`);
      }
    });

    socket.on("disconnect", () => {
      console.log(`✖ socket disconnected: ${s.id}`);
    });
  });

  return io;
}

// ── Room name helpers ──

export function roomName(doctorId: number, date: string) {
  return `queue:${doctorId}:${date}`;
}
export function postRoom(postId: number) {
  return `post:${postId}`;
}
export function userRoom(userId: number) {
  return `user:${userId}`;
}
export function clinicAnnouncementRoom(clinicId: number) {
  return `clinic:${clinicId}:announcements`;
}

// ── Broadcast helpers ──

export function broadcastQueueUpdate(doctorId: number, date: string, payload: unknown) {
  io?.to(roomName(doctorId, date)).emit("queue:update", payload);
}

export function broadcastPostUpdate(postId: number, payload: unknown) {
  io?.to(postRoom(postId)).emit("post:update", payload);
}

export function broadcastFeedNewPost(payload: unknown) {
  io?.emit("feed:new-post", payload);
}

export function broadcastAnnouncement(payload: { clinicId?: number } & Record<string, unknown>) {
  if (!io) return;
  if (typeof payload.clinicId === "number") {
    // Scoped emit
    io.to(clinicAnnouncementRoom(payload.clinicId)).emit("announcement:new", payload);
  }
  // Also global emit for backward compatibility with the current banner
  io.emit("announcement:new", payload);
}

export function broadcastAnnouncementDeleted(id: number, clinicId?: number) {
  if (!io) return;
  if (typeof clinicId === "number") {
    io.to(clinicAnnouncementRoom(clinicId)).emit("announcement:deleted", { id });
  }
  io.emit("announcement:deleted", { id });
}

export function emitToUser(userId: number, event: string, payload: unknown) {
  io?.to(userRoom(userId)).emit(event, payload);
}

export function getIo() {
  return io;
}
