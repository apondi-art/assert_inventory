import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS projects (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      project_number VARCHAR(100) UNIQUE NOT NULL,
      requisition_id UUID REFERENCES requisitions(id),
      title VARCHAR(255) NOT NULL,
      objectives TEXT,
      description TEXT,
      supplier_name VARCHAR(255),
      supplier_contact VARCHAR(255),
      budget DECIMAL(15,2),
      tender_reference VARCHAR(255),
      award_date DATE,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      department_id UUID REFERENCES departments(id),
      project_manager_id UUID REFERENCES users(id),
      signed_by UUID REFERENCES users(id),
      status VARCHAR(50) NOT NULL DEFAULT 'planned',
      progress_percent INTEGER DEFAULT 0,
      risk_notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await knex.raw(`
    CREATE TABLE IF NOT EXISTS project_documents (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
      document_type VARCHAR(50) NOT NULL,
      file_name VARCHAR(255) NOT NULL,
      file_path VARCHAR(500) NOT NULL,
      uploaded_by UUID REFERENCES users(id),
      uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await knex.raw(`
    ALTER TABLE projects 
    ADD CONSTRAINT project_status_check 
    CHECK (status = ANY (ARRAY['planned'::text, 'in_progress'::text, 'delayed'::text, 'completed'::text, 'cancelled'::text, 'terminated'::text]))
  `);

  await knex.raw(`
    ALTER TABLE project_documents 
    ADD CONSTRAINT document_type_check 
    CHECK (document_type = ANY (ARRAY['contract'::text, 'addendum'::text, 'lpo'::text, 'invoice'::text, 'report'::text, 'other'::text]))
  `);

  await knex.raw(`
    CREATE INDEX idx_projects_requisition_id ON projects(requisition_id)
  `);
  
  await knex.raw(`
    CREATE INDEX idx_projects_department_id ON projects(department_id)
  `);
  
  await knex.raw(`
    CREATE INDEX idx_projects_status ON projects(status)
  `);
  
  await knex.raw(`
    CREATE INDEX idx_project_documents_project_id ON project_documents(project_id)
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP TABLE IF EXISTS project_documents CASCADE');
  await knex.raw('DROP TABLE IF EXISTS projects CASCADE');
}
