-- Idempotent demo catalog, clinic staff, patient, and Christmas 2026 holiday.
-- Password hashes match packages/db/prisma/seed.ts demo accounts.

INSERT INTO services (id, code, name, description, duration_min, buffer_min, is_active, created_at, updated_at)
VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'CHECKUP', 'Dental Checkup', 'Comprehensive oral examination and consultation.', 30, 10, true, NOW(), NOW()),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'CLEANING', 'Oral Prophylaxis / Cleaning', 'Professional dental scaling and polishing.', 45, 10, true, NOW(), NOW()),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', 'FILLING', 'Tooth Filling', 'Composite dental restoration for cavities.', 60, 10, true, NOW(), NOW()),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4', 'EXTRACTION', 'Tooth Extraction', 'Simple tooth extraction with local anesthesia.', 45, 10, true, NOW(), NOW())
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  duration_min = EXCLUDED.duration_min,
  buffer_min = EXCLUDED.buffer_min,
  is_active = true,
  updated_at = NOW();

INSERT INTO users (id, email, password_hash, role, full_name, phone, timezone, is_active, created_at, updated_at)
VALUES
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
    'dr.santos@dentalmvp.local',
    'scrypt$d9f682b5109f40c10397236e30faa4d2$ed8fb57119f0210cb0e899b300bdeb1553c82e5e9cb62abdaa013c6f0e183e20af308fc554a6535f64a05191aedc0781ba09eddac11b696cc42850c09b77a9d4',
    'DENTIST',
    'Dr. Maria Santos',
    '+639171000001',
    'Asia/Manila',
    true,
    NOW(),
    NOW()
  ),
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
    'dr.reyes@dentalmvp.local',
    'scrypt$d9f682b5109f40c10397236e30faa4d2$ed8fb57119f0210cb0e899b300bdeb1553c82e5e9cb62abdaa013c6f0e183e20af308fc554a6535f64a05191aedc0781ba09eddac11b696cc42850c09b77a9d4',
    'DENTIST',
    'Dr. Carlo Reyes',
    '+639171000002',
    'Asia/Manila',
    true,
    NOW(),
    NOW()
  ),
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3',
    'patient@dentalmvp.local',
    'scrypt$fc88804e76dbb40a8a6c650029a7848f$a67c81ce1a0e8de022450ad1f426a798c570262244add1c3b801f147ccc47d9d7b6be29faab9b805d5dd7be76b2965b2e9e1ce4beae3357d07797eae32b51240',
    'PATIENT',
    'Juan Dela Cruz',
    '+639171000099',
    'Asia/Manila',
    true,
    NOW(),
    NOW()
  )
ON CONFLICT (email) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  phone = EXCLUDED.phone,
  role = EXCLUDED.role,
  timezone = EXCLUDED.timezone,
  is_active = true,
  updated_at = NOW();

INSERT INTO dentist_profiles (
  id, user_id, license_number, specialty, bio, clinic_timezone, default_buffer_min, is_accepting_bookings, created_at, updated_at
)
SELECT
  'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
  u.id,
  'PRC-DENT-10001',
  'General Dentistry',
  'General and preventive dental care specialist.',
  'Asia/Manila',
  10,
  true,
  NOW(),
  NOW()
FROM users u
WHERE u.email = 'dr.santos@dentalmvp.local'
ON CONFLICT (user_id) DO UPDATE SET
  license_number = EXCLUDED.license_number,
  specialty = EXCLUDED.specialty,
  bio = EXCLUDED.bio,
  clinic_timezone = EXCLUDED.clinic_timezone,
  default_buffer_min = EXCLUDED.default_buffer_min,
  is_accepting_bookings = true,
  updated_at = NOW();

INSERT INTO dentist_profiles (
  id, user_id, license_number, specialty, bio, clinic_timezone, default_buffer_min, is_accepting_bookings, created_at, updated_at
)
SELECT
  'cccccccc-cccc-4ccc-8ccc-ccccccccccc2',
  u.id,
  'PRC-DENT-10002',
  'Restorative & Oral Surgery',
  'Focused on restorative dentistry and gentle extractions.',
  'Asia/Manila',
  10,
  true,
  NOW(),
  NOW()
FROM users u
WHERE u.email = 'dr.reyes@dentalmvp.local'
ON CONFLICT (user_id) DO UPDATE SET
  license_number = EXCLUDED.license_number,
  specialty = EXCLUDED.specialty,
  bio = EXCLUDED.bio,
  clinic_timezone = EXCLUDED.clinic_timezone,
  default_buffer_min = EXCLUDED.default_buffer_min,
  is_accepting_bookings = true,
  updated_at = NOW();

INSERT INTO working_hours (id, dentist_id, day_of_week, start_time_min, end_time_min, is_active, created_at, updated_at)
SELECT gen_random_uuid(), dp.id, d.day_of_week, 540, 1080, true, NOW(), NOW()
FROM dentist_profiles dp
CROSS JOIN (VALUES (1), (2), (3), (4), (5), (6)) AS d(day_of_week)
WHERE dp.license_number IN ('PRC-DENT-10001', 'PRC-DENT-10002')
  AND NOT EXISTS (
    SELECT 1
    FROM working_hours wh
    WHERE wh.dentist_id = dp.id
      AND wh.day_of_week = d.day_of_week
      AND wh.is_active = true
  );

INSERT INTO time_blocks (id, dentist_id, starts_at, ends_at, type, reason, created_at, updated_at)
SELECT
  'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
  NULL,
  TIMESTAMPTZ '2026-12-24 16:00:00+00',
  TIMESTAMPTZ '2026-12-25 16:00:00+00',
  'HOLIDAY',
  'Christmas Day Clinic Holiday',
  NOW(),
  NOW()
WHERE NOT EXISTS (
  SELECT 1
  FROM time_blocks
  WHERE dentist_id IS NULL
    AND type = 'HOLIDAY'
    AND starts_at = TIMESTAMPTZ '2026-12-24 16:00:00+00'
    AND ends_at = TIMESTAMPTZ '2026-12-25 16:00:00+00'
);
