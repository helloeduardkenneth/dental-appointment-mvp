-- 1. Enable btree_gist for combining scalar (=) and range (&&) operators in GiST exclusion constraints
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 2. Case-insensitive unique email enforcement
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_uq
  ON users (lower(email));

-- 3. Domain CHECK constraints
ALTER TABLE dentist_profiles
  ADD CONSTRAINT dentist_profiles_default_buffer_chk
  CHECK (default_buffer_min >= 0 AND default_buffer_min <= 120);

ALTER TABLE working_hours
  ADD CONSTRAINT working_hours_dow_chk
  CHECK (day_of_week BETWEEN 0 AND 6),
  ADD CONSTRAINT working_hours_range_chk
  CHECK (start_time_min >= 0 AND end_time_min <= 1440 AND end_time_min > start_time_min);

ALTER TABLE time_blocks
  ADD CONSTRAINT time_blocks_range_chk
  CHECK (ends_at > starts_at);

ALTER TABLE services
  ADD CONSTRAINT services_duration_chk
  CHECK (duration_min > 0 AND duration_min <= 480),
  ADD CONSTRAINT services_buffer_chk
  CHECK (buffer_min >= 0 AND buffer_min <= 120);

-- 4. Trigger to keep appointments.blocked_until strictly equal to ends_at + buffer_min
CREATE OR REPLACE FUNCTION set_appointment_blocked_until()
RETURNS trigger AS $$
BEGIN
  NEW.blocked_until := NEW.ends_at + make_interval(mins => NEW.buffer_min);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_appointments_set_blocked_until ON appointments;
CREATE TRIGGER trg_appointments_set_blocked_until
BEFORE INSERT OR UPDATE OF ends_at, buffer_min ON appointments
FOR EACH ROW
EXECUTE FUNCTION set_appointment_blocked_until();

-- 5. Appointment CHECK invariants
ALTER TABLE appointments
  ADD CONSTRAINT appointments_time_range_chk
  CHECK (ends_at > starts_at),
  ADD CONSTRAINT appointments_buffer_chk
  CHECK (buffer_min >= 0 AND buffer_min <= 120),
  ADD CONSTRAINT appointments_blocked_until_chk
  CHECK (
    blocked_until >= ends_at
    AND EXTRACT(EPOCH FROM (blocked_until - ends_at)) = buffer_min * 60
  ),
  ADD CONSTRAINT appointments_version_chk
  CHECK (version >= 1),
  ADD CONSTRAINT appointments_reschedule_count_chk
  CHECK (reschedule_count >= 0);

-- 6. Prevent overlapping active appointments (+ buffer) per dentist
ALTER TABLE appointments
  ADD CONSTRAINT appointments_no_dentist_overlap_excl
  EXCLUDE USING gist (
    dentist_id WITH =,
    tstzrange(starts_at, blocked_until, '[)') WITH &&
  )
  WHERE (status IN ('PENDING', 'CONFIRMED'));

-- 7. Prevent overlapping active working_hours shifts for the same dentist/day
ALTER TABLE working_hours
  ADD CONSTRAINT working_hours_no_overlap_excl
  EXCLUDE USING gist (
    dentist_id WITH =,
    day_of_week WITH =,
    int4range(start_time_min, end_time_min, '[)') WITH &&
  )
  WHERE (is_active = true);

-- 8. Partial GiST & B-tree indexes for hot availability and operational queries
CREATE INDEX IF NOT EXISTS time_blocks_dentist_range_gist_idx
  ON time_blocks USING gist (dentist_id, tstzrange(starts_at, ends_at, '[)'))
  WHERE dentist_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS time_blocks_clinic_range_gist_idx
  ON time_blocks USING gist (tstzrange(starts_at, ends_at, '[)'))
  WHERE dentist_id IS NULL;

CREATE INDEX IF NOT EXISTS appointments_active_starts_at_idx
  ON appointments (starts_at)
  WHERE status IN ('PENDING', 'CONFIRMED');
