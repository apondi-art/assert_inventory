import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`CREATE TABLE iam.users (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      email citext NOT NULL UNIQUE,
      password_hash text,
      full_name text NOT NULL,
      phone text,
      personal_no text,
      job_title text,
      home_unit_id uuid REFERENCES core.org_unit(id),
      status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','locked','deactivated')),
      must_change_password boolean NOT NULL DEFAULT true,
      failed_attempts int NOT NULL DEFAULT 0,
      locked_until timestamptz,
      mfa_enabled boolean NOT NULL DEFAULT false,
      mfa_secret_enc text,
      mfa_recovery_hashes jsonb NOT NULL DEFAULT '[]'::jsonb,
      last_login_at timestamptz,
      password_changed_at timestamptz,
      deactivated_at timestamptz,
      deactivated_reason text,
      is_break_glass boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now(),
      created_by uuid,
      updated_at timestamptz NOT NULL DEFAULT now(),
      updated_by uuid,
      row_version int NOT NULL DEFAULT 1
    )`);
  await knex.raw('CREATE INDEX users_name_trgm ON iam.users USING gin (full_name gin_trgm_ops)');
  await knex.raw('CREATE INDEX users_status_idx ON iam.users (status)');
  await knex.raw(`CREATE TRIGGER users_touch BEFORE UPDATE ON iam.users FOR EACH ROW EXECUTE FUNCTION touch_updated_at()`);

  await knex.raw(`CREATE TABLE iam.password_history (
      id bigserial PRIMARY KEY,
      user_id uuid NOT NULL REFERENCES iam.users(id),
      password_hash text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
  await knex.raw('CREATE INDEX password_history_user_idx ON iam.password_history (user_id, id DESC)');

  await knex.raw(`CREATE TABLE iam.sessions (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES iam.users(id),
      token_hash text NOT NULL UNIQUE,
      created_at timestamptz NOT NULL DEFAULT now(),
      last_seen_at timestamptz NOT NULL DEFAULT now(),
      expires_at timestamptz NOT NULL,
      ip text,
      user_agent text,
      device_id text,
      mfa_verified boolean NOT NULL DEFAULT false,
      mfa_verified_at timestamptz,
      step_up_until timestamptz,
      revoked_at timestamptz,
      revoked_reason text
    )`);
  await knex.raw('CREATE INDEX sessions_user_idx ON iam.sessions (user_id) WHERE revoked_at IS NULL');

  await knex.raw(`CREATE TABLE iam.known_devices (
      user_id uuid NOT NULL REFERENCES iam.users(id),
      fingerprint text NOT NULL,
      first_seen_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, fingerprint)
    )`);

  await knex.raw(`CREATE TABLE iam.roles (
      code text PRIMARY KEY,
      name text NOT NULL,
      short_name text NOT NULL,
      default_scope text NOT NULL CHECK (default_scope IN ('county','department','store','own','none')),
      scope_text text NOT NULL,
      description text NOT NULL,
      active boolean NOT NULL DEFAULT true
    )`);
  await knex.raw(`CREATE TABLE iam.permissions (
      key text PRIMARY KEY,
      module text NOT NULL,
      object text NOT NULL,
      action text NOT NULL,
      statutory boolean NOT NULL DEFAULT false,
      description text
    )`);
  await knex.raw(`CREATE TABLE iam.role_permissions (
      role_code text NOT NULL REFERENCES iam.roles(code),
      permission_key text NOT NULL REFERENCES iam.permissions(key),
      granted_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (role_code, permission_key)
    )`);
  await knex.raw(`CREATE TABLE iam.user_roles (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES iam.users(id),
      role_code text NOT NULL REFERENCES iam.roles(code),
      scope_type text NOT NULL CHECK (scope_type IN ('county','department','store','own','none')),
      scope_ids uuid[] NOT NULL DEFAULT '{}',
      valid_from date NOT NULL DEFAULT current_date,
      valid_to date,
      granted_by uuid,
      granted_at timestamptz NOT NULL DEFAULT now(),
      revoked_at timestamptz,
      revoked_by uuid
    )`);
  await knex.raw('CREATE INDEX user_roles_user_idx ON iam.user_roles (user_id) WHERE revoked_at IS NULL');
  await knex.raw(`CREATE UNIQUE INDEX user_roles_active_uniq ON iam.user_roles (user_id, role_code, scope_type, scope_ids) WHERE revoked_at IS NULL`);

  // Statutory permission keys that are assigned to a named user, never via the role matrix to HAMU.
  await knex.raw(`CREATE TABLE iam.user_permission_grants (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES iam.users(id),
      permission_key text NOT NULL REFERENCES iam.permissions(key),
      scope_type text NOT NULL DEFAULT 'county',
      scope_ids uuid[] NOT NULL DEFAULT '{}',
      legal_basis text NOT NULL,
      granted_by uuid NOT NULL,
      granted_at timestamptz NOT NULL DEFAULT now(),
      revoked_at timestamptz
    )`);

  await knex.raw(`CREATE TABLE iam.matrix_changes (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      requested_by uuid NOT NULL REFERENCES iam.users(id),
      changes jsonb NOT NULL,
      reason text NOT NULL,
      status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','withdrawn')),
      reviewed_by uuid REFERENCES iam.users(id),
      reviewed_at timestamptz,
      review_comment text,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);

  await knex.raw(`CREATE TABLE iam.delegations (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      from_user_id uuid NOT NULL REFERENCES iam.users(id),
      to_user_id uuid NOT NULL REFERENCES iam.users(id),
      role_code text NOT NULL REFERENCES iam.roles(code),
      starts_at timestamptz NOT NULL,
      ends_at timestamptz NOT NULL,
      reason text NOT NULL,
      status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','revoked')),
      approved_by uuid REFERENCES iam.users(id),
      approved_at timestamptz,
      created_by uuid NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      CHECK (ends_at > starts_at),
      CHECK (from_user_id <> to_user_id)
    )`);

  await knex.raw(`CREATE TABLE iam.invitations (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES iam.users(id),
      token_hash text NOT NULL UNIQUE,
      expires_at timestamptz NOT NULL,
      used_at timestamptz,
      created_by uuid,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
  await knex.raw(`CREATE TABLE iam.password_resets (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES iam.users(id),
      token_hash text NOT NULL UNIQUE,
      expires_at timestamptz NOT NULL,
      used_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);

  // Department requests an account; HAMU approves; user is created and invited.
  await knex.raw(`CREATE TABLE iam.account_requests (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      requested_by uuid NOT NULL REFERENCES iam.users(id),
      email citext NOT NULL,
      full_name text NOT NULL,
      phone text,
      personal_no text,
      job_title text,
      unit_id uuid REFERENCES core.org_unit(id),
      requested_roles jsonb NOT NULL DEFAULT '[]'::jsonb,
      justification text NOT NULL,
      status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
      reviewed_by uuid REFERENCES iam.users(id),
      reviewed_at timestamptz,
      review_comment text,
      created_user_id uuid REFERENCES iam.users(id),
      created_at timestamptz NOT NULL DEFAULT now()
    )`);

  // Quarterly access review: each DACO confirms their users, HAMU confirms county roles.
  await knex.raw(`CREATE TABLE iam.access_reviews (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      quarter text NOT NULL,
      reviewer_id uuid NOT NULL REFERENCES iam.users(id),
      user_id uuid NOT NULL REFERENCES iam.users(id),
      decision text CHECK (decision IN ('keep','revoke')),
      comment text,
      decided_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (quarter, reviewer_id, user_id)
    )`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`DROP TABLE IF EXISTS iam.access_reviews, iam.account_requests, iam.password_resets, iam.invitations,
    iam.delegations, iam.matrix_changes, iam.user_permission_grants, iam.user_roles, iam.role_permissions,
    iam.permissions, iam.roles, iam.known_devices, iam.sessions, iam.password_history, iam.users CASCADE`);
}
