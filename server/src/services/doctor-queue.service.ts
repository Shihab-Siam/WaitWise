import { db } from "../prisma/db.ts";
import { computeLiveStatus } from "./live-status.service.ts";

export async function getDoctorQueueForPatient(
  doctorId: number,
  currentUserId: number
) {
  const doctor = await db.orm.public.Doctor.where({ id: doctorId }).first();
  if (!doctor) {
    throw Object.assign(new Error("Doctor not found"), { status: 404 });
  }

  const clinic = await db.orm.public.Clinic.where({ id: doctor.clinicId }).first();

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayMs = today.getTime();

  const all = await db.orm.public.Appointment.all();
  const todayAppts = all.filter((a) => {
    const ms = (a.appointmentDate as any).epochMilliseconds;
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    return d.getTime() === todayMs;
  });

  const sameDoctor = todayAppts.filter(
    (a) => a.doctorId === doctorId && a.status !== "CANCELLED"
  );

  const tokens = sameDoctor
    .sort((a, b) => {
      const aMs = (a.appointmentDate as any).epochMilliseconds;
      const bMs = (b.appointmentDate as any).epochMilliseconds;
      return aMs - bMs;
    })
    .map((a) => {
      const shift = ((a as any).shift ?? "MORNING") as "MORNING" | "NIGHT";
      const startMinute =
        shift === "NIGHT"
          ? ((doctor as any).nightStartMinute ?? 1140)
          : (doctor.visitStartMinute ?? 540);

      const live = computeLiveStatus(
        a.id,
        doctorId,
        startMinute,
        todayAppts
      );
      const isMe = a.patientId === currentUserId;

      // Privacy rule: only the current user sees their own delay
      return {
	appointmentId: a.id,
        tokenNumber: a.tokenNumber,
        liveStatus: live.liveStatus,
        isMe,
        ...(isMe
          ? {
              delaySeconds: live.delaySeconds,
              position: live.position,
              totalForDay: live.totalForDay,
            }
          : {}),
      };
    });

  return {
    doctorId,
    doctorName: doctor.name,
    specialization: doctor.specialization,
    roomNumber: doctor.roomNumber,
    serviceCharge: doctor.serviceCharge,
    visitStartMinute: doctor.visitStartMinute,
    visitEndMinute: doctor.visitEndMinute,
    clinicName: clinic?.name ?? "",
    clinicAddress: clinic?.address ?? "",
    date: new Date().toISOString().slice(0, 10),
    tokens,
    totalTokens: tokens.length,
  };
}
