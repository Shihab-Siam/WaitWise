import { db } from "../prisma/db.ts";
import { computeLiveStatus } from "./live-status.service.ts";
import { dhakaDateKey } from "./appointment-token.service.ts";

function todayDateKey() {
  return dhakaDateKey(new Date());
}

export async function getStaffQueueV2(doctorId: number) {
  const doctor = await db.orm.public.Doctor.where({ id: doctorId }).first();
  if (!doctor) {
    throw Object.assign(new Error("Doctor not found"), { status: 404 });
  }

  const clinic = await db.orm.public.Clinic.where({ id: doctor.clinicId }).first();

  const all = await db.orm.public.Appointment.all();
  const today = todayDateKey();

  const todayAppts = all
    .filter((a) => {
      if (a.doctorId !== doctorId) return false;
      if (a.status === "CANCELLED") return false;
      const ms = (a.appointmentDate as any).epochMilliseconds;
      return dhakaDateKey(new Date(ms)) === today;
    })
    .sort((a, b) => {
      const shiftA = ((a as any).shift ?? "MORNING") === "MORNING" ? 0 : 1;
      const shiftB = ((b as any).shift ?? "MORNING") === "MORNING" ? 0 : 1;
      if (shiftA !== shiftB) return shiftA - shiftB;
      const aMs = (a.appointmentDate as any).epochMilliseconds;
      const bMs = (b.appointmentDate as any).epochMilliseconds;
      return aMs - bMs || a.tokenNumber - b.tokenNumber;
    });

  const users = await db.orm.public.User.all();
  const userMap = new Map(users.map((u) => [u.id, u]));

  const tokens = todayAppts.map((a) => {
    const shift = ((a as any).shift ?? "MORNING") as "MORNING" | "NIGHT";
    const startMinute =
      shift === "NIGHT"
        ? ((doctor as any).nightStartMinute ?? 1140)
        : (doctor.visitStartMinute ?? 540);

    const live = computeLiveStatus(
      a.id,
      a.doctorId,
      startMinute,
      todayAppts
    );

    const patient = userMap.get(a.patientId);
    const apptDate = new Date((a.appointmentDate as any).epochMilliseconds);

    return {
      appointmentId: a.id,
      tokenNumber: a.tokenNumber,
      shift,
      patientName: patient?.name ?? "Unknown",
      patientPhone: patient?.phone ?? null,
      appointmentTime: apptDate.toISOString(),
      status: a.status,
      liveStatus: a.status === "NO_SHOW" ? "NO_SHOW" : live.liveStatus,
      delaySeconds: live.delaySeconds,
      position: live.position,
    };
  });

  const completed = tokens.filter((t) => t.liveStatus === "COMPLETED").length;
  const serving = tokens.find((t) => t.liveStatus === "SERVING") ?? null;
  const waiting = tokens.filter((t) =>
    ["WAITING", "CHECKED_IN"].includes(t.liveStatus)
  ).length;
  const booked = tokens.filter((t) => t.liveStatus === "BOOKED").length;

  return {
    doctorId,
    doctorName: doctor.name,
    specialization: doctor.specialization,
    roomNumber: doctor.roomNumber,
    clinicName: clinic?.name ?? "",
    visitStartMinute: doctor.visitStartMinute,
    visitEndMinute: doctor.visitEndMinute,
    date: today,
    tokens,
    stats: {
      total: tokens.length,
      completed,
      serving: serving ? serving.tokenNumber : null,
      waiting,
      booked,
    },
  };
}
