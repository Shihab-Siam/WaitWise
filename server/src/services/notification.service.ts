import { db } from "../prisma/db.ts";
import { getIo } from "../socket/index.ts"; // adjust to your socket export path

type NotifyInput = {
  userId: number;
  appointmentId?: number;
  title: string;
  body: string;
  type: "DOCTOR_ARRIVED" | "YOUR_TURN" | "QUEUE_UPDATED" | "TOKEN_REISSUED" | "GENERAL";
};

export async function notifyUser(input: NotifyInput) {
  const record = await db.orm.public.Notification.create({
    userId: input.userId,
    appointmentId: input.appointmentId ?? null,
    title: input.title,
    body: input.body,
    type: input.type,
    read: false,
  } as any);

  // Fire and forget socket emit
  try {
    const io = getIo();
    io.to(`user:${input.userId}`).emit("notification:new", {
      id: record.id,
      title: input.title,
      body: input.body,
      type: input.type,
      appointmentId: input.appointmentId ?? null,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn("[notify] socket emit failed:", (err as Error).message);
  }

  return record;
}

export async function notifyDoctorQueue(
  doctorId: number,
  dateKey: string,
  input: Omit<NotifyInput, "userId">
) {
  const appts = await db.orm.public.Appointment.where({ doctorId }).all();
  const todays = appts.filter((a) => {
    const ms = (a.appointmentDate as any).epochMilliseconds;
    return new Date(ms).toISOString().slice(0, 10) === dateKey;
  });
  const active = todays.filter((a) =>
    ["BOOKED", "CHECKED_IN", "WAITING", "IN_PROGRESS"].includes(a.status)
  );

  for (const a of active) {
    await notifyUser({
      ...input,
      userId: a.patientId,
      appointmentId: a.id,
    });
  }
}
