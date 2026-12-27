-- =============================================================================
-- Migration: Migrate Hospital Admin relationship from hospitals.admin_user_id
--            to users.hospital_id.
--
-- Requirements enforced:
--   - One hospital can have multiple HOSPITAL_ADMIN users.
--   - One user can belong to at most ONE hospital (single FK column users.hospital_id).
--   - Only HOSPITAL_ADMIN users may have a non-null hospital_id.
--   - Existing conflict resolved per user confirmation:
--       user_id = 2 (prathibha) -> hospital_id = 4 (prathibha hospital)
--       hospital_id = 3 (teju hospital) left unassigned
--       user_id = 11 (vathsa) -> hospital_id = 5 (swathi hospital)
--       user_id = 1 (teju) -> hospital_id = 7 (Ranjan hospital)
--
-- Execute against PostgreSQL database `aura`:
--   psql -U postgres -d aura -h localhost -v ON_ERROR_STOP=1 -f migrate_hospital_admin_relationship.sql
-- =============================================================================

BEGIN;

-- 1. Add users.hospital_id column referencing hospitals(hospital_id)
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS hospital_id INTEGER;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_users_hospital'
          AND conrelid = 'users'::regclass
    ) THEN
        ALTER TABLE users
            ADD CONSTRAINT fk_users_hospital
            FOREIGN KEY (hospital_id) REFERENCES hospitals(hospital_id)
            ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_users_hospital_id ON users(hospital_id);

-- 2. Enforce that only HOSPITAL_ADMIN users can be assigned a hospital_id
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_users_hospital_role'
          AND conrelid = 'users'::regclass
    ) THEN
        ALTER TABLE users
            ADD CONSTRAINT chk_users_hospital_role
            CHECK (hospital_id IS NULL OR role = 'HOSPITAL_ADMIN');
    END IF;
END $$;

-- 3. Migrate existing hospitals.admin_user_id -> users.hospital_id
--    Only run migration if hospitals.admin_user_id still exists (idempotent safety).
DO $$
DECLARE
    conflict_count INTEGER;
    expected_count INTEGER;
    migrated_count INTEGER;
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'hospitals'
          AND column_name = 'admin_user_id'
    ) THEN
        -- Guard against any unexpected multi-hospital conflicts besides the
        -- explicitly approved user_id = 2 (mapped to hospital_id = 4).
        SELECT COUNT(*) INTO conflict_count
        FROM (
            SELECT admin_user_id
            FROM hospitals
            WHERE admin_user_id IS NOT NULL
              AND NOT (admin_user_id = 2 AND hospital_id = 3)
            GROUP BY admin_user_id
            HAVING COUNT(*) > 1
        ) c;

        IF conflict_count > 0 THEN
            RAISE EXCEPTION 'Aborting migration: % unexpected admin_user_id conflict(s) found in hospitals table.', conflict_count;
        END IF;

        -- Migrate non-conflicting assignments plus approved user 2 -> hospital 4
        UPDATE users u
        SET hospital_id = h.hospital_id
        FROM hospitals h
        WHERE h.admin_user_id = u.user_id
          AND h.admin_user_id IS NOT NULL
          AND NOT (h.admin_user_id = 2 AND h.hospital_id = 3);

        -- Verify migration count matches distinct intended admin assignments
        SELECT COUNT(DISTINCT admin_user_id) INTO expected_count
        FROM hospitals
        WHERE admin_user_id IS NOT NULL
          AND NOT (admin_user_id = 2 AND hospital_id = 3);

        SELECT COUNT(*) INTO migrated_count
        FROM users u
        WHERE u.hospital_id IS NOT NULL
          AND EXISTS (
              SELECT 1
              FROM hospitals h
              WHERE h.admin_user_id = u.user_id
                AND h.hospital_id = u.hospital_id
                AND NOT (h.admin_user_id = 2 AND h.hospital_id = 3)
          );

        IF migrated_count <> expected_count THEN
            RAISE EXCEPTION 'Migration verification failed: expected % migrated admin(s), got %.', expected_count, migrated_count;
        END IF;

        -- Verify every expected mapping explicitly before dropping old column
        IF EXISTS (
            SELECT 1
            FROM hospitals h
            JOIN users u ON u.user_id = h.admin_user_id
            WHERE h.admin_user_id IS NOT NULL
              AND NOT (h.admin_user_id = 2 AND h.hospital_id = 3)
              AND u.hospital_id IS DISTINCT FROM h.hospital_id
        ) THEN
            RAISE EXCEPTION 'Migration verification failed: at least one user.hospital_id does not match hospitals.admin_user_id.';
        END IF;

        -- 4. Remove old FK constraint and column only after verification succeeded
        ALTER TABLE hospitals DROP CONSTRAINT IF EXISTS fk10k391sfvjse7mhaidvb586ja;
        ALTER TABLE hospitals DROP COLUMN admin_user_id;

        RAISE NOTICE 'Migration succeeded: % hospital admin association(s) migrated to users.hospital_id and hospitals.admin_user_id removed.', migrated_count;
    ELSE
        RAISE NOTICE 'hospitals.admin_user_id already removed; skipping data migration step.';
    END IF;
END $$;

COMMIT;
