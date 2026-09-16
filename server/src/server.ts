import express from "express";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

// Liveness check (no DB)
app.get("/", (_req, res) => {
  res.json({ message: "WaitWise API is running", version: "0.1.0" });
});

// DB connectivity check via Prisma Next
app.get("/health/db", async (_req, res) => {
  try {
    const { db } = await import("./prisma/db.ts");
    const users = await db.orm.public.User.take(1);
    res.json({
      status: "ok",
      db: "connected",
      userCount: users.length,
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

const PORT = Number(process.env.PORT) || 5000;

app.listen(PORT, () => {
  console.log(`✅ WaitWise server running on http://localhost:${PORT}`);
});
