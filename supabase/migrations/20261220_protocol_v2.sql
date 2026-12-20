-- =============================================================================
-- RARP Tez Takip - AŞAMA 2 Protokol Şema Migrasyonu (v2)
-- Tarih: 2026-12-20
--
-- ÖNEMLİ:
-- 1) Bu scripti çalıştırmadan ÖNCE Supabase Dashboard -> Database -> Backups
--    (veya Table Editor -> Export CSV / pg_dump) üzerinden yedek alınız!
-- 2) Hiçbir mevcut sütun veya hasta kaydı SİLİNMEZ.
-- 3) Mevcut incontinence_1m/3m/6m/12m alanları otomatik YENİ alanlara taşınmaz;
--    yalnızca eski_incontinence_* sütunlarına kopyalanır.
-- 4) Serbest metin pathology alanı yalnızca kesin eşleşen kayıtlarda
--    pt_stage ve pathology_isup alanlarına ayrıştırılır. Emin olunamayan
--    kayıtlar (örn. pT2c) boş bırakılır ve en alttaki SELECT ile listelenir.
-- =============================================================================

BEGIN;

-- 1) Çalışma bilgileri
ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS study_id text,
  ADD COLUMN IF NOT EXISTS data_period text,
  ADD COLUMN IF NOT EXISTS consent_date text,
  ADD COLUMN IF NOT EXISTS technique text,
  ADD COLUMN IF NOT EXISTS technique_reason text,
  ADD COLUMN IF NOT EXISTS included boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS exclusion_reason text;

-- 2) Preoperatif
ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS height_cm numeric,
  ADD COLUMN IF NOT EXISTS weight_kg numeric,
  ADD COLUMN IF NOT EXISTS asa_score text,
  ADD COLUMN IF NOT EXISTS comorbidity_dm boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS comorbidity_ht boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS comorbidity_cad boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS comorbidity_other text,
  ADD COLUMN IF NOT EXISTS mri_lesion_location text,
  ADD COLUMN IF NOT EXISTS clinical_t_stage text,
  ADD COLUMN IF NOT EXISTS preop_continence boolean;

-- 3) İntraoperatif
ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS nerve_sparing text,
  ADD COLUMN IF NOT EXISTS bladder_neck_sparing boolean,
  ADD COLUMN IF NOT EXISTS intraop_complication boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS intraop_complication_note text,
  ADD COLUMN IF NOT EXISTS conversion_to_open boolean DEFAULT false;

-- 4) Postoperatif
ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS hospital_stay_days integer,
  ADD COLUMN IF NOT EXISTS catheter_removal_date text,
  ADD COLUMN IF NOT EXISTS catheter_duration_days integer,
  ADD COLUMN IF NOT EXISTS drain_duration_days integer,
  ADD COLUMN IF NOT EXISTS postop_complication boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS clavien_dindo text DEFAULT 'Yok',
  ADD COLUMN IF NOT EXISTS anastomotic_leak boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS anastomotic_stricture boolean DEFAULT false;

-- 5) Patoloji (1. ay kontrolünde girilir)
ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS pt_stage text,
  ADD COLUMN IF NOT EXISTS pathology_isup integer,
  ADD COLUMN IF NOT EXISTS psm_locations text[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS extraprostatic_extension boolean,
  ADD COLUMN IF NOT EXISTS seminal_vesicle_invasion boolean,
  ADD COLUMN IF NOT EXISTS pn_stage text,
  ADD COLUMN IF NOT EXISTS lymph_nodes_removed integer;

-- 6) Takip vizitleri: kateter, 3m, 6m, 12m
ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS visit_date_cath text,
  ADD COLUMN IF NOT EXISTS visit_mode_cath text,
  ADD COLUMN IF NOT EXISTS pad_cath integer,
  ADD COLUMN IF NOT EXISTS visit_date_3m text,
  ADD COLUMN IF NOT EXISTS visit_mode_3m text,
  ADD COLUMN IF NOT EXISTS pad_3m integer,
  ADD COLUMN IF NOT EXISTS iciq_3m integer,
  ADD COLUMN IF NOT EXISTS pde5_3m boolean,
  ADD COLUMN IF NOT EXISTS psa_3m numeric,
  ADD COLUMN IF NOT EXISTS visit_date_6m text,
  ADD COLUMN IF NOT EXISTS visit_mode_6m text,
  ADD COLUMN IF NOT EXISTS pad_6m integer,
  ADD COLUMN IF NOT EXISTS iciq_6m integer,
  ADD COLUMN IF NOT EXISTS pde5_6m boolean,
  ADD COLUMN IF NOT EXISTS psa_6m numeric,
  ADD COLUMN IF NOT EXISTS visit_date_12m text,
  ADD COLUMN IF NOT EXISTS visit_mode_12m text,
  ADD COLUMN IF NOT EXISTS pad_12m integer,
  ADD COLUMN IF NOT EXISTS iciq_12m integer,
  ADD COLUMN IF NOT EXISTS pde5_12m boolean,
  ADD COLUMN IF NOT EXISTS psa_12m numeric,
  ADD COLUMN IF NOT EXISTS first_dry_date text;

