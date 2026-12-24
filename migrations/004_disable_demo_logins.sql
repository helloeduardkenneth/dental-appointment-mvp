-- Lock previously seeded demo logins. Dentist profiles and schedules stay in place
-- so patients can still book. The demo patient account is deactivated.

UPDATE users
SET password_hash = 'disabled',
    updated_at = NOW()
WHERE email IN (
  'dr.santos@dentalmvp.local',
  'dr.reyes@dentalmvp.local',
  'patient@dentalmvp.local'
);

UPDATE users
SET is_active = false,
    updated_at = NOW()
WHERE email = 'patient@dentalmvp.local';

UPDATE sessions
SET revoked_at = NOW()
WHERE revoked_at IS NULL
  AND user_id IN (
    SELECT id
    FROM users
    WHERE email IN (
      'dr.santos@dentalmvp.local',
      'dr.reyes@dentalmvp.local',
      'patient@dentalmvp.local'
    )
  );
