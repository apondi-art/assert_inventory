import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`CREATE SEQUENCE audit.event_seq`);
  await knex.raw(`CREATE TABLE audit.audit_event (
      id uuid NOT NULL DEFAULT gen_random_uuid(),
      seq bigint NOT NULL DEFAULT nextval('audit.event_seq'),
      occurred_at timestamptz NOT NULL DEFAULT now(),
      stream smallint NOT NULL,
      user_id uuid,
      acting_for_user_id uuid,
      role_used text,
      ip text,
      user_agent text,
      session_id uuid,
      action text NOT NULL,
      object_type text,
      object_id text,
      document_no text,
      department_id uuid,
      before jsonb,
      after jsonb,
      reason text,
      request_id text,
      prev_hash text NOT NULL,
      hash text NOT NULL,
      PRIMARY KEY (id, occurred_at)
    ) PARTITION BY RANGE (occurred_at)`);
  await knex.raw(`CREATE TABLE audit.audit_event_default PARTITION OF audit.audit_event DEFAULT`);
  await knex.raw(`CREATE INDEX audit_event_object_idx ON audit.audit_event (object_type, object_id, occurred_at DESC)`);
  await knex.raw(`CREATE INDEX audit_event_user_idx ON audit.audit_event (user_id, occurred_at DESC)`);
  await knex.raw(`CREATE INDEX audit_event_action_idx ON audit.audit_event (action, occurred_at DESC)`);
  await knex.raw(`CREATE INDEX audit_event_stream_idx ON audit.audit_event (stream, seq)`);
  await knex.raw(`CREATE INDEX audit_event_dept_idx ON audit.audit_event (department_id, occurred_at DESC)`);
  await knex.raw(`CREATE TRIGGER audit_event_no_update BEFORE UPDATE OR DELETE ON audit.audit_event
                  FOR EACH ROW EXECUTE FUNCTION guard_insert_only()`);

  // Monthly partitions. Called by the worker (and at startup) to keep a few months ahead.
  await knex.raw(`CREATE OR REPLACE FUNCTION audit.ensure_partitions(months_ahead int DEFAULT 3) RETURNS int LANGUAGE plpgsql AS $$
    DECLARE m date; made int := 0; name text;
    BEGIN
      FOR i IN 0..months_ahead LOOP
        m := date_trunc('month', now() + make_interval(months => i))::date;
        name := format('audit_event_%s', to_char(m, 'YYYY_MM'));
        IF to_regclass('audit.' || name) IS NULL THEN
          BEGIN
            EXECUTE format('CREATE TABLE audit.%I PARTITION OF audit.audit_event FOR VALUES FROM (%L) TO (%L)',
                           name, m, (m + interval '1 month')::date);
            made := made + 1;
          EXCEPTION WHEN OTHERS THEN
            -- rows for this month already sit in the default partition; leave it there
            RAISE NOTICE 'partition % not created: %', name, SQLERRM;
          END;
        END IF;
      END LOOP;
      RETURN made;
    END $$`);
  await knex.raw(`SELECT audit.ensure_partitions(3)`);
  await knex.raw(`GRANT INSERT, SELECT ON audit.audit_event TO iamrs_app`);
  await knex.raw(`GRANT USAGE ON SEQUENCE audit.event_seq TO iamrs_app`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP TABLE IF EXISTS audit.audit_event CASCADE');
  await knex.raw('DROP SEQUENCE IF EXISTS audit.event_seq');
  await knex.raw('DROP FUNCTION IF EXISTS audit.ensure_partitions(int)');
}
