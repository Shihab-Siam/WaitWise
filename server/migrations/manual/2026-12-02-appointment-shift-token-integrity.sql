-- ============================================================
-- WaitWise appointment token integrity migration
-- Token sequence scope:
-- doctor + Asia/Dhaka calendar date + shift.
--
-- BACK UP THE DATABASE BEFORE RUNNING THIS SCRIPT.
-- Run ONLY on waitwise-before-final-migrations first.
-- ============================================================

BEGIN;

-- 1. Add cancellation timestamp.
ALTER TABLE public.appointment
ADD COLUMN IF NOT EXISTS "cancelledAt" timestamptz;

-- 2. Backfill cancelled appointments.
UPDATE public.appointment
SET "cancelledAt" = COALESCE("updatedAt", "createdAt", NOW())
WHERE "status" = 'CANCELLED'
  AND "cancelledAt" IS NULL;

-- 3. Remove the old unique constraint using its actual catalog name.
DO $$
DECLARE
    constraint_name text;
BEGIN
    SELECT conname
    INTO constraint_name
    FROM pg_constraint
    WHERE conrelid = 'public.appointment'::regclass
      AND contype = 'u'
      AND pg_get_constraintdef(oid) =
          'UNIQUE ("doctorId", "appointmentDate", "tokenNumber")';

    IF constraint_name IS NOT NULL THEN
        EXECUTE format(
            'ALTER TABLE public.appointment DROP CONSTRAINT %I',
            constraint_name
        );
    END IF;
END $$;

-- 4. Temporarily assign negative token numbers to active appointments.
UPDATE public.appointment
SET "tokenNumber" = -"id"
WHERE "status" <> 'CANCELLED';

-- 5. Normalize active token sequences.
WITH ranked AS (
    SELECT
        "id",
        ROW_NUMBER() OVER (
            PARTITION BY
                "doctorId",
                ("appointmentDate" AT TIME ZONE 'Asia/Dhaka')::date,
                "shift"
            ORDER BY
                "appointmentDate",
                "createdAt",
                "id"
        )::integer AS new_token
    FROM public.appointment
    WHERE "status" <> 'CANCELLED'
)
UPDATE public.appointment AS a
SET "tokenNumber" = ranked.new_token,
    "updatedAt" = NOW()
FROM ranked
WHERE a."id" = ranked."id";

-- 6. Create the corrected partial unique index.
CREATE UNIQUE INDEX appointment_active_doctor_dhaka_day_shift_token_uidx
ON public.appointment (
    "doctorId",
    (("appointmentDate" AT TIME ZONE 'Asia/Dhaka')::date),
    "shift",
    "tokenNumber"
)
WHERE "status" <> 'CANCELLED';

COMMIT;
