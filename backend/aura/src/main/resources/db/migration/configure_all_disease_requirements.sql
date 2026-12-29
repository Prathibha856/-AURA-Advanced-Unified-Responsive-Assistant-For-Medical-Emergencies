-- =============================================================================
-- Migration: Configure disease-specific medical supply requirements and
--            configurable quantity calculation rules for ALL 20 diseases.
--
-- Design & safety notes:
--   - Does NOT modify or delete any existing sc_diseases rows or IDs (1..20).
--   - Does NOT modify or delete any existing sc_inventory_items rows (1..7).
--   - Does NOT modify any existing sc_disease_requirements rows (1..10);
--     existing Dengue, Malaria, COVID-19, and Cholera values are preserved as
--     quantity_mode = 'FIXED'.
--   - Adds missing medical supply items idempotently (ON CONFLICT DO NOTHING).
--   - Adds quantity_mode ('FIXED' | 'PER_CASE'), per_case_factor, min_quantity,
--     and planning_note columns with safe defaults.
--   - Enforces UNIQUE (disease_id, item_id) to prevent duplicate mappings.
--   - Does NOT fabricate sc_hospital_inventory stock rows; unavailable items
--     correctly report 0 stock in the application.
--   - Quantity parameters are configurable academic demonstration planning
--     rules aligned with WHO/MoHFW/ICMR/NTEP/NCDC/NCVBDC supply categories,
--     NOT clinically validated consumption rates or prescriptions.
--
-- Execute against PostgreSQL database `aura`:
--   psql -U postgres -d aura -h localhost -v ON_ERROR_STOP=1 -f configure_all_disease_requirements.sql
-- =============================================================================

BEGIN;

-- 1. Add configurable quantity-rule columns to sc_disease_requirements
ALTER TABLE sc_disease_requirements
    ADD COLUMN IF NOT EXISTS quantity_mode VARCHAR(20) NOT NULL DEFAULT 'FIXED',
    ADD COLUMN IF NOT EXISTS per_case_factor DOUBLE PRECISION NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS min_quantity INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS planning_note VARCHAR(500);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_sc_disease_requirements_qty_mode'
          AND conrelid = 'sc_disease_requirements'::regclass
    ) THEN
        ALTER TABLE sc_disease_requirements
            ADD CONSTRAINT chk_sc_disease_requirements_qty_mode
            CHECK (quantity_mode IN ('FIXED', 'PER_CASE'));
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'uk_sc_disease_requirements_disease_item'
          AND conrelid = 'sc_disease_requirements'::regclass
    ) THEN
        ALTER TABLE sc_disease_requirements
            ADD CONSTRAINT uk_sc_disease_requirements_disease_item
            UNIQUE (disease_id, item_id);
    END IF;
END $$;

-- Annotate the 10 preserved baseline rows (without altering their quantities)
UPDATE sc_disease_requirements
SET planning_note = 'Preserved baseline outbreak planning suggestion (not a clinical prescription).'
WHERE planning_note IS NULL
  AND quantity_mode = 'FIXED';

