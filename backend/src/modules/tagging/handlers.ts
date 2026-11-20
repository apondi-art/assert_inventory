import { invalidState } from '../../platform/errors.js';
import type { DocumentHandler } from '../workflow/registry.js';
import { registerDocumentType } from '../workflow/registry.js';
import * as svc from './tagging.service.js';

const tagHandler: DocumentHandler = {
  code: 'TAG', name: 'Issue or replace a tag', module: 'assets', permissionPrefix: 'assets.tag',
  async load(trx, id) {
    const r = await trx('tagging.tag_request').where({ id }).first();
    if (!r) throw invalidState('Tag request not found');
    const asset = await trx('assets.asset').where({ id: r.asset_id }).first();
    return {
      documentNo: r.doc_no ?? 'TAG-DRAFT',
      title: `${r.is_replacement ? 'Replace tag' : 'Issue tag'}: ${asset?.asset_no ?? r.asset_id}`,
      initiatorId: r.created_by ?? '',
      departmentId: asset?.owner_unit_id ?? null,
    };
  },
  async post(trx, snapshot, p) {
    await svc.postTagRequest(trx, snapshot.id, p.ctx);
  },
  async onState(trx, id, state) {
    if (['returned','rejected','cancelled'].includes(state)) await trx('tagging.tag_request').where({ id }).update({ state });
    if (state === 'posted') await trx('tagging.tag_request').where({ id }).update({ state: 'posted', post_error: null });
  },
};

export function registerTaggingHandlers(): void {
  registerDocumentType(tagHandler);
}
