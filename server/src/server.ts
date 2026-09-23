import 'temporal-polyfill/full/global';

import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import authRoutes from "./routes/auth.routes.ts";
import clinicRoutes from "./routes/clinic.routes.ts";
import appointmentRoutes from "./routes/appointment.routes.ts";
import { errorHandler } from "./middleware/error.middleware.ts";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

// Liveness check
app.get("/", (_req, res) => {
  res.json({ message: "WaitWise API is running", version: "0.1.0" });
});

// DB connectivity check
app.get("/health/db", async (_req, res) => {
  try {
    const { db } = await import("./prisma/db.ts");
    const users = await db.orm.public.User.take(1);
    res.json({ status: "ok", db: "connected", userCount: users.length });
  } catch (err) {
    console.error("DB health check failed:", err);
    res.status(500).json({
      status: "error",
      db: "disconnected",
      error: err instanceof Error ? err.message : String(err),
    });
  }
});

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/clinics", clinicRoutes);
app.use("/api/appointments", appointmentRoutes);

// Global error handler (must be last)
app.use(errorHandler);

const PORT = Number(process.env.PORT) || 5000;

app.listen(PORT, () => {
  console.log(`✅ WaitWise server running on http://localhost:${PORT}`);
});