-- 2. Add missing catalogue items idempotently (existing items 1..7 untouched)
INSERT INTO sc_inventory_items (name, unit, description) VALUES
    ('Malaria Rapid Diagnostic Test Kits', 'kits', 'Rapid antigen diagnostic kits for malaria screening (WHO/NCVBDC category)'),
    ('Blood Collection & Culture Sets', 'sets', 'Sterile venipuncture and blood-culture specimen collection consumables'),
    ('Surgical Face Masks (3-Ply)', 'boxes', 'Disposable 3-ply surgical masks for respiratory source control and droplet precautions'),
    ('N95 Respirator Masks', 'pieces', 'Particulate respirators for airborne and high-risk respiratory infection control'),
    ('Isolation PPE Kits', 'kits', 'Disposable isolation gown, gloves, and face shield for contact/droplet/airborne precautions'),
    ('Alcohol-Based Hand Rub (500ml)', 'bottles', 'Alcohol-based hand sanitizer for WHO-recommended hand hygiene'),
    ('Viral Transport Medium (VTM) Swab Kits', 'kits', 'Sterile swab and VTM tubes for respiratory/throat specimen collection'),
    ('Influenza Rapid Antigen Test Kits', 'kits', 'Point-of-care diagnostic kits for seasonal influenza screening'),
    ('COVID-19 Rapid Antigen Test Kits', 'kits', 'Point-of-care SARS-CoV-2 rapid antigen diagnostic kits'),
    ('Pulse Oximeters (Fingertip)', 'units', 'Non-invasive oxygen saturation monitoring devices for respiratory triage'),
    ('Sterile Sputum Collection Containers', 'units', 'Leak-proof sterile containers for sputum microscopy and molecular testing'),
    ('TB Cartridge-Based NAAT (CBNAAT) Kits', 'kits', 'Molecular diagnostic cartridges for tuberculosis testing (NTEP/WHO category)'),
    ('Typhoid IgM/Widal Diagnostic Kits', 'kits', 'Diagnostic screening kits for enteric fever evaluation'),
    ('Stool Specimen Collection Containers', 'units', 'Sterile wide-mouth containers for enteric pathogen stool sampling'),
    ('VZV (Chickenpox) Diagnostic Swab Kits', 'kits', 'Lesion swab collection consumables for varicella-zoster testing'),
    ('Hepatitis Screening Rapid Test Kits', 'kits', 'Rapid screening test kits for viral hepatitis evaluation'),
    ('Sterile Eye Swab & Examination Kits', 'kits', 'Disposable ophthalmic swab and examination consumables'),
    ('Sterile Ear Swab & Otoscope Tip Kits', 'kits', 'Disposable ear swab and single-use otoscope specula consumables'),
    ('Chikungunya IgM Diagnostic Test Kits', 'kits', 'Serological IgM diagnostic kits for chikungunya surveillance (NCVBDC/ICMR category)'),
    ('Rabies Vaccine (PEP Vials)', 'vials', 'Post-exposure prophylaxis rabies vaccine vials (subject to NCDC/WHO national protocol)'),
    ('Rabies Immunoglobulin (RIG Vials)', 'vials', 'Passive immunization vials for Category III bites (subject to NCDC/WHO national protocol)'),
    ('Sterile Wound Care & Dressing Kits', 'kits', 'Sterile irrigation, antiseptic, and dressing consumables for bite wound management')
ON CONFLICT (name) DO NOTHING;

