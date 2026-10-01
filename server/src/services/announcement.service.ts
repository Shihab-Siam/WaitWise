import { db } from "../prisma/db.ts";
import { broadcastAnnouncement } from "../socket/index.ts";

export async function createAnnouncement(input: {
  clinicId: number;
  authorId: number;
  message: string;
  severity?: "INFO" | "WARNING" | "CRITICAL";
  activeMinutes?: number;
}) {
  if (!input.message.trim()) {
    throw Object.assign(new Error("Message required"), { status: 400 });
  }

  const activeUntil = input.activeMinutes
    ? Temporal.Now.instant().add({ minutes: input.activeMinutes }).toString()
    : null;

  const announcement = await db.orm.public.Announcement.create({
    clinicId: input.clinicId,
    authorId: input.authorId,
    message: input.message.trim(),
    severity: input.severity ?? "INFO",
    activeUntil: activeUntil
      ? Temporal.Instant.from(activeUntil)
      : null,
  });

  const clinic = await db.orm.public.Clinic.where({ id: input.clinicId }).first();
  const author = await db.orm.public.User.where({ id: input.authorId }).first();

  const payload = {
    id: announcement.id,
    clinicId: input.clinicId,
    clinicName: clinic?.name ?? "",
    authorName: author?.name ?? "Staff",
    message: announcement.message,
    severity: announcement.severity,
    createdAt: announcement.createdAt,
    activeUntil: announcement.activeUntil,
  };

  // Broadcast to every connected socket (all patients see it)
  broadcastAnnouncement(payload);

  return payload;
}

export async function listActiveAnnouncements(clinicId?: number) {
  const all = await db.orm.public.Announcement.all();
  const nowMs = (Temporal.Now.instant() as any).epochMilliseconds;

  const filtered = all.filter((a) => {
    // Only show if not expired
    if (a.activeUntil) {
      const ms = (a.activeUntil as any).epochMilliseconds;
      if (ms < nowMs) return false;
    }
    if (clinicId) return a.clinicId === clinicId;
    return true;
  });

  const clinics = await db.orm.public.Clinic.all();
  const clinicMap = new Map(clinics.map((c) => [c.id, c]));

  const users = await db.orm.public.User.all();
  const userMap = new Map(users.map((u) => [u.id, u]));

  return filtered
    .sort(
      (a, b) =>
        (b.createdAt as any).epochMilliseconds -
        (a.createdAt as any).epochMilliseconds
    )
    .map((a) => ({
      id: a.id,
      clinicId: a.clinicId,
      clinicName: clinicMap.get(a.clinicId)?.name ?? "",
      authorName: userMap.get(a.authorId)?.name ?? "Staff",
      message: a.message,
      severity: a.severity,
      createdAt: a.createdAt,
      activeUntil: a.activeUntil,
    }));
}

export async function deleteAnnouncement(id: number, authorId: number) {
  const ann = await db.orm.public.Announcement.where({ id }).first();
  if (!ann) {
    throw Object.assign(new Error("Announcement not found"), { status: 404 });
  }
  if (ann.authorId !== authorId) {
    throw Object.assign(new Error("Not your announcement"), { status: 403 });
  }
  await db.orm.public.Announcement.where({ id }).delete();
}