-- 7) Onkolojik takip
ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS bcr boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS bcr_date text,
  ADD COLUMN IF NOT EXISTS last_followup_date text;

-- 8) Eski inkontinans alanları (salt okunur arşiv - yeni pad/iciq alanlarına TAŞINMAZ)
ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS eski_incontinence_1m text,
  ADD COLUMN IF NOT EXISTS eski_incontinence_3m text,
  ADD COLUMN IF NOT EXISTS eski_incontinence_6m text,
  ADD COLUMN IF NOT EXISTS eski_incontinence_12m text;

-- 9) Mevcut kayıtların güvenli ve kayıpsız doldurulması
--    (a) technique <- group_name
UPDATE public.patients
SET technique = group_name
WHERE technique IS NULL AND group_name IN ('HOOD', 'STANDART');

--    (b) included <- true (boşsa)
UPDATE public.patients
SET included = true
WHERE included IS NULL;

--    (c) Eski inkontinans değerlerini arşiv sütunlarına kopyala
UPDATE public.patients
SET
  eski_incontinence_1m  = COALESCE(eski_incontinence_1m, NULLIF(trim(incontinence_1m), '')),
  eski_incontinence_3m  = COALESCE(eski_incontinence_3m, NULLIF(trim(incontinence_3m), '')),
  eski_incontinence_6m  = COALESCE(eski_incontinence_6m, NULLIF(trim(incontinence_6m), '')),
  eski_incontinence_12m = COALESCE(eski_incontinence_12m, NULLIF(trim(incontinence_12m), ''));

--    (d) D'Amico eski sayısal kodlarını metne normalize et
UPDATE public.patients
SET damico = CASE trim(damico)
  WHEN '1' THEN 'Düşük'
  WHEN '2' THEN 'Orta'
  WHEN '3' THEN 'Yüksek'
  ELSE damico
END
WHERE trim(COALESCE(damico, '')) IN ('1', '2', '3');

--    (e) Cerrahi sınır değerlerini normalize et ('0'/'Negatif (-)' -> 'Negatif', '1'/'Pozitif (+)' -> 'Pozitif')
UPDATE public.patients
SET surgical_margin = CASE
  WHEN trim(surgical_margin) IN ('0', 'Negatif (-)', 'Negatif') THEN 'Negatif'
  WHEN trim(surgical_margin) IN ('1', 'Pozitif (+)', 'Pozitif') THEN 'Pozitif'
  ELSE surgical_margin
END
WHERE surgical_margin IS NOT NULL AND trim(surgical_margin) <> '';

--    (f) Adjuvan tedavi 'RT + ADT' -> 'RT+ADT'
UPDATE public.patients
SET adjuvant_treatment = 'RT+ADT'
WHERE trim(COALESCE(adjuvant_treatment, '')) = 'RT + ADT';

--    (g) Kesin eşleşen pathology -> pt_stage (SADECE pT2, pT3a, pT3b, pT4; pT2c vb. alt evreler BOŞ bırakılır)
UPDATE public.patients
SET pt_stage = CASE
  WHEN pathology ~* '\mpT2\M' AND pathology !~* '\mpT2[abc]' THEN 'pT2'
  WHEN pathology ~* '\mpT3a\M' THEN 'pT3a'
  WHEN pathology ~* '\mpT3b\M' THEN 'pT3b'
  WHEN pathology ~* '\mpT4\M' THEN 'pT4'
  ELSE NULL
END
WHERE pt_stage IS NULL AND pathology IS NOT NULL AND trim(pathology) <> '';

--    (h) Kesin eşleşen pathology -> pathology_isup (1-5)
UPDATE public.patients
SET pathology_isup = (regexp_match(pathology, 'ISUP\s*(?:Grade|G)?\s*([1-5])\M', 'i'))[1]::integer
WHERE pathology_isup IS NULL
  AND pathology IS NOT NULL
  AND pathology ~* 'ISUP\s*(?:Grade|G)?\s*([1-5])\M';

