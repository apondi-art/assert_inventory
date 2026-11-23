import type { Trx } from '../../platform/db.js';
import { invalidState } from '../../platform/errors.js';
import type { DocumentHandler } from '../workflow/registry.js';
import { registerDocumentType } from '../workflow/registry.js';
import * as svc from './projects.service.js';

// ── WOP — Open a project ──────────────────────────────────────────────────────
const wopHandler: DocumentHandler = {
  code: 'WOP',
  name: 'Open a project',
  module: 'projects',
  permissionPrefix: 'projects.wip',

  async load(trx: Trx, id: string) {
    const project = await trx('projects.wip_project as p')
      .leftJoin('core.org_unit as ou', 'ou.id', 'p.owner_unit_id')
      .where('p.id', id)
      .select('p.*', 'ou.name as owner_unit_name')
      .first();
    if (!project) throw invalidState('Project not found');
    if (!['draft', 'returned', 'submitted'].includes(project.state)) {
      throw invalidState('This project cannot be submitted');
    }

    return {
      documentNo: project.doc_no ?? 'WOP-DRAFT',
      title: `WOP: ${project.name}`,
      initiatorId: project.created_by ?? '',
      departmentId: project.owner_unit_id ?? null,
      amount: String(project.contract_amount ?? 0),
    };
  },

  async describe(trx: Trx, id: string) {
    const p = await trx('projects.wip_project as p').leftJoin('core.org_unit as ou', 'ou.id', 'p.owner_unit_id').where('p.id', id)
      .first('p.doc_no', 'p.name', 'p.project_type', 'p.contractor_name', 'p.contract_ref', 'p.contract_amount', 'p.start_date', 'p.expected_completion_date', 'ou.name as dept');
    if (!p) return null;
    return {
      documentNo: p.doc_no ?? undefined,
      details: [
        { label: 'Project', value: p.name }, { label: 'Type', value: p.project_type ?? '—' }, { label: 'Department', value: p.dept ?? '—' },
        { label: 'Contractor', value: p.contractor_name ?? '—' }, { label: 'Contract reference', value: p.contract_ref ?? '—' },
        { label: 'Contract amount (KES)', value: Number(p.contract_amount ?? 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) },
        { label: 'Start', value: p.start_date ? new Date(p.start_date).toISOString().slice(0, 10) : '—' },
        { label: 'Expected completion', value: p.expected_completion_date ? new Date(p.expected_completion_date).toISOString().slice(0, 10) : '—' },
      ],
    };
  },

  async post(trx: Trx, snapshot) {
    // Set project state = 'approved' (project is now open and ready to accept costs)
    await trx('projects.wip_project')
      .where({ id: snapshot.id })
      .update({ state: 'approved', updated_at: trx.fn.now() });
  },

  async onState(trx: Trx, id: string, state: string, info: { instanceId: string }) {
    const map: Record<string, string> = {
      in_approval: 'in_approval',
      returned: 'returned',
      rejected: 'rejected',
      cancelled: 'cancelled',
    };
    const s = map[state];
    if (s) await trx('projects.wip_project').where({ id }).update({ state: s, updated_at: trx.fn.now() });
    if (state === 'posted') {
      await trx('projects.wip_project').where({ id }).update({ state: 'approved', post_error: null, updated_at: trx.fn.now() });
      const project = await trx('projects.wip_project').where({ id }).select('doc_no').first();
      if (project?.doc_no) await trx('workflow.instance').where({ id: info.instanceId }).update({ document_no: project.doc_no });
    }
  },
};

// ── WCO — Record project costs ────────────────────────────────────────────────
const wcoHandler: DocumentHandler = {
  code: 'WCO',
  name: 'Record project costs',
  module: 'projects',
  permissionPrefix: 'projects.wip',

  async load(trx: Trx, id: string) {
    const cost = await trx('projects.wip_cost').where({ id }).first();
    if (!cost) throw invalidState('Cost not found');
    if (!['draft', 'returned', 'submitted'].includes(cost.state)) {
      throw invalidState('This cost cannot be submitted');
    }

    const project = await trx('projects.wip_project').where({ id: cost.project_id }).first();
    if (!project) throw invalidState('Project not found');
    if (!['approved', 'active'].includes(project.state)) {
      throw invalidState('Project must be approved or active before submitting costs');
    }

    return {
      documentNo: cost.doc_no ?? 'WCO-DRAFT',
      title: `WCO: ${project.name} — ${cost.description}`,
      initiatorId: cost.created_by ?? '',
      departmentId: project.owner_unit_id ?? null,
      amount: String(cost.amount),
    };
  },

  async post(trx: Trx, snapshot, p) {
    await svc.postCost(trx, snapshot.id, p.ctx);
  },

  async onState(trx: Trx, id: string, state: string, info: { instanceId: string }) {
    const map: Record<string, string> = {
      in_approval: 'in_approval',
      returned: 'returned',
      rejected: 'rejected',
      cancelled: 'cancelled',
    };
    const s = map[state];
    if (s) await trx('projects.wip_cost').where({ id }).update({ state: s, updated_at: trx.fn.now() });
    if (state === 'posted') {
      await trx('projects.wip_cost').where({ id }).update({ state: 'posted', post_error: null, updated_at: trx.fn.now() });
      const cost = await trx('projects.wip_cost').where({ id }).select('doc_no').first();
      if (cost?.doc_no) await trx('workflow.instance').where({ id: info.instanceId }).update({ document_no: cost.doc_no });
    }
  },
};

/** Call once at application startup. */
export function registerProjectHandlers(): void {
  registerDocumentType(wopHandler);
  registerDocumentType(wcoHandler);
}
