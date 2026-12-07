-- WaitWise unified queue engine control state.
-- BACK UP the Neon database before running this migration.
-- This migration is additive: it does not alter or delete existing appointments.

BEGIN;

CREATE TABLE IF NOT EXISTS public.queuecontrol (
    "id" BIGSERIAL PRIMARY KEY,
    "doctorId" INTEGER NOT NULL
        REFERENCES public.doctor("id") ON DELETE CASCADE,
    "dateKey" DATE NOT NULL,
    "shift" TEXT NOT NULL
        CHECK ("shift" IN ('MORNING', 'NIGHT')),
    "paused" BOOLEAN NOT NULL DEFAULT FALSE,
    "pausedAt" TIMESTAMPTZ,
    "pauseAdjustmentMinutes" INTEGER NOT NULL DEFAULT 0
        CHECK ("pauseAdjustmentMinutes" >= 0),
    "reportedDelayMinutes" INTEGER NOT NULL DEFAULT 0
        CHECK ("reportedDelayMinutes" >= 0),
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT queuecontrol_doctor_date_shift_unique
        UNIQUE ("doctorId", "dateKey", "shift")
);

CREATE INDEX IF NOT EXISTS queuecontrol_date_shift_idx
ON public.queuecontrol ("dateKey", "shift");

COMMENT ON TABLE public.queuecontrol IS
'Persistent per-doctor, per-date, per-shift queue pause and delay adjustments for WaitWise.';

COMMIT; 
