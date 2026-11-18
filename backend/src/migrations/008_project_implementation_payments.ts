import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Add completion fields to projects table
  await knex.raw(`
    ALTER TABLE projects
    ADD COLUMN IF NOT EXISTS completion_date DATE,
    ADD COLUMN IF NOT EXISTS completed_by UUID REFERENCES users(id) ON DELETE SET NULL
  `);

  // Create project_implementations table
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS project_implementations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      implementing_officer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      supervisor_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      assigned_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      status VARCHAR(50) NOT NULL DEFAULT 'assigned',
      progress_percent INTEGER NOT NULL DEFAULT 0,
      assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      started_at TIMESTAMP,
      completed_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await knex.raw(`
    ALTER TABLE project_implementations
    ADD CONSTRAINT implementation_status_check
    CHECK (status = ANY (ARRAY['assigned'::text, 'in_progress'::text, 'completed'::text, 'suspended'::text]))
  `);

  await knex.raw(`
    ALTER TABLE project_implementations
    ADD CONSTRAINT implementation_progress_check
    CHECK (progress_percent >= 0 AND progress_percent <= 100)
  `);

  await knex.raw(`CREATE INDEX idx_implementations_project_id ON project_implementations(project_id)`);
  await knex.raw(`CREATE INDEX idx_implementations_officer_id ON project_implementations(implementing_officer_id)`);

  // Create project_reports table
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS project_reports (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      implementation_id UUID REFERENCES project_implementations(id) ON DELETE SET NULL,
      report_type VARCHAR(50) NOT NULL,
      title VARCHAR(255) NOT NULL,
      content TEXT NOT NULL,
      reporting_officer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      report_date DATE NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await knex.raw(`
    ALTER TABLE project_reports
    ADD CONSTRAINT report_type_check
    CHECK (report_type = ANY (ARRAY['site_visit'::text, 'progress'::text, 'completion'::text, 'other'::text]))
  `);

  await knex.raw(`CREATE INDEX idx_reports_project_id ON project_reports(project_id)`);

  // Create project_notes table
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS project_notes (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      note_type VARCHAR(50) NOT NULL,
      content TEXT NOT NULL,
      created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      edit_history JSONB DEFAULT '[]'::jsonb,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await knex.raw(`
    ALTER TABLE project_notes
    ADD CONSTRAINT note_type_check
    CHECK (note_type = ANY (ARRAY['risk'::text, 'challenge'::text, 'observation'::text, 'general'::text]))
  `);

  await knex.raw(`CREATE INDEX idx_notes_project_id ON project_notes(project_id)`);

  // Create project_payments table
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS project_payments (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      payment_number VARCHAR(100) UNIQUE NOT NULL,
      payment_type VARCHAR(50) NOT NULL,
      description TEXT,
      amount DECIMAL(15,2) NOT NULL,
      status VARCHAR(50) NOT NULL DEFAULT 'pending',
      recorded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      authorized_by UUID REFERENCES users(id) ON DELETE SET NULL,
      payment_date DATE,
      payment_method VARCHAR(50),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await knex.raw(`
    ALTER TABLE project_payments
    ADD CONSTRAINT payment_type_check
    CHECK (payment_type = ANY (ARRAY['milestone'::text, 'final'::text, 'advance'::text]))
  `);

  await knex.raw(`
    ALTER TABLE project_payments
    ADD CONSTRAINT payment_status_check
    CHECK (status = ANY (ARRAY['pending'::text, 'paid'::text, 'cancelled'::text]))
  `);

  await knex.raw(`
    ALTER TABLE project_payments
    ADD CONSTRAINT payment_method_check
    CHECK (payment_method IS NULL OR payment_method = ANY (ARRAY['bank_transfer'::text, 'cheque'::text, 'mpesa'::text, 'cash'::text]))
  `);

  await knex.raw(`CREATE INDEX idx_payments_project_id ON project_payments(project_id)`);

  // Create payment_documents table
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS payment_documents (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      payment_id UUID NOT NULL REFERENCES project_payments(id) ON DELETE CASCADE,
      document_type VARCHAR(50) NOT NULL,
      file_name VARCHAR(255) NOT NULL,
      file_path VARCHAR(500) NOT NULL,
      uploaded_by UUID REFERENCES users(id) ON DELETE SET NULL,
      uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await knex.raw(`
    ALTER TABLE payment_documents
    ADD CONSTRAINT payment_doc_type_check
    CHECK (document_type = ANY (ARRAY['invoice'::text, 'receipt'::text, 'voucher'::text, 'other'::text]))
  `);

  await knex.raw(`CREATE INDEX idx_payment_documents_payment_id ON payment_documents(payment_id)`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP TABLE IF EXISTS payment_documents CASCADE');
  await knex.raw('DROP TABLE IF EXISTS project_payments CASCADE');
  await knex.raw('DROP TABLE IF EXISTS project_notes CASCADE');
  await knex.raw('DROP TABLE IF EXISTS project_reports CASCADE');
  await knex.raw('DROP TABLE IF EXISTS project_implementations CASCADE');
  await knex.raw(`
    ALTER TABLE projects
    DROP COLUMN IF EXISTS completion_date,
    DROP COLUMN IF EXISTS completed_by
  `);
}
