import { db } from "../prisma/db.ts";

type MediaTarget = "clinic" | "doctor";

function normalizeTargetType(targetType: string): MediaTarget {
  const normalized = targetType.toLowerCase();
  if (normalized === "clinic" || normalized === "doctor") {
    return normalized;
  }
  throw Object.assign(
    new Error('Media targetType must be "clinic" or "doctor".'),
    { status: 400 },
  );
}

function sortByCreatedAt<T extends { createdAt: Temporal.Instant }>(items: T[]) {
  return items.sort(
    (a, b) => a.createdAt.epochMilliseconds - b.createdAt.epochMilliseconds,
  );
}

/**
 * The database Media model is related to either a clinic or a doctor.
 * The old targetType/targetId properties do not exist in the schema, so map
 * the service API onto the real nullable foreign-key columns.
 */
export async function listMediaForTarget(targetType: string, targetId: number) {
  const target = normalizeTargetType(targetType);

  const items =
    target === "clinic"
      ? await db.orm.public.Media.where({ clinicId: targetId }).all()
      : await db.orm.public.Media.where({ doctorId: targetId }).all();

  return sortByCreatedAt(items);
}

export async function createMedia(input: {
  targetType: string;
  targetId: number;
  url: string;
  type: string;
}) {
  const target = normalizeTargetType(input.targetType);

  return db.orm.public.Media.create({
    clinicId: target === "clinic" ? input.targetId : null,
    doctorId: target === "doctor" ? input.targetId : null,
    url: input.url,
    type: input.type,
  });
}
