# WaitWise Crystal Reports setup

The existing `/api/staff/report` endpoint in the supplied project uses PDFKit. It is a PDF report, **not** a genuine SAP Crystal Reports `.rpt` report. Do not describe that existing PDF as Crystal Reports.

## Report design

Create `WaitWise_Daily_Operations_Report.rpt` in SAP Crystal Reports Designer on Windows, using the PostgreSQL ODBC connection and `WaitWise_Daily_Operations_Command.sql` as a Command.

Create two report parameters:
- `DoctorId` — Number
- `ReportDate` — Date

Suggested sections:
- Report header: WaitWise, clinic, doctor, selected date, shift.
- Details: patient name, token, booking time, appointment time, appointment status, cancellation time, check-in time/show-up, consultation start/end, consultation duration.
- Report footer: total bookings, cancelled, showed up, no-show/not checked in, completed consultations, average consultation duration.

Use `showed_up` and appointment status as separate indicators. A cancelled appointment is not a no-show. A patient with no check-in timestamp should be described as `Not checked in`; only classify as `No-show` when the appointment status is `NO_SHOW`.

## Security

Use a dedicated PostgreSQL read-only account for Crystal Reports. Grant SELECT only on the required operational tables. Do not use the application's owner/admin database credentials in the report designer. Do not expose patient phone numbers or health information in this report.

## Limitation

This pack contains the Crystal Command SQL and report specification, not a compiled `.rpt` binary. A genuine `.rpt` must be authored and saved by SAP Crystal Reports Designer/runtime on Windows. The current Node 22 Linux backend cannot render a genuine `.rpt` by itself.
