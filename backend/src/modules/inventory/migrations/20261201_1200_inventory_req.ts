import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // ── Requisition header ─────────────────────────────────────────────────────
  // DSK raises, MSK approves. After approval (posted) MSK issues stock against it.
  await knex.raw(`
    CREATE TABLE inventory.requisition (
      id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      doc_no              text UNIQUE,              -- assigned on posting: REQ/DEPT/FY/000001
      store_id            uuid NOT NULL REFERENCES inventory.store(id),
      requesting_dept_id  uuid REFERENCES core.org_unit(id),
      purpose             text,                     -- why the stock is needed
      required_by         date,                     -- when the department needs it
      notes               text,
      state               text NOT NULL DEFAULT 'draft'
                          CHECK (state IN ('draft','submitted','in_approval','open','partial','fulfilled','cancelled','returned','rejected')),
      -- open = approved, stock can now be issued
      -- partial = some lines issued, some still outstanding
      -- fulfilled = all lines fully issued
      workflow_instance_id uuid,
      post_error          text,
      created_at          timestamptz NOT NULL DEFAULT now(),
      created_by          uuid,
      updated_at          timestamptz NOT NULL DEFAULT now(),
      updated_by          uuid,
      row_version         int NOT NULL DEFAULT 1
    )
  `);

  await knex.raw(`CREATE INDEX ON inventory.requisition(store_id)`);
  await knex.raw(`CREATE INDEX ON inventory.requisition(state)`);
  await knex.raw(`CREATE INDEX ON inventory.requisition(requesting_dept_id)`);

  // ── Requisition lines ──────────────────────────────────────────────────────
  await knex.raw(`
    CREATE TABLE inventory.requisition_line (
      id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      requisition_id  uuid NOT NULL REFERENCES inventory.requisition(id) ON DELETE CASCADE,
      variant_id      uuid NOT NULL REFERENCES inventory.item_variant(id),
      qty_requested   numeric(18,3) NOT NULL CHECK (qty_requested > 0),
      qty_issued      numeric(18,3) NOT NULL DEFAULT 0 CHECK (qty_issued >= 0),
      -- qty_balance is derived: qty_requested - qty_issued (not stored to avoid drift)
      notes           text,
      UNIQUE (requisition_id, variant_id)
    )
  `);

  await knex.raw(`CREATE INDEX ON inventory.requisition_line(requisition_id)`);
  await knex.raw(`CREATE INDEX ON inventory.requisition_line(variant_id)`);

  // ── Issue note header ──────────────────────────────────────────────────────
  // MSK creates one or more ISS notes against an approved REQ.
  // Each ISS is posted immediately — no separate approval workflow.
  await knex.raw(`
    CREATE TABLE inventory.issue (
      id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      doc_no          text UNIQUE,                  -- ISS/DEPT/FY/000001
      requisition_id  uuid NOT NULL REFERENCES inventory.requisition(id),
      store_id        uuid NOT NULL REFERENCES inventory.store(id),
      issued_on       date NOT NULL DEFAULT CURRENT_DATE,
      notes           text,
      state           text NOT NULL DEFAULT 'draft'
                      CHECK (state IN ('draft','posted','cancelled')),
      created_at      timestamptz NOT NULL DEFAULT now(),
      created_by      uuid,
      updated_at      timestamptz NOT NULL DEFAULT now(),
      updated_by      uuid,
      row_version     int NOT NULL DEFAULT 1
    )
  `);

  await knex.raw(`CREATE INDEX ON inventory.issue(requisition_id)`);
  await knex.raw(`CREATE INDEX ON inventory.issue(store_id)`);

  // ── Issue lines ────────────────────────────────────────────────────────────
  await knex.raw(`
    CREATE TABLE inventory.issue_line (
      id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      issue_id            uuid NOT NULL REFERENCES inventory.issue(id) ON DELETE CASCADE,
      requisition_line_id uuid NOT NULL REFERENCES inventory.requisition_line(id),
      variant_id          uuid NOT NULL REFERENCES inventory.item_variant(id),
      qty_issued          numeric(18,3) NOT NULL CHECK (qty_issued > 0),
      unit_cost           numeric(18,4) NOT NULL DEFAULT 0,  -- MAC at time of issue
      line_total          numeric(18,2) GENERATED ALWAYS AS (ROUND((qty_issued * unit_cost)::numeric, 2)) STORED,
      UNIQUE (issue_id, requisition_line_id)
    )
  `);

  await knex.raw(`CREATE INDEX ON inventory.issue_line(issue_id)`);
  await knex.raw(`CREATE INDEX ON inventory.issue_line(requisition_line_id)`);

  // grants
  for (const t of ['requisition', 'requisition_line', 'issue', 'issue_line']) {
    await knex.raw(`GRANT SELECT, INSERT, UPDATE ON inventory.${t} TO iamrs_app`);
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`DROP TABLE IF EXISTS inventory.issue_line, inventory.issue, inventory.requisition_line, inventory.requisition CASCADE`);
}
