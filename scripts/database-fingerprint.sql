-- Read-only content fingerprint, including unpublished and private tables.
SET TIME ZONE 'UTC';
SELECT format('SELECT %L AS table_name, count(*) AS rows, md5(coalesce(string_agg(row_to_json(t)::text, E''\n'' ORDER BY row_to_json(t)::text), '''')) AS fingerprint FROM public.%I t;', tablename, tablename)
FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename
\gexec
