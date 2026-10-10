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

const PER_PATIENT_MIN = 12;

export function computeLiveStatus(
  appointmentId: number,
  doctorId: number,
  doctorVisitStartMinute: number,
  allTodayAppointments: any[],
  nowMs: number = Date.now()
): LiveStatusResult {
  const me = allTodayAppointments.find((a) => a.id === appointmentId);

  if (!me) {
    return {
      delaySeconds: 0,
      liveStatus: "BOOKED",
      position: 0,
      totalForDay: 0,
      myTurnMs: 0,
      doctorStartsAtMs: 0,
    };
  }

  const myShift = (me as any).shift ?? "MORNING";

  const queue = allTodayAppointments
    .filter((a) => a.doctorId === doctorId && a.status !== "CANCELLED")
    .filter((a) => ((a as any).shift ?? "MORNING") === myShift)
    .sort((a, b) => {
      const aMs = (a.appointmentDate as any).epochMilliseconds;
      const bMs = (b.appointmentDate as any).epochMilliseconds;
      return aMs - bMs;
    });

  const myIndex = queue.findIndex((a) => a.id === appointmentId);
  const totalForDay = queue.length;
  const myTurnMs = (me.appointmentDate as any).epochMilliseconds;
  const doctorStartMs = todayAtMinutes(doctorVisitStartMinute);
  const doctorArrived = nowMs >= doctorStartMs;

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
      if (!doctorArrived) {
        status = "BOOKED";
      } else if (myTurnMs > nowMs + 60 * 60 * 1000) {
        status = "BOOKED";
      } else {
        status = "WAITING";
      }
    }
  }

  const earlierPending = queue
    .slice(0, myIndex)
    .filter(
      (a) =>
        a.status !== "COMPLETED" &&
        a.status !== "NO_SHOW" &&
        a.status !== "CANCELLED"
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
