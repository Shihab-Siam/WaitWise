"""Generate clearly-labelled synthetic WaitWise queue data for model development.

This dataset is for software evaluation only. It is not patient history and must
never be imported into the production appointments/consultations tables.
"""
from __future__ import annotations
import csv
import random
from datetime import date, timedelta
from pathlib import Path

SEED = 20261207
ROWS = 6000
OUT = Path(__file__).with_name("synthetic_wait_times.csv")
FEATURES = [
    "people_ahead",
    "avg_service_minutes",
    "current_delay_minutes",
    "walk_in_extra_minutes",
    "is_night_shift",
]


def main() -> None:
    rng = random.Random(SEED)
    start = date(2026, 1, 1)
    fields = [
        "sample_id", "sample_date", "clinic_profile", "doctor_profile", "shift",
        *FEATURES, "actual_wait_minutes", "data_source",
    ]
    with OUT.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        for i in range(ROWS):
            day = start + timedelta(days=rng.randrange(300))
            clinic = rng.randint(1, 12)
            doctor = rng.randint(1, 45)
            shift = rng.choice(("MORNING", "NIGHT"))
            is_night = int(shift == "NIGHT")
            people_ahead = rng.randint(0, 18)
            # Synthetic doctor-specific average consultation duration.
            doctor_mean = rng.uniform(15.0, 22.0) + (0.5 if is_night else 0.0)
            # Match the current WaitWise queue engine, which floors its
            # historical average service estimate at BASE_SERVICE_MINUTES=15.
            avg_service = round(max(15.0, min(25.0, rng.gauss(doctor_mean, 1.1))), 2)
            delay = rng.choice((0, 0, 0, 5, 10, 15, 20, 30, 45, 60))
            # The current prediction service sends walkInExtraMinutes=0. Keep this
            # feature at zero until real queue logic supplies it.
            walk_in_extra = 0

            # Generate a plausible actual wait from individual service times,
            # plus queue delay and walk-in impact. Randomness represents normal
            # variation; it is not a claim about any real clinic.
            queue_load_factor = 1.0 + 0.008 * max(0, people_ahead - 6)
            shift_factor = 1.05 if is_night else 1.0
            effective_mean = avg_service * queue_load_factor * shift_factor
            service_total = sum(
                max(3.0, rng.gauss(effective_mean, max(1.5, effective_mean * 0.18)))
                for _ in range(people_ahead)
            )
            shift_effect = rng.uniform(0, 1.0)
            operational_noise = rng.gauss(0, max(2.0, avg_service * 0.12))
            actual = max(0.0, service_total + delay + walk_in_extra + shift_effect + operational_noise)
            writer.writerow({
                "sample_id": f"SIM-{i+1:06d}",
                "sample_date": day.isoformat(),
                "clinic_profile": f"SIM-CLINIC-{clinic:02d}",
                "doctor_profile": f"SIM-DOCTOR-{doctor:02d}",
                "shift": shift,
                "people_ahead": people_ahead,
                "avg_service_minutes": avg_service,
                "current_delay_minutes": delay,
                "walk_in_extra_minutes": walk_in_extra,
                "is_night_shift": is_night,
                "actual_wait_minutes": round(actual, 2),
                "data_source": "SIMULATED_NOT_REAL_PATIENT_DATA",
            })
    print(f"Generated {ROWS} synthetic rows: {OUT}")
    print("WARNING: evaluation data only; do not import into production patient records.")


if __name__ == "__main__":
    main()
