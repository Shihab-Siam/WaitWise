import { db } from "../prisma/db.ts";
import { computeLiveStatus } from "./live-status.service.ts";

type BookInput = {
  doctorId: number;
  clinicId: number;
  appointmentDate: string;
  shift?: "MORNING" | "NIGHT";
};

function localDayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export async function bookAppointment(patientId: number, input: BookInput) {
  const doctor = await db.orm.public.Doctor.where({ id: input.doctorId }).first();
  if (!doctor) throw Object.assign(new Error("Doctor not found"), { status: 404 });
  if (doctor.clinicId !== input.clinicId) throw Object.assign(new Error("Clinic mismatch"), { status: 400 });

  const appointmentDate = Temporal.Instant.from(input.appointmentDate);
  const apptMs = (appointmentDate as any).epochMilliseconds;
  const shift = input.shift ?? "MORNING";

  // 1. Get ALL active appointments for this doctor on this day
  const all = await db.orm.public.Appointment.where({ doctorId: input.doctorId }).all();
  const sameDay = all.filter((a) => {
    const aMs = (a.appointmentDate as any).epochMilliseconds;
    const aDate = new Date(aMs);
    const tDate = new Date(apptMs);
    return (
      aDate.toDateString() === tDate.toDateString() &&
      a.status !== "CANCELLED" &&
      a.status !== "NO_SHOW"
    );
  });

  // 2. Count how many active appointments happen BEFORE this new time slot
  const earlierAppointments = sameDay.filter((a) => {
    const aMs = (a.appointmentDate as any).epochMilliseconds;
    return aMs < apptMs;
  });

  // 3. Count how many people booked the EXACT SAME time slot
  const sameTimeAppointments = sameDay.filter((a) => {
    const aMs = (a.appointmentDate as any).epochMilliseconds;
    return aMs === apptMs;
  });

  // 4. Generate the token number based on chronological order
  const tokenNumber = earlierAppointments.length + sameTimeAppointments.length + 1;

  const appointment = await db.orm.public.Appointment.create({
    patientId,
    doctorId: input.doctorId,
    clinicId: input.clinicId,
    appointmentDate,
    tokenNumber,
    status: "BOOKED",
    shift,
  } as any);

  return appointment;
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

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayMs = today.getTime();

  const allToday = await db.orm.public.Appointment.all();
  const todayAppointments = allToday.filter((a) => {
    const ms = (a.appointmentDate as any).epochMilliseconds;
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    return d.getTime() === todayMs;
  });

// Compute today's per-shift delay from DelayReports
  const delayReports = await db.orm.public.DelayReport.all();
  const delayByShift: Record<string, number> = { MORNING: 0, NIGHT: 0 };
  for (const r of delayReports) {
    const appt = todayAppointments.find((x) => x.id === (r as any).appointmentId);
    if (!appt) continue;
    const sh = (appt as any).shift ?? "MORNING";
    delayByShift[sh] += r.delayMinutes;
  }

  const enriched = paged.map((a) => {
    const doctor = doctorMap.get(a.doctorId);
    const clinic = clinicMap.get(a.clinicId);
    const patient = userMap.get(a.patientId);

    let live: any = null;
    if (doctor && a.status !== "CANCELLED") {
      const ms = (a.appointmentDate as any).epochMilliseconds;
      const d = new Date(ms);
      d.setHours(0, 0, 0, 0);
      if (d.getTime() === todayMs) {
       live = computeLiveStatus(
	  a.id,
	  a.doctorId,
	  (a as any).shift === "NIGHT"
	    ? ((doctor as any).nightStartMinute ?? 1140) + delayByShift.NIGHT
	    : (doctor.visitStartMinute ?? 540) + delayByShift.MORNING,
	  todayAppointments
	);
      }
    }

    return {
      id: a.id,
      tokenNumber: a.tokenNumber,
      shift: (a as any).shift ?? "MORNING",
      appointmentDate: a.appointmentDate,
      status: a.status,
      liveStatus: live?.liveStatus ?? a.status,
      delaySeconds: live?.delaySeconds ?? null,
      position: live?.position ?? null,
      totalForDay: live?.totalForDay ?? null,
      myTurnMs: live?.myTurnMs ?? null,
      doctorStartsAtMs: live?.doctorStartsAtMs ?? null,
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
