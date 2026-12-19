BEGIN;

ALTER TABLE public.notes ADD COLUMN IF NOT EXISTS updated_at timestamptz;

CREATE OR REPLACE FUNCTION public.stamp_notes_content_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := statement_timestamp();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notes_stamp_content_change ON public.notes;
CREATE TRIGGER notes_stamp_content_change
BEFORE UPDATE ON public.notes
FOR EACH ROW WHEN (OLD.content IS DISTINCT FROM NEW.content)
EXECUTE FUNCTION public.stamp_notes_content_change();

COMMIT;
