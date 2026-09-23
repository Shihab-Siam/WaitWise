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
