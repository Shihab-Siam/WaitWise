function todayAtMinutes(minutes: number, nowMs: number): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date(nowMs));
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const dhakaMidnightUtc = Date.UTC(get("year"), get("month") - 1, get("day")) - 6 * 60 * 60 * 1000;
  return dhakaMidnightUtc + minutes * 60 * 1000;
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
  const targetId = Number(appointmentId);

  const me = allTodayAppointments.find(
    (a) => Number(a.id) === targetId
  );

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
    .filter((a) => Number(a.doctorId) === Number(doctorId) && a.status !== "CANCELLED")
    .filter((a) => ((a as any).shift ?? "MORNING") === myShift)
    .sort((a, b) => {
      const aMs = (a.appointmentDate as any).epochMilliseconds;
      const bMs = (b.appointmentDate as any).epochMilliseconds;
      return aMs - bMs;
    });

  const myIndex = queue.findIndex((a) => Number(a.id) === targetId);
  const totalForDay = queue.length;
  const myTurnMs = (me.appointmentDate as any).epochMilliseconds;
  const doctorStartMs = todayAtMinutes(doctorVisitStartMinute, nowMs);
  // Doctor is "arrived" if the clock has reached the window OR staff has
  // started working the queue (any token IN_PROGRESS or COMPLETED today).
  const anyStaffAction = allTodayAppointments.some(
    (a) =>
      Number(a.doctorId) === Number(doctorId) &&
      ((a as any).shift ?? "MORNING") === myShift &&
      (a.status === "IN_PROGRESS" || a.status === "COMPLETED")
  );
  const doctorArrived = anyStaffAction || nowMs >= doctorStartMs;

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
      // If staff has started serving ANYONE, everyone else is WAITING.
      // If staff hasn't touched the queue yet, they are just BOOKED.
      if (anyStaffAction) {
        status = "WAITING";
      } else {
        status = "BOOKED";
      }
    }
  }

  // Calculate delay based on how many people are ahead of them in the queue
  const earlierPending = queue
    .slice(0, myIndex)
    .filter(
      (a) =>
        a.status !== "COMPLETED" &&
        a.status !== "NO_SHOW" &&
        a.status !== "CANCELLED"
    );
  // 15-minute baseline per person ahead
  const delaySec = status === "SERVING" || status === "COMPLETED" ? 0 : earlierPending.length * PER_PATIENT_MIN * 60;

  return {
    delaySeconds: delaySec,
    liveStatus: status,
    position: myIndex + 1,
    totalForDay,
    myTurnMs,
    doctorStartsAtMs: doctorStartMs,
  };
}
