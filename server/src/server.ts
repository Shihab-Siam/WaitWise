import 'temporal-polyfill/full/global';

import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import authRoutes from "./routes/auth.routes.ts";
import clinicRoutes from "./routes/clinic.routes.ts";
import appointmentRoutes from "./routes/appointment.routes.ts";
import queueRoutes from "./routes/queue.routes.ts";
import communityRoutes from "./routes/community.routes.ts";
import predictionRoutes from "./routes/prediction.routes.ts";
import searchRoutes from "./routes/search.routes.ts";
import staffRoutes from "./routes/staff.routes.ts";
import announcementRoutes from "./routes/announcement.routes.ts";
import aiRoutes from "./routes/ai.routes.ts";
import { errorHandler } from "./middleware/error.middleware.ts";
import { initSocket } from "./socket/index.ts";
import uploadRoutes from "./routes/upload.routes.ts";
import clipsRoutes from "./routes/clips.routes.ts";
import recordsRoutes from "./routes/records.routes.ts";
import profileRoutes from "./routes/profile.routes.ts";
import { graphqlMiddleware } from "./routes/graphql.routes.ts";
import { sqlPool } from "./prisma/sql.ts";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json({ limit: "20mb" }));
app.use(express.urlencoded({ limit: "20mb", extended: true }));
app.use("/graphql", graphqlMiddleware);

app.get("/", (_req, res) => {
  res.json({ message: "WaitWise API is running", version: "0.1.0" });
});

app.get("/health/db", async (_req, res) => {
  try {
    const result = await sqlPool.query<{ userCount: number }>(
      'SELECT COUNT(*)::int AS "userCount" FROM public."user"',
    );

    res.json({
      status: "ok",
      db: "connected",
      userCount: result.rows[0]?.userCount ?? 0,
    });
  } catch (err) {
    console.error("DB health check failed:", err);
    res.status(500).json({
      status: "error",
      db: "disconnected",
      error: err instanceof Error ? err.message : String(err),
    });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/clinics", clinicRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/queue", queueRoutes);
app.use("/api/community", communityRoutes);
app.use("/api/predictions", predictionRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/staff", staffRoutes);
app.use("/api/announcements", announcementRoutes);
app.use(errorHandler);
app.use("/api/ai", aiRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/clips", clipsRoutes);
app.use("/api/records", recordsRoutes);
app.use("/api/profile", profileRoutes);

const PORT = Number(process.env.PORT) || 5000;

const httpServer = app.listen(PORT, "0.0.0.0", () => {
  console.log(`✅ WaitWise server running on http://localhost:${PORT}`);
});

initSocket(httpServer as any);
