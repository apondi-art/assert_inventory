import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`CREATE TABLE workflow.document_type (
      code text PRIMARY KEY,
      name text NOT NULL,
      module text NOT NULL,
      permission_prefix text NOT NULL
    )`);

  await knex.raw(`CREATE TABLE workflow.route (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      document_type text NOT NULL REFERENCES workflow.document_type(code),
      version int NOT NULL,
      name text NOT NULL,
      -- conditions: { "asset_class": ["MV"], "department": ["<uuid>"], "amount_gte": "100000", "amount_lt": "..." }
      conditions jsonb NOT NULL DEFAULT '{}'::jsonb,
      active_from timestamptz NOT NULL DEFAULT now(),
      active_to timestamptz,
      is_active boolean NOT NULL DEFAULT true,
      created_by uuid,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (document_type, name, version)
    )`);
  await knex.raw(`CREATE TABLE workflow.step (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      route_id uuid NOT NULL REFERENCES workflow.route(id) ON DELETE CASCADE,
      seq int NOT NULL,
      name text NOT NULL,
      action_kind text NOT NULL DEFAULT 'approve' CHECK (action_kind IN ('approve','endorse','accept','validate','statutory_approve')),
      approver_roles text[] NOT NULL,
      -- who qualifies within the role: initiator_department | receiving_department | county | named_user | unit
      scope_rule text NOT NULL DEFAULT 'county' CHECK (scope_rule IN ('initiator_department','receiving_department','county','named_user')),
      named_user_id uuid,
      parallel_group int,
      sla_hours int NOT NULL DEFAULT 48,
      can_return boolean NOT NULL DEFAULT true,
      can_edit boolean NOT NULL DEFAULT false,
      esign_required boolean NOT NULL DEFAULT true,
      UNIQUE (route_id, seq, name)
    )`);

  await knex.raw(`CREATE TABLE workflow.instance (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      document_type text NOT NULL REFERENCES workflow.document_type(code),
      document_id uuid NOT NULL,
      document_no text,
      route_id uuid NOT NULL REFERENCES workflow.route(id),
      route_version int NOT NULL,
      state text NOT NULL CHECK (state IN ('in_approval','approved','posted','returned','rejected','cancelled','reversed','exception')),
      current_seq int,
      initiator_id uuid NOT NULL,
      department_id uuid,
      receiving_department_id uuid,
      amount numeric(18,2),
      title text,
      snapshot jsonb,
      post_error text,
      started_at timestamptz NOT NULL DEFAULT now(),
      finished_at timestamptz,
      sla_paused_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      row_version int NOT NULL DEFAULT 1
    )`);
  // One live instance per document; earlier cycles (returned, resubmitted) stay as history.
  await knex.raw(`CREATE UNIQUE INDEX workflow_instance_live_uniq ON workflow.instance (document_type, document_id)
                  WHERE state IN ('in_approval','approved','exception')`);
  await knex.raw(`CREATE INDEX workflow_instance_doc_idx ON workflow.instance (document_type, document_id)`);
  await knex.raw(`CREATE INDEX workflow_instance_state_idx ON workflow.instance (state, started_at)`);
  await knex.raw(`CREATE INDEX workflow_instance_dept_idx ON workflow.instance (department_id)`);

  // Approvers are resolved when a step opens and stored here (inbox + SLA clock).
  await knex.raw(`CREATE TABLE workflow.pending_step (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      instance_id uuid NOT NULL REFERENCES workflow.instance(id) ON DELETE CASCADE,
      step_id uuid NOT NULL REFERENCES workflow.step(id),
      seq int NOT NULL,
      eligible_user_ids uuid[] NOT NULL,
      opened_at timestamptz NOT NULL DEFAULT now(),
      due_at timestamptz NOT NULL,
      paused_seconds int NOT NULL DEFAULT 0,
      reminded_50_at timestamptz,
      reminded_100_at timestamptz,
      escalated_at timestamptz,
      completed_at timestamptz,
      UNIQUE (instance_id, step_id)
    )`);
  await knex.raw(`CREATE INDEX pending_step_eligible_idx ON workflow.pending_step USING gin (eligible_user_ids) WHERE completed_at IS NULL`);
  await knex.raw(`CREATE INDEX pending_step_open_idx ON workflow.pending_step (due_at) WHERE completed_at IS NULL`);

  await knex.raw(`CREATE TABLE workflow.action (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      seq_no bigserial,
      instance_id uuid NOT NULL REFERENCES workflow.instance(id),
      step_id uuid REFERENCES workflow.step(id),
      seq int,
      user_id uuid NOT NULL,
      acting_for_user_id uuid,
      action text NOT NULL CHECK (action IN ('submit','approve','reject','return','request_info','provide_info','recall','cancel','post','post_failed','reverse','escalate','resolve_exception')),
      comment text,
      signature_hash text,
      ip text,
      device text,
      created_at timestamptz NOT NULL DEFAULT clock_timestamp()
    )`);
  await knex.raw(`CREATE INDEX workflow_action_instance_idx ON workflow.action (instance_id, seq_no)`);
  await knex.raw(`CREATE TRIGGER workflow_action_no_update BEFORE UPDATE OR DELETE ON workflow.action FOR EACH ROW EXECUTE FUNCTION guard_insert_only()`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP TABLE IF EXISTS workflow.action, workflow.pending_step, workflow.instance, workflow.step, workflow.route, workflow.document_type CASCADE');
}
