-- Otomatik sıralı Study ID (RARP-001, RARP-002, ...)
CREATE SEQUENCE IF NOT EXISTS public.patients_study_id_seq;

SELECT setval(
  'public.patients_study_id_seq',
  GREATEST(
    COALESCE((SELECT max((regexp_match(study_id, '^RARP-(\d+)$'))[1]::integer) FROM public.patients), 0),
    1
  ),
  true
);

CREATE OR REPLACE FUNCTION public.assign_next_study_id()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  next_num bigint;
  candidate text;
BEGIN
  IF NEW.study_id IS NULL OR trim(NEW.study_id) = '' THEN
    LOOP
      next_num := nextval('public.patients_study_id_seq');
      candidate := 'RARP-' || lpad(next_num::text, 3, '0');
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.patients WHERE study_id = candidate);
    END LOOP;
    NEW.study_id := candidate;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assign_next_study_id ON public.patients;
CREATE TRIGGER trg_assign_next_study_id
  BEFORE INSERT ON public.patients
  FOR EACH ROW
  EXECUTE FUNCTION public.assign_next_study_id();
