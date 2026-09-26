-- Extra constraints not expressible in Prisma Next 8.0.0-rc.10

ALTER TABLE "reaction" DROP CONSTRAINT IF EXISTS reaction_xor_check;
ALTER TABLE "reaction" ADD CONSTRAINT reaction_xor_check
  CHECK (
    ("postId" IS NOT NULL AND "commentId" IS NULL)
    OR
    ("postId" IS NULL AND "commentId" IS NOT NULL)
  );
