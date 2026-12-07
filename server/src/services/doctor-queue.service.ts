import { db } from "../prisma/db.ts";
import { dhakaDateKey } from "./appointment-token.service.ts";
import { getQueue } from "./queue-engine.service.ts";

export async function getDoctorQueueForPatient(doctorId: number, currentUserId: number) {
  const doctor = await db.orm.public.Doctor.where({ id: doctorId }).first();
  if (!doctor) throw Object.assign(new Error("Doctor not found"), { status: 404 });
  const clinic = await db.orm.public.Clinic.where({ id: doctor.clinicId }).first();
  const date = dhakaDateKey(new Date());
  const [morning, night] = await Promise.all([
    getQueue(doctorId, date, "MORNING"),
    getQueue(doctorId, date, "NIGHT"),
  ]);
  const tokens = [...morning.tokens, ...night.tokens]
    .sort((a, b) => (a.shift === b.shift ? a.tokenNumber - b.tokenNumber : a.shift === "MORNING" ? -1 : 1));
  const appointments = await db.orm.public.Appointment.where({ doctorId }).all();
  const mine = new Set(appointments.filter((appointment) => appointment.patientId === currentUserId).map((appointment) => appointment.id));
  const secureTokens = tokens.map((token) => {
    const isMe = mine.has(token.appointmentId);
    return {
      appointmentId: token.appointmentId,
      tokenNumber: token.tokenNumber,
      shift: token.shift,
      liveStatus: token.liveStatus,
      statusLabel: token.statusLabel,
      isMe,
      ...(isMe ? {
        delaySeconds: (token.estimatedWaitMinutes ?? 0) * 60,
        estimatedWaitMinutes: token.estimatedWaitMinutes,
        position: token.position,
        totalForDay: token.shift === "MORNING" ? morning.tokens.length : night.tokens.length,
      } : {}),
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
    date,
    tokens: secureTokens,
    totalTokens: secureTokens.length,
  };
}
