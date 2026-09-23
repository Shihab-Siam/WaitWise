import { db } from "../prisma/db.ts";

type BookInput = {
  doctorId: number;
  clinicId: number;
  appointmentDate: string;
};

export async function bookAppointment(patientId: number, input: BookInput) {
  const doctor = await db.orm.public.Doctor.where({ id: input.doctorId }).first();
  if (!doctor) {
    throw Object.assign(new Error("Doctor not found"), { status: 404 });
  }

  if (doctor.clinicId !== input.clinicId) {
    throw Object.assign(new Error("Doctor does not belong to that clinic"), { status: 400 });
  }

  const appointmentDate = Temporal.Instant.from(input.appointmentDate);

  const existing = await db.orm.public.Appointment
    .where({ doctorId: input.doctorId })
    .all();

  const sameDayTokens = existing.filter((a) => {
    const aMs = (a.appointmentDate as any).epochMilliseconds;
    const bMs = (appointmentDate as any).epochMilliseconds;
    const aDay = new Date(aMs).toISOString().slice(0, 10);
    const bDay = new Date(bMs).toISOString().slice(0, 10);
    return aDay === bDay;
  });

  const tokenNumber = sameDayTokens.length + 1;

  const appointment = await db.orm.public.Appointment.create({
    patientId,
    doctorId: input.doctorId,
    clinicId: input.clinicId,
    appointmentDate,
    tokenNumber,
    status: "BOOKED",
  });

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

  return {
    data: paged,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  };
}

export async function getAppointmentById(id: number) {
  const appointment = await db.orm.public.Appointment.where({ id }).first();
  if (!appointment) {
    throw Object.assign(new Error("Appointment not found"), { status: 404 });
  }
  return appointment;
}