import { db } from "../prisma/db.ts";

export async function listMediaForTarget(targetType: string, targetId: number) {
  const all = await db.orm.public.Media.all();
  return all
    .filter((m) => m.targetType === targetType && m.targetId === targetId)
    .sort(
      (a, b) =>
        (a.createdAt as any).epochMilliseconds -
        (b.createdAt as any).epochMilliseconds
    );
}

export async function createMedia(input: {
  targetType: string;
  targetId: number;
  url: string;
  type: string;
}) {
  return db.orm.public.Media.create(input);
}