-- 3. Configure disease-specific supply requirements for ALL 20 diseases
--    (Preserves existing 10 FIXED rows via ON CONFLICT (disease_id, item_id) DO NOTHING)
WITH mappings(disease_name, item_name, suggested_qty, qty_mode, per_case_factor, min_qty, note) AS (
    VALUES
        -- 2. Malaria (existing ACT + Paracetamol preserved; add diagnostics & blood collection)
        ('Malaria', 'Malaria Rapid Diagnostic Test Kits', 50, 'PER_CASE', 1.0, 20, 'Academic planning rule (diagnostic screening). Not a clinical prescription.'),
        ('Malaria', 'Blood Collection & Culture Sets', 25, 'PER_CASE', 0.5, 15, 'Academic planning rule (smear/blood collection). Not a clinical prescription.'),

        -- 3. Common Cold
        ('Common Cold', 'Surgical Face Masks (3-Ply)', 5, 'PER_CASE', 0.1, 5, 'Academic planning rule (source-control PPE). Not a clinical prescription.'),
        ('Common Cold', 'Alcohol-Based Hand Rub (500ml)', 8, 'PER_CASE', 0.15, 6, 'Academic planning rule (infection control). Not a clinical prescription.'),
        ('Common Cold', 'Viral Transport Medium (VTM) Swab Kits', 10, 'PER_CASE', 0.2, 10, 'Academic planning rule (respiratory surveillance sampling). Not a clinical prescription.'),

        -- 4. Flu
        ('Flu', 'Influenza Rapid Antigen Test Kits', 50, 'PER_CASE', 1.0, 20, 'Academic planning rule (influenza screening). Not a clinical prescription.'),
        ('Flu', 'Viral Transport Medium (VTM) Swab Kits', 25, 'PER_CASE', 0.5, 15, 'Academic planning rule (confirmatory swab collection). Not a clinical prescription.'),
        ('Flu', 'Surgical Face Masks (3-Ply)', 10, 'PER_CASE', 0.2, 8, 'Academic planning rule (droplet precaution PPE). Not a clinical prescription.'),
        ('Flu', 'Paracetamol 650mg Tablets', 50, 'PER_CASE', 1.0, 25, 'Academic planning rule (supportive care). Not a clinical prescription.'),

        -- 5. COVID-19 (existing Oxygen + Paracetamol preserved; add RDT, N95, oximeters)
        ('COVID-19', 'COVID-19 Rapid Antigen Test Kits', 50, 'PER_CASE', 1.0, 25, 'Academic planning rule (antigen screening). Not a clinical prescription.'),
        ('COVID-19', 'N95 Respirator Masks', 100, 'PER_CASE', 2.0, 50, 'Academic planning rule (airborne/respiratory PPE). Not a clinical prescription.'),
        ('COVID-19', 'Pulse Oximeters (Fingertip)', 10, 'PER_CASE', 0.2, 5, 'Academic planning rule (SpO2 triage monitoring). Not a clinical prescription.'),

        -- 6. Pneumonia
        ('Pneumonia', 'Oxygen Cylinders (Type D)', 15, 'PER_CASE', 0.3, 10, 'Academic planning rule (respiratory support). Not a clinical prescription.'),
        ('Pneumonia', 'Pulse Oximeters (Fingertip)', 10, 'PER_CASE', 0.2, 6, 'Academic planning rule (oxygen monitoring). Not a clinical prescription.'),
        ('Pneumonia', 'Sterile Sputum Collection Containers', 30, 'PER_CASE', 0.6, 15, 'Academic planning rule (diagnostic specimen collection). Not a clinical prescription.'),
        ('Pneumonia', 'N95 Respirator Masks', 75, 'PER_CASE', 1.5, 30, 'Academic planning rule (respiratory PPE). Not a clinical prescription.'),

        -- 7. Tuberculosis
        ('Tuberculosis', 'Sterile Sputum Collection Containers', 75, 'PER_CASE', 1.5, 30, 'Academic planning rule (AFB/molecular sputum sampling). Not a clinical prescription.'),
        ('Tuberculosis', 'TB Cartridge-Based NAAT (CBNAAT) Kits', 50, 'PER_CASE', 1.0, 20, 'Academic planning rule (NTEP/WHO molecular diagnostics). Not a clinical prescription.'),
        ('Tuberculosis', 'N95 Respirator Masks', 150, 'PER_CASE', 3.0, 60, 'Academic planning rule (airborne isolation PPE). Not a clinical prescription.'),

        -- 8. Typhoid
        ('Typhoid', 'Typhoid IgM/Widal Diagnostic Kits', 50, 'PER_CASE', 1.0, 20, 'Academic planning rule (diagnostic screening). Not a clinical prescription.'),
        ('Typhoid', 'Blood Collection & Culture Sets', 40, 'PER_CASE', 0.8, 20, 'Academic planning rule (blood culture collection). Not a clinical prescription.'),
        ('Typhoid', 'IV Fluids (Normal Saline / Ringer Lactate)', 40, 'PER_CASE', 0.8, 25, 'Academic planning rule (supportive hydration). Not a clinical prescription.'),

        -- 9. Cholera (existing ORS + IV Fluids preserved; add stool containers + hand rub)
        ('Cholera', 'Stool Specimen Collection Containers', 25, 'PER_CASE', 0.5, 15, 'Academic planning rule (enteric sampling). Not a clinical prescription.'),
        ('Cholera', 'Alcohol-Based Hand Rub (500ml)', 13, 'PER_CASE', 0.25, 10, 'Academic planning rule (WASH/infection control). Not a clinical prescription.'),

        -- 10. Chickenpox
        ('Chickenpox', 'Isolation PPE Kits', 50, 'PER_CASE', 1.0, 20, 'Academic planning rule (contact/airborne isolation PPE). Not a clinical prescription.'),
        ('Chickenpox', 'VZV (Chickenpox) Diagnostic Swab Kits', 20, 'PER_CASE', 0.4, 12, 'Academic planning rule (lesion specimen collection). Not a clinical prescription.'),
        ('Chickenpox', 'Alcohol-Based Hand Rub (500ml)', 13, 'PER_CASE', 0.25, 10, 'Academic planning rule (infection control). Not a clinical prescription.'),

        -- 11. Measles
        ('Measles', 'Viral Transport Medium (VTM) Swab Kits', 40, 'PER_CASE', 0.8, 20, 'Academic planning rule (diagnostic swab collection). Not a clinical prescription.'),
        ('Measles', 'N95 Respirator Masks', 100, 'PER_CASE', 2.0, 40, 'Academic planning rule (airborne precaution PPE). Not a clinical prescription.'),
        ('Measles', 'Isolation PPE Kits', 40, 'PER_CASE', 0.8, 20, 'Academic planning rule (isolation precautions). Not a clinical prescription.'),

        -- 12. Mumps
        ('Mumps', 'Viral Transport Medium (VTM) Swab Kits', 30, 'PER_CASE', 0.6, 15, 'Academic planning rule (buccal/saliva sampling). Not a clinical prescription.'),
        ('Mumps', 'Surgical Face Masks (3-Ply)', 10, 'PER_CASE', 0.2, 8, 'Academic planning rule (droplet source control). Not a clinical prescription.'),
        ('Mumps', 'Paracetamol 650mg Tablets', 40, 'PER_CASE', 0.8, 20, 'Academic planning rule (supportive symptom care). Not a clinical prescription.'),

        -- 13. Hepatitis
        ('Hepatitis', 'Hepatitis Screening Rapid Test Kits', 50, 'PER_CASE', 1.0, 25, 'Academic planning rule (diagnostic screening). Not a clinical prescription.'),
        ('Hepatitis', 'Blood Collection & Culture Sets', 50, 'PER_CASE', 1.0, 25, 'Academic planning rule (serology blood collection). Not a clinical prescription.'),
        ('Hepatitis', 'Isolation PPE Kits', 25, 'PER_CASE', 0.5, 15, 'Academic planning rule (bloodborne/standard precautions). Not a clinical prescription.'),

        -- 14. Food Poisoning
        ('Food Poisoning', 'Oral Rehydration Salts (ORS)', 150, 'PER_CASE', 3.0, 60, 'Academic planning rule (oral rehydration). Not a clinical prescription.'),
        ('Food Poisoning', 'IV Fluids (Normal Saline / Ringer Lactate)', 50, 'PER_CASE', 1.0, 25, 'Academic planning rule (acute dehydration support). Not a clinical prescription.'),
        ('Food Poisoning', 'Stool Specimen Collection Containers', 25, 'PER_CASE', 0.5, 15, 'Academic planning rule (enteric sampling). Not a clinical prescription.'),
        ('Food Poisoning', 'Alcohol-Based Hand Rub (500ml)', 10, 'PER_CASE', 0.2, 8, 'Academic planning rule (infection control). Not a clinical prescription.'),

        -- 15. Stomach Infection
        ('Stomach Infection', 'Stool Specimen Collection Containers', 30, 'PER_CASE', 0.6, 15, 'Academic planning rule (diagnostic sampling). Not a clinical prescription.'),
        ('Stomach Infection', 'Oral Rehydration Salts (ORS)', 100, 'PER_CASE', 2.0, 40, 'Academic planning rule (supportive rehydration). Not a clinical prescription.'),
        ('Stomach Infection', 'IV Fluids (Normal Saline / Ringer Lactate)', 30, 'PER_CASE', 0.6, 20, 'Academic planning rule (IV hydration support). Not a clinical prescription.'),

        -- 16. Eye Infection
        ('Eye Infection', 'Sterile Eye Swab & Examination Kits', 50, 'PER_CASE', 1.0, 20, 'Academic planning rule (ophthalmic sampling & exam). Not a clinical prescription.'),
        ('Eye Infection', 'Alcohol-Based Hand Rub (500ml)', 10, 'PER_CASE', 0.2, 8, 'Academic planning rule (contact infection control). Not a clinical prescription.'),
        ('Eye Infection', 'Isolation PPE Kits', 15, 'PER_CASE', 0.3, 10, 'Academic planning rule (exam protection). Not a clinical prescription.'),

        -- 17. Ear Infection
        ('Ear Infection', 'Sterile Ear Swab & Otoscope Tip Kits', 50, 'PER_CASE', 1.0, 20, 'Academic planning rule (otologic exam & sampling). Not a clinical prescription.'),
        ('Ear Infection', 'Paracetamol 650mg Tablets', 25, 'PER_CASE', 0.5, 15, 'Academic planning rule (supportive analgesic care). Not a clinical prescription.'),

        -- 18. Sore Throat
        ('Sore Throat', 'Viral Transport Medium (VTM) Swab Kits', 40, 'PER_CASE', 0.8, 20, 'Academic planning rule (throat swab collection). Not a clinical prescription.'),
        ('Sore Throat', 'Surgical Face Masks (3-Ply)', 8, 'PER_CASE', 0.15, 6, 'Academic planning rule (droplet precaution). Not a clinical prescription.'),
        ('Sore Throat', 'Paracetamol 650mg Tablets', 30, 'PER_CASE', 0.6, 15, 'Academic planning rule (supportive care). Not a clinical prescription.'),

        -- 19. Chikungunya
        ('Chikungunya', 'Chikungunya IgM Diagnostic Test Kits', 50, 'PER_CASE', 1.0, 25, 'Academic planning rule (NCVBDC/ICMR serology). Not a clinical prescription.'),
        ('Chikungunya', 'Blood Collection & Culture Sets', 30, 'PER_CASE', 0.6, 15, 'Academic planning rule (blood sampling). Not a clinical prescription.'),
        ('Chikungunya', 'Paracetamol 650mg Tablets', 75, 'PER_CASE', 1.5, 40, 'Academic planning rule (supportive care). Not a clinical prescription.'),

        -- 20. Rabies
        ('Rabies', 'Rabies Vaccine (PEP Vials)', 200, 'PER_CASE', 4.0, 40, 'Academic planning rule (PEP subject to NCDC/WHO national protocol). Not a clinical prescription.'),
        ('Rabies', 'Rabies Immunoglobulin (RIG Vials)', 25, 'PER_CASE', 0.5, 10, 'Academic planning rule (Category III bite protocol per NCDC/WHO). Not a clinical prescription.'),
        ('Rabies', 'Sterile Wound Care & Dressing Kits', 50, 'PER_CASE', 1.0, 20, 'Academic planning rule (bite-wound care consumables). Not a clinical prescription.')
)
INSERT INTO sc_disease_requirements (disease_id, item_id, suggested_quantity, quantity_mode, per_case_factor, min_quantity, planning_note)
SELECT d.disease_id, i.item_id, m.suggested_qty, m.qty_mode, m.per_case_factor, m.min_qty, m.note
FROM mappings m
JOIN sc_diseases d ON d.name = m.disease_name
JOIN sc_inventory_items i ON i.name = m.item_name
ON CONFLICT (disease_id, item_id) DO NOTHING;

-- 4. Verify all 20 diseases have at least one requirement
DO $$
DECLARE
    missing_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO missing_count
    FROM sc_diseases d
    WHERE NOT EXISTS (
        SELECT 1 FROM sc_disease_requirements r WHERE r.disease_id = d.disease_id
    );

    IF missing_count > 0 THEN
        RAISE EXCEPTION 'Migration verification failed: % disease(s) still lack supply requirements.', missing_count;
    END IF;
END $$;

COMMIT;
