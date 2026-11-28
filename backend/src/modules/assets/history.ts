import type { Db } from '../../platform/db.js';
import type { Ctx } from '../../platform/context.js';
import { getAsset } from './assets.service.js';

export interface HistoryEvent {
  at: string;
  kind: 'audit' | 'approval' | 'ledger' | 'maintenance' | 'signout' | 'verification' | 'tag' | 'document';
  title: string;
  detail?: string | null;
  actor?: string | null;
  /** In-app path to the record or approval this event belongs to. */
  link?: string | null;
}

const OBJECT_LABEL: Record<string, string> = {
  asset: 'Asset', asset_tag: 'Tag label', revaluation: 'Revaluation', registration: 'Registration', owner_change: 'Owner change', disposal: 'Disposal', loss: 'Loss report', capitalisation: 'Capitalisation',
};
const VERB: Record<string, string> = { print: 'printed', create: 'created', update: 'updated', delete: 'deleted', configure: 'configured' };
const ACTION_LABEL: Record<string, string> = {
  submit: 'Submitted for approval', approve: 'Approved', reject: 'Rejected', return: 'Returned for changes', request_info: 'Asked for information',
  provide_info: 'Provided information', withdraw: 'Recalled', post: 'Posted', cancel: 'Cancelled',
};
const LEDGER_LABEL: Record<string, string> = {
  cost_set: 'Cost recorded', depreciation: 'Depreciation charged', revaluation: 'Revalued', impairment: 'Impairment', disposal: 'Disposed',
  location_change: 'Location changed', custody_change: 'Custody changed', written_off: 'Written off', reversal: 'Reversed', owner_change: 'Owner changed', found: 'Found',
};
const humanize = (s: string) => s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const kes = (v: unknown) => `KES ${Number(v ?? 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));

/**
 * Everything that has happened to an asset, newest first: who registered it, who approved each request
 * and when, every transaction, maintenance, documents, tags and verifications.
 */
export async function getAssetHistory(db: Db, ctx: Ctx, assetId: string): Promise<HistoryEvent[]> {
  await getAsset(db, ctx, assetId); // access and scope check; throws if the asset is not visible

  const [regs, owners, disposals, losses, caps, revalHeaders, revalLines] = await Promise.all([
    db('assets.registration').where({ asset_id: assetId }).pluck('id'),
    db('assets.owner_change').where({ asset_id: assetId }).pluck('id'),
    db('assets.disposal').where({ asset_id: assetId }).pluck('id'),
    db('assets.loss').where({ asset_id: assetId }).pluck('id'),
    db('assets.capitalisation_line').where({ asset_id: assetId }).pluck('capitalisation_id'),
    db('valuation.revaluation').where({ asset_id: assetId }).pluck('id'),
    // Class-level or bulk documents leave the header asset_id empty; the asset appears on the line.
    db('valuation.revaluation_line').where({ asset_id: assetId }).pluck('revaluation_id'),
  ]);
  const tagIds: string[] = await db('tagging.asset_tag').where({ asset_id: assetId }).pluck('id');
  const docIds: string[] = [...new Set([...regs, ...owners, ...disposals, ...losses, ...caps, ...revalHeaders, ...revalLines])];
  const ownerIds = [assetId, ...docIds, ...tagIds];

  const [audit, actions, ledger, maint, signouts, verifs, tags, files] = await Promise.all([
    db('audit.audit_event as e').leftJoin('iam.users as u', 'u.id', 'e.user_id')
      .whereIn('e.object_id', ownerIds).whereIn('e.object_type', Object.keys(OBJECT_LABEL))
      .select('e.occurred_at', 'e.action', 'e.object_type', 'e.reason', 'e.document_no', 'u.full_name as actor').orderBy('e.occurred_at', 'desc').limit(200),
    docIds.length
      ? db('workflow.action as a').join('workflow.instance as i', 'i.id', 'a.instance_id').leftJoin('workflow.step as s', 's.id', 'a.step_id').leftJoin('iam.users as u', 'u.id', 'a.user_id')
          .whereIn('i.document_id', docIds).select('a.created_at', 'a.action', 'a.comment', 'a.signature_hash', 'i.id as instance_id', 'i.document_type', 's.name as step', 'u.full_name as actor').orderBy('a.created_at', 'desc')
      : Promise.resolve([] as any[]),
    db('assets.asset_ledger as l').leftJoin('iam.users as u', 'u.id', 'l.posted_by').where('l.asset_id', assetId)
      .select('l.posted_at', 'l.event', 'l.tx_type', 'l.tx_ref_no', 'l.debit', 'l.credit', 'l.closing_nbv', 'u.full_name as actor'),
    db('assets.maintenance_log as m').leftJoin('iam.users as u', 'u.id', 'm.created_by').where('m.asset_id', assetId)
      .select('m.created_at', 'm.maintenance_date', 'm.description', 'm.contractor', 'm.cost', 'u.full_name as actor'),
    db('assets.signout as s').leftJoin('iam.users as b', 'b.id', 's.borrower_id').leftJoin('iam.users as u', 'u.id', 's.created_by').where('s.asset_id', assetId)
      .select('s.signed_out_at', 's.returned_at', 's.purpose', 's.expected_return_date', 's.return_notes', 'b.full_name as borrower', 'u.full_name as actor'),
    db('tagging.verification as v').leftJoin('iam.users as u', 'u.id', 'v.verified_by').where('v.asset_id', assetId)
      .select('v.verified_at', 'v.result', 'v.notes', 'v.fault_description', 'u.full_name as actor'),
    db('tagging.asset_tag as t').leftJoin('iam.users as u', 'u.id', 't.issued_by').where('t.asset_id', assetId)
      .select('t.issued_at', 't.tag_code', 't.status', 't.voided_at', 't.void_reason', 'u.full_name as actor'),
    db('platform.attachment as at').join('platform.file as f', 'f.id', 'at.file_id').leftJoin('iam.users as u', 'u.id', 'at.uploaded_by')
      .where((w) => w.where({ 'at.owner_type': 'asset', 'at.owner_id': assetId }).orWhere((x) => x.where('at.owner_type', 'registration').whereIn('at.owner_id', regs)))
      .select('at.created_at', 'at.doc_type', 'at.version', 'at.voided_at', 'at.void_reason', 'f.original_name', 'u.full_name as actor'),
  ]);

  const ev: HistoryEvent[] = [];
  for (const e of audit) {
    ev.push({ at: iso(e.occurred_at), kind: 'audit', actor: e.actor, detail: e.reason ?? e.document_no ?? null,
      title: `${OBJECT_LABEL[e.object_type] ?? humanize(e.object_type)} ${VERB[e.action] ?? e.action}` });
  }
  for (const a of actions) {
    ev.push({ at: iso(a.created_at), kind: 'approval', actor: a.actor, link: `/approvals/${a.instance_id}`,
      title: `${ACTION_LABEL[a.action] ?? humanize(a.action)}${a.step ? ` — ${a.step}` : ''}`,
      detail: [a.comment, a.signature_hash ? `e-signed (${String(a.signature_hash).slice(0, 8)}…)` : null].filter(Boolean).join(' · ') || null });
  }
  for (const l of ledger) {
    const amount = l.debit != null ? kes(l.debit) : l.credit != null ? `-${kes(l.credit)}` : null;
    ev.push({ at: iso(l.posted_at), kind: 'ledger', actor: l.actor,
      title: LEDGER_LABEL[l.event] ?? humanize(l.event),
      detail: [amount, l.closing_nbv != null ? `NBV ${kes(l.closing_nbv)}` : null, l.tx_ref_no].filter(Boolean).join(' · ') || null });
  }
  for (const m of maint) {
    ev.push({ at: iso(m.created_at), kind: 'maintenance', actor: m.actor, title: 'Maintenance logged',
      detail: [m.description, m.contractor, m.cost != null ? kes(m.cost) : null].filter(Boolean).join(' · ') });
  }
  for (const s of signouts) {
    ev.push({ at: iso(s.signed_out_at), kind: 'signout', actor: s.actor, title: `Signed out to ${s.borrower ?? 'a borrower'}`, detail: `${s.purpose} · due back ${String(s.expected_return_date).slice(0, 10)}` });
    if (s.returned_at) ev.push({ at: iso(s.returned_at), kind: 'signout', actor: s.borrower, title: 'Returned', detail: s.return_notes });
  }
  for (const v of verifs) {
    ev.push({ at: iso(v.verified_at), kind: 'verification', actor: v.actor, title: `Verified: ${humanize(v.result)}`, detail: v.fault_description ?? v.notes });
  }
  for (const t of tags) {
    ev.push({ at: iso(t.issued_at), kind: 'tag', actor: t.actor, title: `Tag ${t.tag_code} issued` });
    if (t.voided_at) ev.push({ at: iso(t.voided_at), kind: 'tag', title: `Tag ${t.tag_code} voided`, detail: t.void_reason });
  }
  for (const f of files) {
    ev.push({ at: iso(f.created_at), kind: 'document', actor: f.actor, title: `Document attached: ${humanize(f.doc_type)}`, detail: f.original_name + (f.voided_at ? ` (voided: ${f.void_reason ?? ''})` : '') });
  }
  return ev.sort((x, y) => (x.at < y.at ? 1 : x.at > y.at ? -1 : 0));
}
