-- Demo patient account for owner testing. Login uses BRIGHTSHINE_DEMO_PATIENT_ACCESS
-- at runtime; the stored password hash stays disabled.

INSERT INTO users (id, email, password_hash, role, full_name, phone, timezone, is_active, created_at, updated_at)
VALUES (
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4',
  'demo.patient@brightshine-dental.example',
  'disabled',
  'PATIENT',
  'Clara Mendoza',
  '+63 917 555 0142',
  'Asia/Manila',
  true,
  NOW(),
  NOW()
)
ON CONFLICT (email) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  phone = EXCLUDED.phone,
  role = 'PATIENT',
  is_active = true,
  updated_at = NOW()
WHERE users.role = 'PATIENT';
