import { db } from "../prisma/db.ts";
import { getQueue } from "./queue-engine.service.ts";
import { createTokenizedAppointment, cancelTokenizedAppointment, dhakaDateKey, getAppointmentSlotCounts } from "./appointment-token.service.ts";

type BookInput = {
  doctorId: number;
  clinicId: number;
  appointmentDate: string;
  shift?: "MORNING" | "NIGHT";
};

export async function bookAppointment(patientId: number, input: BookInput) {
  const doctor = await db.orm.public.Doctor.where({ id: input.doctorId }).first();
  if (!doctor) throw Object.assign(new Error("Doctor not found"), { status: 404 });
  if (doctor.clinicId !== input.clinicId) throw Object.assign(new Error("Clinic mismatch"), { status: 400 });

  let appointmentDate: Date;
  try {
    appointmentDate = new Date(input.appointmentDate);
    if (Number.isNaN(appointmentDate.getTime())) throw new Error("invalid date");
  } catch {
    throw Object.assign(new Error("Invalid appointment date"), { status: 400 });
  }

  const created = await createTokenizedAppointment({
    patientId,
    doctorId: input.doctorId,
    clinicId: input.clinicId,
    appointmentDate,
    shift: input.shift ?? "MORNING",
    isWalkIn: false,
  });

  const appointment = await db.orm.public.Appointment.where({ id: created.id }).first();
  if (!appointment) throw new Error("Appointment was created but could not be reloaded");
  return appointment;
}

export async function cancelAppointment(patientId: number, appointmentId: number) {
  return cancelTokenizedAppointment(patientId, appointmentId);
}

export async function getSlotAvailability(doctorId: number, dateKey: string, shift: "MORNING" | "NIGHT") {
  const doctor = await db.orm.public.Doctor.where({ id: doctorId }).first();
  if (!doctor) throw Object.assign(new Error("Doctor not found"), { status: 404 });
  const counts = await getAppointmentSlotCounts(doctorId, dateKey, shift);
  return { counts, capacityPerSlot: 2 };
}

export async function listMyAppointments(patientId: number, page = 1, limit = 10) {
  const skip = (page - 1) * limit;
  const all = await db.orm.public.Appointment
    .where({ patientId })
    .orderBy((a) => a.appointmentDate.desc())
    .all();
  const total = all.length;
  const paged = all.slice(skip, skip + limit);
  return { data: paged, page, limit, total, totalPages: Math.ceil(total / limit) };
}

export async function getAppointmentById(id: number) {
  const appointment = await db.orm.public.Appointment.where({ id }).first();
  if (!appointment) {
    throw Object.assign(new Error("Appointment not found"), { status: 404 });
  }
  return appointment;
}

export async function listMyAppointmentsWithLive(
  patientId: number,
  page = 1,
  limit = 20
) {
  const skip = (page - 1) * limit;

  const all = await db.orm.public.Appointment
    .where({ patientId })
    .orderBy((a) => a.appointmentDate.desc())
    .all();

  const total = all.length;
  const paged = all.slice(skip, skip + limit);

  const users = await db.orm.public.User.all();
  const userMap = new Map(users.map((u) => [u.id, u]));

  const clinics = await db.orm.public.Clinic.all();
  const clinicMap = new Map(clinics.map((c) => [c.id, c]));

  const doctors = await db.orm.public.Doctor.all();
  const doctorMap = new Map(doctors.map((d) => [d.id, d]));

  const todayKey = dhakaDateKey(new Date());
  const allToday = await db.orm.public.Appointment.all();
  const todayAppointments = allToday.filter((a) =>
    dhakaDateKey(new Date((a.appointmentDate as any).epochMilliseconds)) === todayKey
  );
  const queueSnapshots = await Promise.all(
    [...new Set(todayAppointments.map((appointment) => appointment.doctorId))].flatMap((doctorId) => [
      getQueue(doctorId, todayKey, "MORNING"),
      getQueue(doctorId, todayKey, "NIGHT"),
    ]),
  );
  const liveByAppointmentId = new Map(
    queueSnapshots.flatMap((snapshot: any) => snapshot.tokens.map((token: any) => [token.appointmentId, token] as const)),
  );

  const enriched = paged.map((a) => {
    const doctor = doctorMap.get(a.doctorId);
    const clinic = clinicMap.get(a.clinicId);
    const patient = userMap.get(a.patientId);

    const isToday = dhakaDateKey(new Date((a.appointmentDate as any).epochMilliseconds)) === todayKey;
    const appointmentTimeReached = new Date((a.appointmentDate as any).epochMilliseconds).getTime() <= Date.now();
    const live: any = doctor && isToday && appointmentTimeReached && a.status !== "CANCELLED"
      ? liveByAppointmentId.get(a.id) ?? null
      : null;

    return {
      id: a.id,
      tokenNumber: a.tokenNumber,
      shift: (a as any).shift ?? "MORNING",
      appointmentDate: a.appointmentDate,
      status: a.status,
      liveStatus: live?.liveStatus ?? a.status,
      statusLabel: live?.statusLabel ?? a.status,
      estimatedWaitMinutes: live?.estimatedWaitMinutes ?? null,
      delaySeconds: live?.delaySeconds ?? null,
      position: live?.position ?? null,
      totalForDay: live?.totalForDay ?? null,
      myTurnMs: null,
      doctorStartsAtMs: null,
      doctor: doctor
        ? {
            id: doctor.id,
            name: doctor.name,
            specialization: doctor.specialization,
            roomNumber: doctor.roomNumber,
            serviceCharge: doctor.serviceCharge,
            experienceYears: doctor.experienceYears,
            education: doctor.education,
            visitStartMinute: doctor.visitStartMinute,
            visitEndMinute: doctor.visitEndMinute,
	    nightStartMinute: (doctor as any).nightStartMinute ?? null,   // ← add
            nightEndMinute: (doctor as any).nightEndMinute ?? null,       // ← add
          }
        : null,
      clinic: clinic
        ? { id: clinic.id, name: clinic.name, address: clinic.address }
        : null,
      patientName: patient?.name ?? null,
    };
  });

  return { data: enriched, page, limit, total, totalPages: Math.ceil(total / limit) };
}
