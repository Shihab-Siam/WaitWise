import { db } from "../prisma/db.ts";

export async function logQueueEvent(
  queueEntryId: number,
  eventType: "CHECKED_IN" | "CALLED" | "STARTED" | "COMPLETED" | "SKIPPED" | "CANCELLED",
  metadata?: Record<string, unknown>
) {
  await db.orm.public.QueueEvent.create({
    queueEntryId,
    eventType,
    timestamp: Temporal.Now.instant(),
    metadata: metadata ? JSON.stringify(metadata) : null,
  });
}

export async function getQueueEventsForEntry(queueEntryId: number) {
  const all = await db.orm.public.QueueEvent.all();
  return all
    .filter((e) => e.queueEntryId === queueEntryId)
    .sort(
      (a, b) =>
        (a.timestamp as any).epochMilliseconds -
        (b.timestamp as any).epochMilliseconds
    );
}
