/**
 * Workflow document handlers for all asset transaction types.
 * Each handler is registered with the workflow engine via registerDocumentType().
 */
import { invalidState } from '../../platform/errors.js';
import type { DocumentHandler, DocumentSnapshot } from '../workflow/registry.js';
import { registerDocumentType } from '../workflow/registry.js';
import * as svc from './assets.service.js';
import { registerAttachmentOwner } from '../files/files.service.js';
import { CLASS_FIELDS, parseClassAttrs } from './class-fields.js';
import { dayOf } from '../../utils/conventions.js';
import { db } from '../../platform/db.js';

// ── helpers ───────────────────────────────────────────────────────────────────
const kes = (v: unknown) => `KES ${Number(v ?? 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const detail = (label: string, value: unknown) => ({ label, value: value == null || value === '' ? '—' : String(value) });

function regSnapshot(r: { id: string; doc_no?: string | null; owner_unit_id: string; description: string; acquisition_cost?: string | number | null; class_code: string; created_by?: string | null }, docType: string): DocumentSnapshot {
  return {
    documentNo: r.doc_no ?? `${docType}-DRAFT`,
    title: `${docType}: ${r.description}`,
    initiatorId: r.created_by ?? '',
    departmentId: r.owner_unit_id,
    amount: String(r.acquisition_cost ?? '0'),
    attrs: { assetClass: r.class_code },
  };
}

// ── REG — Register a new asset ────────────────────────────────────────────────
const regHandler: DocumentHandler = {
  code: 'REG', name: 'Register a new asset', module: 'assets', permissionPrefix: 'assets.registration',
  async load(trx, id) {
    const r = await trx('assets.registration').where({ id }).first();
    if (!r) throw invalidState('Registration not found');
    if (!['draft', 'returned', 'submitted'].includes(r.state)) throw invalidState('This registration cannot be submitted');
    parseClassAttrs(r.class_code, r.attrs, true); // a draft raised by a GRN must have its title no., registration no. etc. before it goes for approval
    return regSnapshot(r, 'REG');
  },
  async describe(trx, id) {
    const r = await trx('assets.registration as r').leftJoin('core.org_unit as ou', 'ou.id', 'r.owner_unit_id')
      .leftJoin('core.code_value as sf', 'sf.id', 'r.source_of_funds_id').where('r.id', id)
      .first('r.*', 'ou.name as dept', 'sf.name as source_of_funds');
    if (!r) return null;
    const docs = await trx('platform.attachment').where({ owner_type: 'registration', owner_id: id }).whereNull('voided_at').count('* as n').first();
    const extra = (CLASS_FIELDS[r.class_code] ?? []).filter((f) => r.attrs?.[f.key] != null && r.attrs[f.key] !== '').map((f) => detail(f.label, r.attrs[f.key]));
    return {
      documentNo: r.doc_no ?? undefined,
      details: [
        detail('Asset class', r.class_code), detail('Description', r.description), detail('Department', r.dept),
        detail('Acquisition cost', kes(r.acquisition_cost)), detail('Source of funds', r.source_of_funds),
        ...extra, detail('Documents attached', docs?.n ?? 0),
      ],
    };
  },
  async post(trx, snapshot, p) {
    const r = await trx('assets.registration').where({ id: snapshot.id }).first();
    await svc.postRegistration(trx, r, p.ctx);
  },
  async onState(trx, id, state) {
    const stateMap: Record<string, string> = { in_approval: 'in_approval', returned: 'returned', rejected: 'rejected', cancelled: 'cancelled', reversed: 'draft' };
    const s = stateMap[state];
    if (s) await trx('assets.registration').where({ id }).update({ state: s });
    if (state === 'posted') await trx('assets.registration').where({ id }).update({ state: 'posted', post_error: null });
  },
};

// ── OPN — Opening balance load ────────────────────────────────────────────────
const opnHandler: DocumentHandler = {
  code: 'OPN', name: 'Load opening balances', module: 'assets', permissionPrefix: 'assets.registration',
  async load(trx, id) {
    const r = await trx('assets.registration').where({ id }).first();
    if (!r) throw invalidState('Registration not found');
    return regSnapshot(r, 'OPN');
  },
  async post(trx, snapshot, p) {
    const r = await trx('assets.registration').where({ id: snapshot.id }).first();
    await svc.postRegistration(trx, r, p.ctx);
  },
  async onState(trx, id, state) {
    if (['returned','rejected','cancelled'].includes(state)) await trx('assets.registration').where({ id }).update({ state });
    if (state === 'posted') await trx('assets.registration').where({ id }).update({ state: 'posted' });
  },
};

// ── TIN — Receive by transfer or donation ─────────────────────────────────────
const tinHandler: DocumentHandler = {
  code: 'TIN', name: 'Receive an asset by transfer or donation', module: 'assets', permissionPrefix: 'assets.registration',
  async load(trx, id) {
    const r = await trx('assets.registration').where({ id }).first();
    if (!r) throw invalidState('Registration not found');
    parseClassAttrs(r.class_code, r.attrs, true);
    return regSnapshot(r, 'TIN');
  },
  async post(trx, snapshot, p) {
    const r = await trx('assets.registration').where({ id: snapshot.id }).first();
    await svc.postRegistration(trx, r, p.ctx);
  },
  async onState(trx, id, state) {
    if (['returned','rejected','cancelled'].includes(state)) await trx('assets.registration').where({ id }).update({ state });
    if (state === 'posted') await trx('assets.registration').where({ id }).update({ state: 'posted' });
  },
};

// ── AMD — Amendment ────────────────────────────────────────────────────────────
const amdHandler: DocumentHandler = {
  code: 'AMD', name: 'Correct an approved record', module: 'assets', permissionPrefix: 'assets.registration',
  async load(trx, id) {
    const r = await trx('assets.registration').where({ id }).first();
    if (!r) throw invalidState('Registration not found');
    return regSnapshot(r, 'AMD');
  },
  async post(trx, snapshot, p) {
    const r = await trx('assets.registration').where({ id: snapshot.id }).first();
    await svc.postRegistration(trx, r, p.ctx);
  },
  async onState(trx, id, state) {
    if (['returned','rejected','cancelled'].includes(state)) await trx('assets.registration').where({ id }).update({ state });
    if (state === 'posted') await trx('assets.registration').where({ id }).update({ state: 'posted' });
  },
};

// ── RCL — Reclassify ──────────────────────────────────────────────────────────
const rclHandler: DocumentHandler = {
  code: 'RCL', name: 'Reclassify an asset', module: 'assets', permissionPrefix: 'assets.registration',
  async load(trx, id) {
    const r = await trx('assets.registration').where({ id }).first();
    if (!r) throw invalidState('Registration not found');
    return regSnapshot(r, 'RCL');
  },
  async post(trx, snapshot, p) {
    const r = await trx('assets.registration').where({ id: snapshot.id }).first();
    await svc.postRegistration(trx, r, p.ctx);
  },
  async onState(trx, id, state) {
    if (['returned','rejected','cancelled'].includes(state)) await trx('assets.registration').where({ id }).update({ state });
    if (state === 'posted') await trx('assets.registration').where({ id }).update({ state: 'posted' });
  },
};

// ── MNT — Major maintenance ───────────────────────────────────────────────────
const mntHandler: DocumentHandler = {
  code: 'MNT', name: 'Major maintenance or refurbishment', module: 'assets', permissionPrefix: 'assets.registration',
  async load(trx, id) {
    const r = await trx('assets.registration').where({ id }).first();
    if (!r) throw invalidState('Registration not found');
    return regSnapshot(r, 'MNT');
  },
  async post(trx, snapshot, p) {
    const r = await trx('assets.registration').where({ id: snapshot.id }).first();
    await svc.postRegistration(trx, r, p.ctx);
  },
  async onState(trx, id, state) {
    if (['returned','rejected','cancelled'].includes(state)) await trx('assets.registration').where({ id }).update({ state });
    if (state === 'posted') await trx('assets.registration').where({ id }).update({ state: 'posted' });
  },
};

// ── FND — Record recovered asset ──────────────────────────────────────────────
const fndHandler: DocumentHandler = {
  code: 'FND', name: 'Record a recovered asset', module: 'assets', permissionPrefix: 'assets.registration',
  async load(trx, id) {
    const r = await trx('assets.registration').where({ id }).first();
    if (!r) throw invalidState('Registration not found');
    return regSnapshot(r, 'FND');
  },
  async post(trx, snapshot, p) {
    const r = await trx('assets.registration').where({ id: snapshot.id }).first();
    await svc.postRegistration(trx, r, p.ctx);
  },
  async onState(trx, id, state) {
    if (['returned','rejected','cancelled'].includes(state)) await trx('assets.registration').where({ id }).update({ state });
    if (state === 'posted') await trx('assets.registration').where({ id }).update({ state: 'posted' });
  },
};

// ── MOV — Move asset within department ───────────────────────────────────────
const movHandler: DocumentHandler = {
  code: 'MOV', name: 'Move an asset within a department', module: 'assets', permissionPrefix: 'assets.movement',
  async load(trx, id) {
    const m = await trx('assets.movement as m').where({ 'm.id': id }).first();
    if (!m) throw invalidState('Movement not found');
    const lines = await trx('assets.movement_line').where({ movement_id: id });
    const firstAsset = lines[0] ? await trx('assets.asset').where({ id: lines[0].asset_id }).first() : null;
    return {
      documentNo: m.doc_no ?? 'MOV-DRAFT',
      title: `Move ${lines.length} asset(s)`,
      initiatorId: m.created_by ?? '',
      departmentId: firstAsset?.owner_unit_id ?? null,
    };
  },
  async post(trx, snapshot, p) {
    await svc.postMovement(trx, snapshot.id, p.ctx);
  },
  async onState(trx, id, state) {
    if (['returned','rejected','cancelled'].includes(state)) await trx('assets.movement').where({ id }).update({ state });
    if (state === 'posted') await trx('assets.movement').where({ id }).update({ state: 'posted', post_error: null });
  },
};

// ── TRF — Transfer to another department ─────────────────────────────────────
const trfHandler: DocumentHandler = {
  code: 'TRF', name: 'Transfer an asset to another department', module: 'assets', permissionPrefix: 'assets.transfer',
  async load(trx, id) {
    const t = await trx('assets.transfer').where({ id }).first();
    if (!t) throw invalidState('Transfer not found');
    return {
      documentNo: t.doc_no ?? 'TRF-DRAFT',
      title: `Transfer to ${t.to_dept_id}`,
      initiatorId: t.created_by ?? '',
      departmentId: t.from_dept_id,
      receivingDepartmentId: t.to_dept_id,
    };
  },
  async post(trx, snapshot, p) {
    await svc.postTransfer(trx, snapshot.id, p.ctx);
  },
  async onState(trx, id, state, info) {
    // Hold the assets from submission until the transfer posts or is sent back.
    if (state === 'in_approval') {
      await svc.setAssetsInTransfer(trx, id, info.actorId ?? null);
      await trx('assets.transfer').where({ id }).update({ state });
    }
    if (['returned','rejected','cancelled'].includes(state)) {
      // Revert assets from in_transfer
      const lines = await trx('assets.transfer_line').where({ transfer_id: id });
      for (const line of lines) {
        await trx('assets.asset').where({ id: line.asset_id, lifecycle_status: 'in_transfer' }).update({ lifecycle_status: 'active' });
      }
      await trx('assets.transfer').where({ id }).update({ state });
    }
    if (state === 'posted') await trx('assets.transfer').where({ id }).update({ state: 'posted', post_error: null });
  },
};

// ── HOV — Handover / ASG — Custody change ────────────────────────────────────
function custodyHandler(code: 'ASG' | 'HOV', name: string): DocumentHandler {
  return {
    code, name, module: 'assets', permissionPrefix: 'assets.custody',
    async load(trx, id) {
      const c = await trx('assets.custody_change').where({ id }).first();
      if (!c) throw invalidState('Custody change not found');
      const lines = await trx('assets.custody_line').where({ custody_change_id: id });
      const firstAsset = lines[0] ? await trx('assets.asset').where({ id: lines[0].asset_id }).first() : null;
      return {
        documentNo: c.doc_no ?? `${code}-DRAFT`,
        title: `${name}: ${lines.length} asset(s)`,
        initiatorId: c.created_by ?? '',
        departmentId: firstAsset?.owner_unit_id ?? null,
        involvedUserIds: [c.to_custodian_id].filter(Boolean) as string[],
      };
    },
    async post(trx, snapshot, p) {
      await svc.postCustodyChange(trx, snapshot.id, p.ctx);
    },
    async onState(trx, id, state) {
      if (['returned','rejected','cancelled'].includes(state)) await trx('assets.custody_change').where({ id }).update({ state });
      if (state === 'posted') await trx('assets.custody_change').where({ id }).update({ state: 'posted', post_error: null });
    },
  };
}

// ── DSP — Disposal ────────────────────────────────────────────────────────────
const dspHandler: DocumentHandler = {
  code: 'DSP', name: 'Dispose of an asset', module: 'assets', permissionPrefix: 'assets.disposal',
  async load(trx, id) {
    const d = await trx('assets.disposal').where({ id }).first();
    if (!d) throw invalidState('Disposal not found');
    const asset = await trx('assets.asset').where({ id: d.asset_id }).first();
    return {
      documentNo: d.doc_no ?? 'DSP-DRAFT',
      title: `Dispose: ${asset?.description ?? d.asset_id}`,
      initiatorId: d.created_by ?? '',
      departmentId: asset?.owner_unit_id ?? null,
      amount: String(asset?.nbv ?? '0'),
      attrs: { assetClass: asset?.class_code },
    };
  },
  async describe(trx, id) {
    const d = await trx('assets.disposal as d').leftJoin('assets.asset as a', 'a.id', 'd.asset_id').where('d.id', id)
      .first('d.*', 'a.asset_no', 'a.description as asset_description', 'a.nbv');
    if (!d) return null;
    return {
      documentNo: d.doc_no ?? undefined,
      details: [
        detail('Asset', `${d.asset_no ?? ''} ${d.asset_description ?? ''}`.trim()), detail('Net book value', kes(d.nbv)),
        detail('Condition assessment', d.condition_assessment), detail('Expected proceeds', d.expected_proceeds != null ? kes(d.expected_proceeds) : null),
        detail('Planned disposal date', d.disposal_date ? dayOf(d.disposal_date) : null), detail('Notes', d.notes),
      ],
    };
  },
  async post(trx, snapshot, p) {
    const d = await trx('assets.disposal').where({ id: snapshot.id }).first();
    await svc.postDisposal(trx, snapshot.id, d?.actual_proceeds ?? d?.expected_proceeds, p.ctx);
  },
  async onState(trx, id, state) {
    if (state === 'in_approval') await svc.markHeldForDisposal(trx, id, { user: { id: '' } } as never);
    if (['returned','rejected','cancelled'].includes(state)) {
      const d = await trx('assets.disposal').where({ id }).first();
      if (d) await trx('assets.asset').where({ id: d.asset_id, lifecycle_status: 'held_for_disposal' }).update({ lifecycle_status: 'active' });
      await trx('assets.disposal').where({ id }).update({ state });
    }
    if (state === 'posted') await trx('assets.disposal').where({ id }).update({ state: 'posted', post_error: null });
  },
};

// ── LOS — Loss / write-off ────────────────────────────────────────────────────
const losHandler: DocumentHandler = {
  code: 'LOS', name: 'Report a loss, theft or damage', module: 'assets', permissionPrefix: 'assets.loss',
  async load(trx, id) {
    const l = await trx('assets.loss').where({ id }).first();
    if (!l) throw invalidState('Loss not found');
    const asset = await trx('assets.asset').where({ id: l.asset_id }).first();
    return {
      documentNo: l.doc_no ?? 'LOS-DRAFT',
      title: `${l.incident_type}: ${asset?.description ?? l.asset_id}`,
      initiatorId: l.created_by ?? '',
      departmentId: asset?.owner_unit_id ?? null,
      amount: String(asset?.nbv ?? '0'),
    };
  },
  async describe(trx, id) {
    const l = await trx('assets.loss as l').leftJoin('assets.asset as a', 'a.id', 'l.asset_id').where('l.id', id)
      .first('l.*', 'a.asset_no', 'a.description as asset_description', 'a.nbv');
    if (!l) return null;
    return {
      documentNo: l.doc_no ?? undefined,
      details: [
        detail('Asset', `${l.asset_no ?? ''} ${l.asset_description ?? ''}`.trim()), detail('What happened', l.incident_type),
        detail('Date of incident', l.incident_date ? dayOf(l.incident_date) : null), detail('Police OB / reference', l.police_ref),
        detail('Net book value at risk', kes(l.nbv)), detail('Notes', l.notes),
      ],
    };
  },
  async post(trx, snapshot, p) {
    await svc.postLoss(trx, snapshot.id, p.ctx);
  },
  async onState(trx, id, state) {
    if (['in_approval', 'returned', 'rejected', 'cancelled'].includes(state)) await trx('assets.loss').where({ id }).update({ state });
    if (state === 'posted') await trx('assets.loss').where({ id }).update({ state: 'posted', post_error: null });
  },
};

// ── REV — Reverse a posted transaction ───────────────────────────────────────
const revHandler: DocumentHandler = {
  code: 'REV', name: 'Reverse a posted transaction', module: 'assets', permissionPrefix: 'assets.registration',
  async load(trx, id) {
    const r = await trx('assets.registration').where({ id }).first();
    if (!r) throw invalidState('Reversal not found');
    return regSnapshot(r, 'REV');
  },
  async post(trx, snapshot, p) {
    // Reversals create equal-and-opposite ledger entries handled by postRegistration with doc_type REV
    const r = await trx('assets.registration').where({ id: snapshot.id }).first();
    await svc.postRegistration(trx, r, p.ctx);
  },
  async onState(trx, id, state) {
    if (['returned','rejected','cancelled'].includes(state)) await trx('assets.registration').where({ id }).update({ state });
    if (state === 'posted') await trx('assets.registration').where({ id }).update({ state: 'posted' });
  },
};

// ── CAP — Capitalise WIP into assets ─────────────────────────────────────────
const capHandler: DocumentHandler = {
  code: 'CAP', name: 'Capitalise WIP into assets', module: 'assets', permissionPrefix: 'assets.registration',
  async load(trx, id) {
    const cap = await trx('assets.capitalisation').where({ id }).first();
    if (!cap) throw invalidState('Capitalisation not found');
    const lines = await trx('assets.capitalisation_line').where({ capitalisation_id: id });
    const totalAmount = lines.reduce((sum: number, l: { amount: string | number }) => sum + Number(l.amount), 0);
    const firstLine = lines[0];
    return {
      documentNo: cap.doc_no ?? 'CAP-DRAFT',
      title: `Capitalise: ${cap.project_ref ?? cap.id}`,
      initiatorId: cap.created_by ?? '',
      departmentId: firstLine?.owner_unit_id ?? null,
      amount: String(totalAmount),
    };
  },
  async post(trx, snapshot, p) {
    await svc.postCapitalisation(trx, snapshot.id, p.ctx);
  },
  async onState(trx, id, state) {
    if (['in_approval', 'returned', 'rejected', 'cancelled'].includes(state)) await trx('assets.capitalisation').where({ id }).update({ state });
    if (state === 'posted') await trx('assets.capitalisation').where({ id }).update({ state: 'posted', post_error: null });
  },
};

// ── OWN — Change owning department ───────────────────────────────────────────
const ownHandler: DocumentHandler = {
  code: 'OWN', name: 'Change owning department', module: 'assets', permissionPrefix: 'assets.transfer',
  async load(trx, id) {
    const oc = await trx('assets.owner_change').where({ id }).first();
    if (!oc) throw invalidState('Owner change not found');
    const asset = await trx('assets.asset').where({ id: oc.asset_id }).first('asset_no', 'description');
    return {
      documentNo: oc.doc_no ?? 'OWN-DRAFT',
      title: `Owner change: ${asset?.asset_no ?? ''} ${asset?.description ?? oc.asset_id}`.trim(),
      initiatorId: oc.created_by ?? '',
      departmentId: oc.from_unit_id ?? null,
      receivingDepartmentId: oc.to_unit_id ?? null,
      amount: '0',
    };
  },
  async describe(trx, id) {
    const o = await trx('assets.owner_change as o').leftJoin('assets.asset as a', 'a.id', 'o.asset_id')
      .leftJoin('core.org_unit as fu', 'fu.id', 'o.from_unit_id').leftJoin('core.org_unit as tu', 'tu.id', 'o.to_unit_id').where('o.id', id)
      .first('o.*', 'a.asset_no', 'a.description as asset_description', 'fu.name as from_name', 'tu.name as to_name');
    if (!o) return null;
    return {
      documentNo: o.doc_no ?? undefined,
      details: [
        detail('Asset', `${o.asset_no ?? ''} ${o.asset_description ?? ''}`.trim()), detail('From department', o.from_name),
        detail('To department', o.to_name), detail('Reason', o.reason), detail('Notes', o.notes),
      ],
    };
  },
  async post(trx, snapshot, p) {
    await svc.postOwnerChange(trx, snapshot.id, p.ctx);
  },
  async onState(trx, id, state) {
    if (['in_approval', 'returned', 'rejected', 'cancelled'].includes(state)) await trx('assets.owner_change').where({ id }).update({ state });
    if (state === 'posted') await trx('assets.owner_change').where({ id }).update({ state: 'posted', post_error: null });
  },
};

// ── LSE — Lease ───────────────────────────────────────────────────────────────
const lseHandler: DocumentHandler = {
  code: 'LSE', name: 'Lease record', module: 'assets', permissionPrefix: 'assets.registration',
  async load(trx, id) {
    const lease = await trx('assets.lease').where({ id }).first();
    if (!lease) throw invalidState('Lease not found');
    return {
      documentNo: lease.doc_no ?? 'LSE-DRAFT',
      title: `Lease (${lease.lease_type}): ${lease.description}`,
      initiatorId: lease.created_by ?? '',
      departmentId: lease.owner_unit_id ?? null,
      amount: String(lease.annual_rent ?? '0'),
    };
  },
  async post(trx, snapshot, p) {
    await svc.postLease(trx, snapshot.id, p.ctx);
  },
  async onState(trx, id, state) {
    if (['returned', 'rejected', 'cancelled'].includes(state)) await trx('assets.lease').where({ id }).update({ state });
    if (state === 'posted') await trx('assets.lease').where({ id }).update({ state: 'posted', post_error: null });
  },
};

/** Call once at application startup. */
export function registerAssetHandlers(): void {
  // Who may see and add documents on a registration or an asset. Without these the
  // files module treats the owner type as county-level only, and a department asset
  // officer could not attach a title deed to their own registration.
  registerAttachmentOwner('registration', {
    canView: (ctx, id) => svc.mayViewRegistrationDocs(db, ctx, id),
    canAttach: (ctx, id) => svc.mayAttachToRegistration(db, ctx, id),
  });
  registerAttachmentOwner('asset', {
    canView: (ctx, id) => svc.mayViewAssetDocs(db, ctx, id),
    canAttach: (ctx, id) => svc.mayAttachToAsset(db, ctx, id),
  });
  for (const h of [regHandler, opnHandler, tinHandler, amdHandler, rclHandler, mntHandler, fndHandler, revHandler, movHandler, trfHandler, custodyHandler('ASG', 'Assign asset to custodian'), custodyHandler('HOV', 'Hand over assets on staff exit'), dspHandler, losHandler, capHandler, ownHandler, lseHandler]) {
    registerDocumentType(h);
  }
}