--    (i) Mevcut kayıtlara otomatik study_id ata (boş olanlara RARP-001, RARP-002...)
WITH numbered AS (
  SELECT id, row_number() OVER (ORDER BY created_at ASC, id ASC) AS rn
  FROM public.patients
  WHERE study_id IS NULL OR trim(study_id) = ''
)
UPDATE public.patients p
SET study_id = 'RARP-' || lpad(n.rn::text, 3, '0')
FROM numbered n
WHERE p.id = n.id;

--    (j) Eski serbest metin komorbiditeleri onay kutularına yansıt (eski metin korunur)
UPDATE public.patients
SET
  comorbidity_dm = COALESCE(comorbidity_dm, false) OR (comorbidity ~* '\mDM\M' OR comorbidity ~* 'diyabet'),
  comorbidity_ht = COALESCE(comorbidity_ht, false) OR (comorbidity ~* '\mHT\M' OR comorbidity ~* 'hipertansiyon'),
  comorbidity_cad = COALESCE(comorbidity_cad, false) OR (comorbidity ~* '\mKAH\M' OR comorbidity ~* 'koroner')
WHERE comorbidity IS NOT NULL AND trim(comorbidity) <> '';

-- 10) Sayısal skor aralıkları için CHECK kısıtları (yalnızca geçerli/NULL değerlere izin ver)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'patients_pad_cath_range') THEN
    ALTER TABLE public.patients ADD CONSTRAINT patients_pad_cath_range CHECK (pad_cath IS NULL OR (pad_cath >= 0 AND pad_cath <= 10));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'patients_pad_3m_range') THEN
    ALTER TABLE public.patients ADD CONSTRAINT patients_pad_3m_range CHECK (pad_3m IS NULL OR (pad_3m >= 0 AND pad_3m <= 10));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'patients_pad_6m_range') THEN
    ALTER TABLE public.patients ADD CONSTRAINT patients_pad_6m_range CHECK (pad_6m IS NULL OR (pad_6m >= 0 AND pad_6m <= 10));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'patients_pad_12m_range') THEN
    ALTER TABLE public.patients ADD CONSTRAINT patients_pad_12m_range CHECK (pad_12m IS NULL OR (pad_12m >= 0 AND pad_12m <= 10));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'patients_iciq_3m_range') THEN
    ALTER TABLE public.patients ADD CONSTRAINT patients_iciq_3m_range CHECK (iciq_3m IS NULL OR (iciq_3m >= 0 AND iciq_3m <= 21));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'patients_iciq_6m_range') THEN
    ALTER TABLE public.patients ADD CONSTRAINT patients_iciq_6m_range CHECK (iciq_6m IS NULL OR (iciq_6m >= 0 AND iciq_6m <= 21));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'patients_iciq_12m_range') THEN
    ALTER TABLE public.patients ADD CONSTRAINT patients_iciq_12m_range CHECK (iciq_12m IS NULL OR (iciq_12m >= 0 AND iciq_12m <= 21));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'patients_ipss_range') THEN
    ALTER TABLE public.patients ADD CONSTRAINT patients_ipss_range CHECK (
      (ipss_preop IS NULL OR (ipss_preop >= 0 AND ipss_preop <= 35)) AND
      (ipss_3m IS NULL OR (ipss_3m >= 0 AND ipss_3m <= 35)) AND
      (ipss_6m IS NULL OR (ipss_6m >= 0 AND ipss_6m <= 35)) AND
      (ipss_12m IS NULL OR (ipss_12m >= 0 AND ipss_12m <= 35))
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'patients_iief_range') THEN
    ALTER TABLE public.patients ADD CONSTRAINT patients_iief_range CHECK (
      (iief_preop IS NULL OR (iief_preop >= 5 AND iief_preop <= 25)) AND
      (iief_3m IS NULL OR (iief_3m >= 5 AND iief_3m <= 25)) AND
      (iief_6m IS NULL OR (iief_6m >= 5 AND iief_6m <= 25)) AND
      (iief_12m IS NULL OR (iief_12m >= 5 AND iief_12m <= 25))
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'patients_pathology_isup_range') THEN
    ALTER TABLE public.patients ADD CONSTRAINT patients_pathology_isup_range CHECK (pathology_isup IS NULL OR (pathology_isup >= 1 AND pathology_isup <= 5));
  END IF;
END $$;

COMMIT;

-- İnceleme sorgusu: Patoloji metni dolu olup pt_stage veya pathology_isup boş kalan kayıtlar
SELECT id, study_id, pathology, pt_stage, pathology_isup, surgical_margin
FROM public.patients
WHERE pathology IS NOT NULL AND trim(pathology) <> ''
  AND (pt_stage IS NULL OR pathology_isup IS NULL)
ORDER BY study_id;
