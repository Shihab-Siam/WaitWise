import "temporal-polyfill/full/global";
import { io } from "socket.io-client";

const TOKEN = process.env.TOKEN!;
const DOCTOR_ID = Number(process.env.DOCTOR_ID || 1);
const DATE = process.env.DATE || "2026-09-24";

if (!TOKEN) {
  console.error("Missing TOKEN env var");
  process.exit(1);
}

const socket = io("http://localhost:5000", {
  auth: { token: TOKEN },
  transports: ["websocket"],
});

socket.on("connect", () => {
  console.log(`✅ connected (id=${socket.id})`);
  socket.emit("queue:join", { doctorId: DOCTOR_ID, date: DATE });
  console.log(`👂 listening on queue:${DOCTOR_ID}:${DATE}`);
});

socket.on("queue:update", (payload) => {
  console.log("\n📢 queue:update received:");
  console.log(JSON.stringify(payload, null, 2));
});

socket.on("connect_error", (err) => {
  console.error("❌ connection error:", err.message);
});

socket.on("disconnect", () => {
  console.log("✖ disconnected");
});
