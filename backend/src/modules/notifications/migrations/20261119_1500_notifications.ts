import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`CREATE TABLE notifications.template (
      event_type text PRIMARY KEY,
      description text NOT NULL,
      title_tpl text NOT NULL,
      body_tpl text NOT NULL,
      email_subject_tpl text,
      email_body_tpl text,
      mandatory boolean NOT NULL DEFAULT false,
      channels text[] NOT NULL DEFAULT '{in_app,email}',
      -- recipient rule: { "roles": ["HAMU"], "scope": "department"|"county" } or resolved by the caller
      recipients_rule jsonb NOT NULL DEFAULT '{}'::jsonb
    )`);
  await knex.raw(`CREATE TABLE notifications.notification (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL,
      event_type text NOT NULL,
      title text NOT NULL,
      body text NOT NULL,
      link text,
      data jsonb NOT NULL DEFAULT '{}'::jsonb,
      dedupe_key text,
      read_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
  await knex.raw(`CREATE INDEX notification_user_idx ON notifications.notification (user_id, created_at DESC)`);
  await knex.raw(`CREATE INDEX notification_unread_idx ON notifications.notification (user_id) WHERE read_at IS NULL`);
  await knex.raw(`CREATE UNIQUE INDEX notification_dedupe_uniq ON notifications.notification (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL`);
  await knex.raw(`CREATE TABLE notifications.preference (
      user_id uuid NOT NULL,
      event_type text NOT NULL,
      in_app boolean NOT NULL DEFAULT true,
      email boolean NOT NULL DEFAULT true,
      PRIMARY KEY (user_id, event_type)
    )`);
  await knex.raw(`CREATE TABLE notifications.email_log (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid,
      to_address text NOT NULL,
      subject text NOT NULL,
      body_text text NOT NULL DEFAULT '',
      body_html text,
      attempts int NOT NULL DEFAULT 0,
      status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','failed')),
      error text,
      created_at timestamptz NOT NULL DEFAULT now(),
      sent_at timestamptz
    )`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP TABLE IF EXISTS notifications.email_log, notifications.preference, notifications.notification, notifications.template CASCADE');
}
