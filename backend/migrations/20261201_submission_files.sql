-- Yalnızca mevcut submissions tablosuna nullable alanlar ve benzersizlik kısıtı ekler.
-- Satır silmez, mevcut teslim/inceleme içeriklerini güncellemez.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.submissions IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM public.submissions
        GROUP BY task_id, version HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'Yinelenen teslim surumleri var. Hicbir kayit silinmedi; guncelleme durduruldu.';
    END IF;
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'submissions'
          AND column_name IN ('file_name', 'file_path')
          AND data_type NOT IN ('text', 'character varying')
    ) THEN
        RAISE EXCEPTION 'Dosya alanlarinin tipi beklenenden farkli; guncelleme durduruldu.';
    END IF;
END $$;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS file_name VARCHAR;
ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS file_path VARCHAR;
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.submissions'::regclass AND contype = 'u'
          AND pg_get_constraintdef(oid) = 'UNIQUE (task_id, version)'
    ) THEN
        ALTER TABLE public.submissions
            ADD CONSTRAINT uq_submission_task_version UNIQUE (task_id, version);
    END IF;
END $$;
COMMIT;
