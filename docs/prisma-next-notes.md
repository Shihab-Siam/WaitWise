# Prisma Next Quirks

## Create
`.create({ field: value })` — NOT `.create({ data: { field: value } })`

## Order
`.orderBy((v) => v.createdAt.desc())` — callback, not `{ createdAt: "desc" }`

## Update
`.update({ field: value })` — NOT `.update({ data: { field: value } })`

## Timestamps
- Schema: `updatedAt temporal.updatedAt()` (no type, no @)
- Runtime: write `Temporal.Now.instant()`, not `new Date()`
- Read: values come back as `Temporal.Instant` with `.epochMilliseconds`
- Requires `import 'temporal-polyfill/full/global'` as first line of entry

## Query builders are lazy
`.where(...)`, `.orderBy(...)` etc. return a builder.
You MUST terminate with `.all()` / `.first()` / `.count()` / `.create()` / etc.
Otherwise Express serializes the builder object and you get garbage.

# Prisma Next 8.0.0-rc.10 — Lessons Learned

## Query builder is lazy

`.where(...)`, `.orderBy(...)`, `.limit(...)` return a builder object, not results.
Always terminate with one of:

- `.all()` — array
- `.first()` — single or null
- `.count()` — number
- `.create(...)`, `.update(...)`, `.delete(...)` — mutations

Symptom if you forget: Express serializes the builder and you get a huge JSON
starting with {"ctx":{...}} instead of real data.

## Create / Update shape

CORRECT (Prisma Next):
await db.orm.public.User.create({ email, name, passwordHash });
await db.orm.public.User.where({ id }).update({ emailVerified: true });

WRONG (classic Prisma style):
await db.orm.public.User.create({ data: { email, name } });
await db.orm.public.User.where({ id }).update({ data: { emailVerified: true } });

## orderBy uses a callback

CORRECT:
.orderBy((u) => u.createdAt.desc())

WRONG:
.orderBy({ createdAt: "desc" })

## Timestamps

- Schema: updatedAt temporal.updatedAt() — no DateTime, no @
- Runtime writes: Temporal.Now.instant() — NOT new Date()
- Runtime reads: values arrive as Temporal.Instant (access .epochMilliseconds)
- Must load temporal-polyfill/full/global before any DB call.
  We do this once in src/prisma/db.ts so every importer gets it.

## Migrations

- prisma contract emit — regenerate contract.json + contract.d.ts
- prisma db init — first-time setup, additive only
- prisma db update — reconcile an existing DB. Refuses NOT NULL columns
  without defaults if table has data. Type the DB name to confirm destructive ops.
