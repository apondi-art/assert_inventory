/**
 * Workflow document handlers for all asset transaction types.
 * Each handler is registered with the workflow engine via registerDocumentType().
 */
import { invalidState } from '../../platform/errors.js';
import { db } from '../../platform/db.js';
import type { Ctx } from '../../platform/context.js';
import type { DocumentHandler, DocumentSnapshot } from '../workflow/registry.js';
import { registerDocumentType } from '../workflow/registry.js';
import * as svc from './assets.service.js';
import { registerAttachmentOwner } from '../files/files.service.js';
import { scopeFor } from '../iam/permissions.js';
import { descendantIds } from '../core/core.service.js';

// ── helpers ───────────────────────────────────────────────────────────────────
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
    return regSnapshot(r, 'REG');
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
  async post(trx, snapshot, p) {
    await svc.postLoss(trx, snapshot.id, p.ctx);
  },
  async onState(trx, id, state) {
    if (['returned','rejected','cancelled'].includes(state)) await trx('assets.loss').where({ id }).update({ state });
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
    if (['returned', 'rejected', 'cancelled'].includes(state)) await trx('assets.capitalisation').where({ id }).update({ state });
    if (state === 'posted') await trx('assets.capitalisation').where({ id }).update({ state: 'posted', post_error: null });
  },
};

// ── OWN — Change owning department ───────────────────────────────────────────
const ownHandler: DocumentHandler = {
  code: 'OWN', name: 'Change owning department', module: 'assets', permissionPrefix: 'assets.transfer',
  async load(trx, id) {
    const oc = await trx('assets.owner_change').where({ id }).first();
    if (!oc) throw invalidState('Owner change not found');
    return {
      documentNo: oc.doc_no ?? 'OWN-DRAFT',
      title: `Owner change: ${oc.asset_id}`,
      initiatorId: oc.created_by ?? '',
      departmentId: oc.from_unit_id ?? null,
      amount: '0',
    };
  },
  async post(trx, snapshot, p) {
    await svc.postOwnerChange(trx, snapshot.id, p.ctx);
  },
  async onState(trx, id, state) {
    if (['returned', 'rejected', 'cancelled'].includes(state)) await trx('assets.owner_change').where({ id }).update({ state });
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
      departmentId: null,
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

// ── attachment scope ─────────────────────────────────────────────────────────
/** Org unit ids visible to the caller under `perm` (null = county-wide, sees everything). */
async function scopeUnitIds(ctx: Ctx, perm: string): Promise<string[] | null> {
  const s = scopeFor(ctx.user, perm);
  if (s.countyWide) return null;
  const units = new Set<string>();
  for (const d of s.departmentIds) for (const u of await descendantIds(db, d)) units.add(u);
  return [...units];
}

/** The registration, if it sits in the caller's department scope for `perm`. */
async function regInScope(ctx: Ctx, id: string, perm: string) {
  const r = await db('assets.registration').where({ id }).first('owner_unit_id', 'state');
  if (!r) return null;
  const units = await scopeUnitIds(ctx, perm);
  return units === null || units.includes(r.owner_unit_id) ? r : null;
}

/** The asset, if it sits in the caller's department scope for `perm`. */
async function assetInScope(ctx: Ctx, id: string, perm: string) {
  const a = await db('assets.asset').where({ id }).first('owner_unit_id');
  if (!a) return null;
  const units = await scopeUnitIds(ctx, perm);
  return units === null || units.includes(a.owner_unit_id) ? a : null;
}

/** Call once at application startup. */
export function registerAssetHandlers(): void {
  registerAttachmentOwner('registration', {
    canView: async (ctx, id) => !!(await regInScope(ctx, id, 'assets.asset.view')) || !!(await regInScope(ctx, id, 'assets.registration.create')),
    // Documents are part of the draft: once submitted, the approver looks at a frozen set,
    // and anything attached afterwards would never reach the posted asset.
    canAttach: async (ctx, id) => {
      const r = await regInScope(ctx, id, 'assets.registration.create');
      return !!r && ['draft', 'returned'].includes(r.state);
    },
  });
  registerAttachmentOwner('asset', {
    canView: async (ctx, id) => !!(await assetInScope(ctx, id, 'assets.asset.view')),
    canAttach: async (ctx, id, docType) => {
      // Swapping the title deed or log book on a posted asset changes the record with no
      // approval, so department officers may only add supporting documents; county-wide
      // officers keep full rights and replacements otherwise go through an amendment.
      if (!scopeFor(ctx.user, 'assets.registration.create').countyWide && docType !== 'supporting') return false;
      return !!(await assetInScope(ctx, id, 'assets.registration.create'));
    },
  });
  for (const h of [regHandler, opnHandler, tinHandler, amdHandler, rclHandler, mntHandler, fndHandler, revHandler, movHandler, trfHandler, custodyHandler('ASG', 'Assign asset to custodian'), custodyHandler('HOV', 'Hand over assets on staff exit'), dspHandler, losHandler, capHandler, ownHandler, lseHandler]) {
    registerDocumentType(h);
  }
}
