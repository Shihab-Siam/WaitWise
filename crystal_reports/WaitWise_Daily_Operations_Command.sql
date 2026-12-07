/*
  WaitWise Crystal Reports Command SQL
  Create Crystal parameters:
    {?DoctorId}  Number
    {?ReportDate} Date
  Connect Crystal Reports to PostgreSQL using a read-only reporting account.
  All displayed times are converted to Asia/Dhaka.
  Deliberately excludes symptoms, diagnoses, prescriptions, notes and health data.
*/
SELECT
    d."id" AS doctor_id,
    d."name" AS doctor_name,
    c."name" AS clinic_name,
    (a."appointmentDate" AT TIME ZONE 'Asia/Dhaka')::date AS report_date,
    a."id" AS appointment_id,
    p."name" AS patient_name,
    a."tokenNumber" AS token_number,
    a."shift"::text AS shift,
    a."status"::text AS appointment_status,
    a."createdAt" AT TIME ZONE 'Asia/Dhaka' AS booking_time,
    a."appointmentDate" AT TIME ZONE 'Asia/Dhaka' AS appointment_time,
    a."cancelledAt" AT TIME ZONE 'Asia/Dhaka' AS cancelled_at,
    q."checkedInAt" AT TIME ZONE 'Asia/Dhaka' AS check_in_time,
    (q."checkedInAt" IS NOT NULL) AS showed_up,
    co."startedAt" AT TIME ZONE 'Asia/Dhaka' AS consultation_started_at,
    co."completedAt" AT TIME ZONE 'Asia/Dhaka' AS consultation_completed_at,
    CASE
      WHEN co."startedAt" IS NOT NULL AND co."completedAt" IS NOT NULL
      THEN ROUND((EXTRACT(EPOCH FROM (co."completedAt" - co."startedAt")) / 60.0)::numeric, 1)
      ELSE NULL
    END AS consultation_duration_minutes
FROM public."appointment" a
JOIN public."doctor" d ON d."id" = a."doctorId"
JOIN public."clinic" c ON c."id" = a."clinicId"
JOIN public."user" p ON p."id" = a."patientId"
LEFT JOIN public."queueEntry" q ON q."appointmentId" = a."id"
LEFT JOIN public."consultation" co ON co."appointmentId" = a."id"
WHERE a."doctorId" = {?DoctorId}
  AND (a."appointmentDate" AT TIME ZONE 'Asia/Dhaka')::date = {?ReportDate}
ORDER BY a."appointmentDate", a."tokenNumber";
