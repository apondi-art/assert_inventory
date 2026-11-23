import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw('CREATE SCHEMA IF NOT EXISTS finance');

  // ── Imprest ────────────────────────────────────────────────────────────────
  await knex.raw(`
    CREATE TABLE finance.imprest (
      id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      staff_id            uuid NOT NULL,
      staff_name          text NOT NULL,
      staff_no            text,
      amount              numeric(18,2) NOT NULL CHECK (amount > 0),
      purpose             text NOT NULL,
      issued_on           date NOT NULL DEFAULT current_date,
      due_by              date NOT NULL,
      surrendered_amount  numeric(18,2) NOT NULL DEFAULT 0,
      cash_returned       numeric(18,2) NOT NULL DEFAULT 0,
      state               text NOT NULL DEFAULT 'outstanding' CHECK (state IN ('outstanding','partial','surrendered','overdue','cancelled')),
      owner_unit_id       uuid REFERENCES core.org_unit(id),
      notes               text,
      created_at          timestamptz NOT NULL DEFAULT now(),
      created_by          uuid,
      updated_at          timestamptz NOT NULL DEFAULT now(),
      updated_by          uuid,
      row_version         int NOT NULL DEFAULT 1
    )
  `);

  // ── Payable ────────────────────────────────────────────────────────────────
  await knex.raw(`
    CREATE TABLE finance.payable (
      id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      supplier_name text NOT NULL,
      invoice_ref   text,
      invoice_date  date,
      due_date      date,
      amount        numeric(18,2) NOT NULL CHECK (amount > 0),
      amount_paid   numeric(18,2) NOT NULL DEFAULT 0,
      state         text NOT NULL DEFAULT 'open' CHECK (state IN ('open','partial','paid','overdue','disputed','cancelled')),
      owner_unit_id uuid REFERENCES core.org_unit(id),
      notes         text,
      created_at    timestamptz NOT NULL DEFAULT now(),
      created_by    uuid,
      updated_at    timestamptz NOT NULL DEFAULT now(),
      updated_by    uuid,
      row_version   int NOT NULL DEFAULT 1
    )
  `);

  await knex.raw(`
    CREATE TABLE finance.payable_payment (
      id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      payable_id   uuid NOT NULL REFERENCES finance.payable(id) ON DELETE CASCADE,
      payment_date date NOT NULL DEFAULT current_date,
      amount       numeric(18,2) NOT NULL CHECK (amount > 0),
      payment_ref  text,
      notes        text,
      created_at   timestamptz NOT NULL DEFAULT now(),
      created_by   uuid
    )
  `);

  // ── Receivable ─────────────────────────────────────────────────────────────
  await knex.raw(`
    CREATE TABLE finance.receivable (
      id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      debtor_name     text NOT NULL,
      invoice_ref     text,
      invoice_date    date,
      due_date        date,
      amount          numeric(18,2) NOT NULL CHECK (amount > 0),
      amount_received numeric(18,2) NOT NULL DEFAULT 0,
      state           text NOT NULL DEFAULT 'open' CHECK (state IN ('open','partial','received','overdue','written_off','disputed','cancelled')),
      owner_unit_id   uuid REFERENCES core.org_unit(id),
      notes           text,
      created_at      timestamptz NOT NULL DEFAULT now(),
      created_by      uuid,
      updated_at      timestamptz NOT NULL DEFAULT now(),
      updated_by      uuid,
      row_version     int NOT NULL DEFAULT 1
    )
  `);

  await knex.raw(`
    CREATE TABLE finance.receivable_receipt (
      id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      receivable_id   uuid NOT NULL REFERENCES finance.receivable(id) ON DELETE CASCADE,
      receipt_date    date NOT NULL DEFAULT current_date,
      amount          numeric(18,2) NOT NULL CHECK (amount > 0),
      receipt_ref     text,
      notes           text,
      created_at      timestamptz NOT NULL DEFAULT now(),
      created_by      uuid
    )
  `);

  // ── Cash Float ─────────────────────────────────────────────────────────────
  await knex.raw(`
    CREATE TABLE finance.cash_float (
      id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      float_name     text NOT NULL,
      float_amount   numeric(18,2) NOT NULL CHECK (float_amount > 0),
      custodian_id   uuid,
      custodian_name text,
      owner_unit_id  uuid REFERENCES core.org_unit(id),
      state          text NOT NULL DEFAULT 'active' CHECK (state IN ('active','closed')),
      notes          text,
      created_at     timestamptz NOT NULL DEFAULT now(),
      created_by     uuid,
      updated_at     timestamptz NOT NULL DEFAULT now(),
      updated_by     uuid,
      row_version    int NOT NULL DEFAULT 1
    )
  `);

  await knex.raw(`
    CREATE TABLE finance.cash_payment (
      id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      float_id     uuid NOT NULL REFERENCES finance.cash_float(id) ON DELETE CASCADE,
      payment_date date NOT NULL DEFAULT current_date,
      payee        text NOT NULL,
      amount       numeric(18,2) NOT NULL CHECK (amount > 0),
      purpose      text NOT NULL,
      receipt_ref  text,
      notes        text,
      created_at   timestamptz NOT NULL DEFAULT now(),
      created_by   uuid
    )
  `);

  await knex.raw(`
    CREATE TABLE finance.cash_count (
      id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      float_id       uuid NOT NULL REFERENCES finance.cash_float(id) ON DELETE CASCADE,
      count_date     date NOT NULL DEFAULT current_date,
      counted_amount numeric(18,2) NOT NULL,
      variance       numeric(18,2),
      state          text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','approved')),
      notes          text,
      created_at     timestamptz NOT NULL DEFAULT now(),
      created_by     uuid
    )
  `);

  // ── Bank Account ───────────────────────────────────────────────────────────
  await knex.raw(`
    CREATE TABLE finance.bank_account (
      id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      account_name      text NOT NULL,
      bank_name         text NOT NULL,
      account_no        text NOT NULL,
      currency          text NOT NULL DEFAULT 'KES',
      register_balance  numeric(18,2) NOT NULL DEFAULT 0,
      owner_unit_id     uuid REFERENCES core.org_unit(id),
      state             text NOT NULL DEFAULT 'active' CHECK (state IN ('active','closed','dormant')),
      notes             text,
      created_at        timestamptz NOT NULL DEFAULT now(),
      created_by        uuid,
      updated_at        timestamptz NOT NULL DEFAULT now(),
      updated_by        uuid,
      row_version       int NOT NULL DEFAULT 1
    )
  `);

  await knex.raw(`
    CREATE TABLE finance.bank_statement (
      id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      account_id           uuid NOT NULL REFERENCES finance.bank_account(id) ON DELETE CASCADE,
      statement_date       date NOT NULL,
      statement_balance    numeric(18,2) NOT NULL,
      reconciliation_diff  numeric(18,2),
      notes                text,
      created_at           timestamptz NOT NULL DEFAULT now(),
      created_by           uuid
    )
  `);

  // ── Investment ─────────────────────────────────────────────────────────────
  await knex.raw(`
    CREATE TABLE finance.investment (
      id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      investment_type   text NOT NULL CHECK (investment_type IN ('fixed_deposit','t_bill','bond','money_market','other')),
      institution       text NOT NULL,
      amount            numeric(18,2) NOT NULL CHECK (amount > 0),
      rate_pct          numeric(7,4) NOT NULL,
      start_date        date NOT NULL,
      maturity_date     date NOT NULL,
      expected_interest numeric(18,2),
      actual_interest   numeric(18,2),
      state             text NOT NULL DEFAULT 'active' CHECK (state IN ('active','matured','rolled_over','withdrawn')),
      owner_unit_id     uuid REFERENCES core.org_unit(id),
      notes             text,
      created_at        timestamptz NOT NULL DEFAULT now(),
      created_by        uuid,
      updated_at        timestamptz NOT NULL DEFAULT now(),
      updated_by        uuid,
      row_version       int NOT NULL DEFAULT 1
    )
  `);

  // ── Loan Receivable ────────────────────────────────────────────────────────
  await knex.raw(`
    CREATE TABLE finance.loan_receivable (
      id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      borrower_name text NOT NULL,
      loan_ref      text,
      amount        numeric(18,2) NOT NULL CHECK (amount > 0),
      rate_pct      numeric(7,4) NOT NULL DEFAULT 0,
      start_date    date NOT NULL,
      end_date      date,
      total_repaid  numeric(18,2) NOT NULL DEFAULT 0,
      state         text NOT NULL DEFAULT 'active' CHECK (state IN ('active','fully_repaid','defaulted','written_off')),
      owner_unit_id uuid REFERENCES core.org_unit(id),
      notes         text,
      created_at    timestamptz NOT NULL DEFAULT now(),
      created_by    uuid,
      updated_at    timestamptz NOT NULL DEFAULT now(),
      updated_by    uuid,
      row_version   int NOT NULL DEFAULT 1
    )
  `);

  await knex.raw(`
    CREATE TABLE finance.loan_receivable_repayment (
      id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      loan_id        uuid NOT NULL REFERENCES finance.loan_receivable(id) ON DELETE CASCADE,
      repayment_date date NOT NULL DEFAULT current_date,
      amount         numeric(18,2) NOT NULL CHECK (amount > 0),
      receipt_ref    text,
      notes          text,
      created_at     timestamptz NOT NULL DEFAULT now(),
      created_by     uuid
    )
  `);

  // ── Loan Payable ───────────────────────────────────────────────────────────
  await knex.raw(`
    CREATE TABLE finance.loan_payable (
      id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      lender_name   text NOT NULL,
      loan_ref      text,
      amount        numeric(18,2) NOT NULL CHECK (amount > 0),
      rate_pct      numeric(7,4) NOT NULL DEFAULT 0,
      start_date    date NOT NULL,
      end_date      date,
      total_repaid  numeric(18,2) NOT NULL DEFAULT 0,
      state         text NOT NULL DEFAULT 'active' CHECK (state IN ('active','fully_repaid','defaulted')),
      owner_unit_id uuid REFERENCES core.org_unit(id),
      notes         text,
      created_at    timestamptz NOT NULL DEFAULT now(),
      created_by    uuid,
      updated_at    timestamptz NOT NULL DEFAULT now(),
      updated_by    uuid,
      row_version   int NOT NULL DEFAULT 1
    )
  `);

  await knex.raw(`
    CREATE TABLE finance.loan_payable_repayment (
      id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      loan_id        uuid NOT NULL REFERENCES finance.loan_payable(id) ON DELETE CASCADE,
      repayment_date date NOT NULL DEFAULT current_date,
      amount         numeric(18,2) NOT NULL CHECK (amount > 0),
      payment_ref    text,
      notes          text,
      created_at     timestamptz NOT NULL DEFAULT now(),
      created_by     uuid
    )
  `);

  // ── Pension ────────────────────────────────────────────────────────────────
  await knex.raw(`
    CREATE TABLE finance.pension (
      id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      staff_name      text NOT NULL,
      staff_no        text,
      id_no           text,
      monthly_pension numeric(18,2) NOT NULL CHECK (monthly_pension > 0),
      total_paid      numeric(18,2) NOT NULL DEFAULT 0,
      state           text NOT NULL DEFAULT 'active' CHECK (state IN ('active','suspended','deceased','closed')),
      owner_unit_id   uuid REFERENCES core.org_unit(id),
      notes           text,
      created_at      timestamptz NOT NULL DEFAULT now(),
      created_by      uuid,
      updated_at      timestamptz NOT NULL DEFAULT now(),
      updated_by      uuid,
      row_version     int NOT NULL DEFAULT 1
    )
  `);

  await knex.raw(`
    CREATE TABLE finance.pension_payment (
      id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      pension_id   uuid NOT NULL REFERENCES finance.pension(id) ON DELETE CASCADE,
      payment_date date NOT NULL DEFAULT current_date,
      amount       numeric(18,2) NOT NULL CHECK (amount > 0),
      period_month text,
      payment_ref  text,
      notes        text,
      created_at   timestamptz NOT NULL DEFAULT now(),
      created_by   uuid
    )
  `);

  // ── Contingent Liability ───────────────────────────────────────────────────
  await knex.raw(`
    CREATE TABLE finance.contingent_liability (
      id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      description           text NOT NULL,
      counterparty          text,
      estimated_amount      numeric(18,2) NOT NULL CHECK (estimated_amount > 0),
      probability           text NOT NULL DEFAULT 'possible' CHECK (probability IN ('remote','possible','probable')),
      expected_payment_date date,
      state                 text NOT NULL DEFAULT 'open' CHECK (state IN ('open','crystallised','closed','lapsed')),
      owner_unit_id         uuid REFERENCES core.org_unit(id),
      notes                 text,
      created_at            timestamptz NOT NULL DEFAULT now(),
      created_by            uuid,
      updated_at            timestamptz NOT NULL DEFAULT now(),
      updated_by            uuid,
      row_version           int NOT NULL DEFAULT 1
    )
  `);

  // ── Accrual ────────────────────────────────────────────────────────────────
  await knex.raw(`
    CREATE TABLE finance.accrual (
      id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      description     text NOT NULL,
      amount          numeric(18,2) NOT NULL CHECK (amount > 0),
      due_date        date,
      utilised_amount numeric(18,2) NOT NULL DEFAULT 0,
      state           text NOT NULL DEFAULT 'open' CHECK (state IN ('open','partial','utilised','overdue','cancelled')),
      owner_unit_id   uuid REFERENCES core.org_unit(id),
      notes           text,
      created_at      timestamptz NOT NULL DEFAULT now(),
      created_by      uuid,
      updated_at      timestamptz NOT NULL DEFAULT now(),
      updated_by      uuid,
      row_version     int NOT NULL DEFAULT 1
    )
  `);

  // ── updated_at triggers ────────────────────────────────────────────────────
  const tablesWithUpdatedAt = [
    'finance.imprest',
    'finance.payable',
    'finance.receivable',
    'finance.cash_float',
    'finance.bank_account',
    'finance.investment',
    'finance.loan_receivable',
    'finance.loan_payable',
    'finance.pension',
    'finance.contingent_liability',
    'finance.accrual',
  ];

  for (const table of tablesWithUpdatedAt) {
    const triggerName = `trg_${table.replace('.', '_')}_updated_at`;
    await knex.raw(`
      CREATE TRIGGER ${triggerName}
      BEFORE UPDATE ON ${table}
      FOR EACH ROW EXECUTE FUNCTION touch_updated_at()
    `);
  }

  // ── grants ─────────────────────────────────────────────────────────────────
  const allTables = [
    'finance.imprest',
    'finance.payable',
    'finance.payable_payment',
    'finance.receivable',
    'finance.receivable_receipt',
    'finance.cash_float',
    'finance.cash_payment',
    'finance.cash_count',
    'finance.bank_account',
    'finance.bank_statement',
    'finance.investment',
    'finance.loan_receivable',
    'finance.loan_receivable_repayment',
    'finance.loan_payable',
    'finance.loan_payable_repayment',
    'finance.pension',
    'finance.pension_payment',
    'finance.contingent_liability',
    'finance.accrual',
  ];

  for (const table of allTables) {
    await knex.raw(`GRANT SELECT, INSERT, UPDATE, DELETE ON ${table} TO iamrs_app`);
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP SCHEMA IF EXISTS finance CASCADE');
}
