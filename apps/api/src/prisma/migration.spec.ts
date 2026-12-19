import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("initial database migration", () => {
  const migration = readFileSync(
    resolve(
      process.cwd(),
      "prisma/migrations/20261214000100_initial_foundation/migration.sql",
    ),
    "utf8",
  );

  it("guards active tutor and student booking intervals in PostgreSQL", () => {
    expect(migration).toContain('CREATE EXTENSION IF NOT EXISTS btree_gist');
    expect(migration).toContain('"Booking_tutor_no_active_overlap"');
    expect(migration).toContain('"Booking_student_no_active_overlap"');
    expect(migration).toContain('tstzrange("startsAt", "endsAt", \'[)\') WITH &&');
    expect(migration).toContain("'PENDING_PAYMENT', 'CONFIRMED'");
  });

  it("enforces server-side financial and time invariants", () => {
    expect(migration).toContain('"Booking_amounts_check"');
    expect(migration).toContain('"Booking_commission_check"');
    expect(migration).toContain('"Booking_time_range_check"');
    expect(migration).toContain('"Payment_amount_check"');
  });
});
