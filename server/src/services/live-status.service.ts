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

  const doctorStartMs = todayAtMinutes(doctorVisitStartMinute);
  const serviceTimeMs = 60 * 1000;
  const myTurnMs = doctorStartMs + myIndex * serviceTimeMs;
  const delayMs = Math.max(0, myTurnMs - nowMs);
  const delaySec = Math.floor(delayMs / 1000);

  const doctorArrived = nowMs >= doctorStartMs;
  const currentServingIndex = doctorArrived
    ? Math.floor((nowMs - doctorStartMs) / serviceTimeMs)
    : -1;

  const someoneElseBeingServed =
    doctorArrived &&
    currentServingIndex >= 0 &&
    currentServingIndex < totalForDay &&
    currentServingIndex !== myIndex;

  let status: LiveStatusResult["liveStatus"];

  if (doctorArrived && myIndex < currentServingIndex) {
    status = "COMPLETED";
  } else if (doctorArrived && myIndex === currentServingIndex) {
    status = "SERVING";
  } else if (delaySec > 180) {
    status = "BOOKED";
  } else if (delaySec > 0) {
    status = someoneElseBeingServed ? "WAITING" : "CHECKED_IN";
  } else {
    status = "SERVING";
  }

  return {
    delaySeconds: delaySec,
    liveStatus: status,
    position: myIndex + 1,
    totalForDay,
    myTurnMs,
    doctorStartsAtMs: doctorStartMs,
  };
}
