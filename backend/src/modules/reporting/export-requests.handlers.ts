import { invalidState, notFound } from '../../platform/errors.js';
import { registerDocumentType, type DocumentHandler } from '../workflow/registry.js';
import { getDataset } from './datasets.js';
import { describeFilters } from './exports.js';
import type { QueryInput } from './query.js';
import { release, snapshotAttrs } from './export-requests.js';

const label = (key: string) => getDataset(key)?.label ?? key;

function filtersText(dataset: string, query: QueryInput): string {
  const parts = describeFilters(query, getDataset(dataset));
  if (query.as_at) parts.push(`As at ${query.as_at}`);
  return parts.join('; ') || 'None: every record the requester may see';
}

const expHandler: DocumentHandler = {
  code: 'EXP', name: 'Download a report', module: 'reporting', permissionPrefix: 'reporting.export',
  announcesCompletion: true, // "your export is ready", not "posted"
  async load(trx, id) {
    const r = await trx('reporting.export_request').where({ id }).first();
    if (!r) throw notFound('Download request');
    if (!['preparing', 'in_approval'].includes(r.status) || !r.file_id) throw invalidState('This download request cannot be submitted; make a new one');
    const user = await trx('iam.user_roles').where({ user_id: r.user_id }).whereNull('revoked_at').distinct('role_code');
    return {
      documentNo: r.request_no, title: `${label(r.dataset)} (${String(r.format).toUpperCase()}, ${r.row_count} rows)`, initiatorId: r.user_id, departmentId: r.department_id,
      attrs: snapshotAttrs({ dataset: r.dataset, personalData: r.personal_data, rows: r.row_count, roles: user.map((u) => u.role_code) }),
      data: { dataset: r.dataset, query: r.query, format: r.format, rows: r.row_count, file: r.file_id },
    };
  },
  // what is asked for, never the records: an approver may not be allowed to open them
  async describe(trx, id) {
    const r = await trx('reporting.export_request').where({ id }).first();
    if (!r) return null;
    return {
      documentNo: r.request_no ?? undefined,
      details: [
        { label: 'Report', value: label(r.dataset) }, { label: 'Filters', value: filtersText(r.dataset, r.query) },
        { label: 'Records', value: String(r.row_count) }, { label: 'Format', value: `${String(r.format).toUpperCase()}${r.orientation ? `, ${r.orientation}` : ''}` },
        { label: 'Personal data', value: r.personal_data ? 'Yes, unmasked' : 'No' }, { label: 'Purpose', value: r.purpose },
      ],
    };
  },
  async post(trx, snapshot) {
    await release(trx, snapshot.id);
  },
  async onState(trx, id, state, info) {
    // 'posted' is handled by post(), which releases the file
    const status = ({ in_approval: 'in_approval', returned: 'returned', rejected: 'rejected', cancelled: 'cancelled' } as Record<string, string>)[state];
    if (status) await trx('reporting.export_request').where({ id }).update({ status, decision_note: info.comment ?? null, updated_at: trx.fn.now() });
  },
};

export function registerReportingHandlers(): void {
  registerDocumentType(expHandler);
}
