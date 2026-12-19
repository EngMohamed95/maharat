-- @prisma/adapter-pg sends DateTime values without an offset and reads them back ignoring the
-- session offset, so on a database whose TimeZone is not UTC every timestamp it stores is shifted
-- by that zone's offset (and SQL now(), CHECKs and raw queries disagree with the app).
-- Make the database default to UTC and convert values already written under the old zone.
-- On a database that is already UTC this migration does nothing.
DO $$
DECLARE
  zone text := current_setting('TimeZone');
  col record;
  con record;
  saved_defs text[] := '{}';
  saved_tables text[] := '{}';
  saved_names text[] := '{}';
  i int;
BEGIN
  IF upper(zone) IN ('UTC', 'ETC/UTC', 'GMT', 'ETC/GMT', 'Z', 'UCT', 'ZULU', 'UNIVERSAL') THEN
    RETURN;
  END IF;

  EXECUTE format('ALTER DATABASE %I SET timezone TO %L', current_database(), 'UTC');

  -- Exclusion constraints are checked row by row, so shifting rows one at a time could collide
  -- transiently: drop them for the update and recreate them unchanged afterwards.
  FOR con IN
    SELECT c.conname, c.conrelid::regclass::text AS tbl, pg_get_constraintdef(c.oid) AS def
    FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace
    WHERE c.contype = 'x' AND n.nspname = 'public'
  LOOP
    saved_names := saved_names || con.conname;
    saved_tables := saved_tables || con.tbl;
    saved_defs := saved_defs || con.def;
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', con.tbl, con.conname);
  END LOOP;

  -- The value the app meant is the stored instant's wall-clock time in the old zone, read as UTC.
  -- One UPDATE per table, so CHECKs comparing two timestamp columns see both converted.
  FOR col IN
    SELECT table_name,
           string_agg(format('%1$I = (%1$I AT TIME ZONE %2$L) AT TIME ZONE %3$L', column_name, zone, 'UTC'), ', ') AS sets
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND data_type = 'timestamp with time zone'
      AND table_name <> '_prisma_migrations'
    GROUP BY table_name
  LOOP
    EXECUTE format('UPDATE %I SET %s', col.table_name, col.sets);
  END LOOP;

  FOR i IN 1 .. coalesce(array_length(saved_names, 1), 0) LOOP
    EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I %s', saved_tables[i], saved_names[i], saved_defs[i]);
  END LOOP;
END $$;
