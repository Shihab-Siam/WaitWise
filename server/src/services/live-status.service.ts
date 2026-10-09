function todayAtMinutes(minutes: number): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime() + minutes * 60 * 1000;
}

export type LiveStatusResult = {
  delaySeconds: number;
  liveStatus: "BOOKED" | "CHECKED_IN" | "WAITING" | "SERVING" | "COMPLETED";
  position: number;
  totalForDay: number;
  myTurnMs: number;
  doctorStartsAtMs: number;
};

const PER_PATIENT_MIN = 15;

export function computeLiveStatus(
  appointmentId: number,
  doctorId: number,
  doctorVisitStartMinute: number,
  allTodayAppointments: any[],
  nowMs: number = Date.now()
): LiveStatusResult {
  const queue = allTodayAppointments
    .filter((a) => a.doctorId === doctorId && a.status !== "CANCELLED")
    .sort((a, b) => {
      const aMs = (a.appointmentDate as any).epochMilliseconds;
      const bMs = (b.appointmentDate as any).epochMilliseconds;
      return aMs - bMs;
    });

  const myIndex = queue.findIndex((a) => a.id === appointmentId);
  const totalForDay = queue.length;

  if (myIndex === -1) {
    return {
      delaySeconds: 0,
      liveStatus: "BOOKED",
      position: 0,
      totalForDay: 0,
      myTurnMs: 0,
      doctorStartsAtMs: 0,
    };
  }

  const me = queue[myIndex];
  const myTurnMs = (me.appointmentDate as any).epochMilliseconds;
  const doctorStartMs = todayAtMinutes(doctorVisitStartMinute);
  const doctorArrived = nowMs >= doctorStartMs;

  // ── Status driven by staff actions first ──
  let status: LiveStatusResult["liveStatus"];

  switch (me.status) {
    case "IN_PROGRESS":
      status = "SERVING";
      break;
    case "COMPLETED":
    case "NO_SHOW":
      status = "COMPLETED";
      break;
    case "CHECKED_IN":
      status = "CHECKED_IN";
      break;
    case "WAITING":
      status = "WAITING";
      break;
    case "BOOKED":
    default: {
      // No staff action yet — infer from time
      if (!doctorArrived) {
        status = "BOOKED";
      } else if (myTurnMs > nowMs + 60 * 60 * 1000) {
        // More than 1 hour away
        status = "BOOKED";
      } else if (myTurnMs > nowMs) {
        // Within the next hour, doctor has arrived
        status = "WAITING";
      } else {
        // Past the scheduled time — overdue
        const earlierPending = queue
          .slice(0, myIndex)
          .filter((a) => a.status !== "COMPLETED" && a.status !== "NO_SHOW");
        status = earlierPending.length === 0 ? "SERVING" : "WAITING";
      }
    }
  }

  // ── Delay: pending patients ahead × 15 min ──
  const earlierPending = queue
    .slice(0, myIndex)
    .filter(
      (a) => a.status !== "COMPLETED" && a.status !== "NO_SHOW" && a.status !== "CANCELLED"
    );
  const delaySec =
    status === "SERVING" || status === "COMPLETED"
      ? 0
      : earlierPending.length * PER_PATIENT_MIN * 60;

  return {
    delaySeconds: delaySec,
    liveStatus: status,
    position: myIndex + 1,
    totalForDay,
    myTurnMs,
    doctorStartsAtMs: doctorStartMs,
  };
}
