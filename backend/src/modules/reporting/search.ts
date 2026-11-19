import type { Ctx } from '../../platform/context.js';
import type { Db } from '../../platform/db.js';
import { can, scopeFor } from '../iam/permissions.js';

/**
 * Global search (guide §12.2). Each module registers a provider; results are grouped by type,
 * scope-filtered and typo-tolerant (pg_trgm). Dev B registers assets (code, serial, tag, chassis,
 * LR no.), Dev C items, GRNs, suppliers, projects.
 */
export interface SearchHit {
  type: string;
  id: string;
  title: string;
  subtitle?: string;
  link: string;
}
export interface SearchProvider {
  type: string;
  label: string;
  permission: string;
  search(db: Db, ctx: Ctx, q: string, limit: number): Promise<SearchHit[]>;
  /** If the text is an exact scan / code for this provider, resolve it directly (QR scan jumps straight to the record). */
  resolve?(db: Db, ctx: Ctx, text: string): Promise<SearchHit | null>;
}
const providers = new Map<string, SearchProvider>();
export const registerSearchProvider = (p: SearchProvider): void => void providers.set(p.type, p);

const like = (s: string) => `%${s.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

export function registerPlatformSearch(): void {
  registerSearchProvider({
    type: 'user', label: 'People', permission: 'iam.user.view',
    async search(db, ctx, q, limit) {
      const s = scopeFor(ctx.user, 'iam.user.view');
      const rows = await db('iam.users as u').modify((qb) => {
        qb.where((w) => w.whereRaw(`u.full_name ILIKE ? ESCAPE '\\'`, [like(q)]).orWhereRaw(`u.email::text ILIKE ? ESCAPE '\\'`, [like(q)])
          .orWhereRaw(`u.personal_no ILIKE ?`, [like(q)]).orWhereRaw('similarity(u.full_name, ?) > 0.3', [q]));
        if (!s.countyWide) qb.where((w) => { w.where('u.id', ctx.user.id); if (s.departmentIds.length) w.orWhereIn('u.home_unit_id', s.departmentIds); });
      }).orderByRaw('similarity(u.full_name, ?) DESC', [q]).limit(limit).select('u.id', 'u.full_name', 'u.email', 'u.job_title');
      return (rows as any[]).map((r) => ({ type: 'user', id: r.id, title: r.full_name, subtitle: `${r.job_title ?? ''} ${r.email}`.trim(), link: `/admin/users/${r.id}` }));
    },
  });
  registerSearchProvider({
    type: 'org', label: 'Departments and locations', permission: 'core.org.view',
    async search(db, _ctx, q, limit) {
      const rows = await db('core.org_unit').where({ active: true }).where((w) => w.whereRaw(`name ILIKE ? ESCAPE '\\'`, [like(q)]).orWhereRaw(`code ILIKE ?`, [like(q)]).orWhereRaw('similarity(name, ?) > 0.3', [q]))
        .orderByRaw('similarity(name, ?) DESC', [q]).limit(limit).select('id', 'name', 'code', 'kind');
      return rows.map((r) => ({ type: 'org', id: r.id, title: r.name, subtitle: `${r.kind} · ${r.code}`, link: `/admin/org?unit=${r.id}` }));
    },
  });
  registerSearchProvider({
    type: 'workflow', label: 'Workflows (asset transactions)', permission: 'workflow.route.view',
    async search(db, _ctx, q, limit) {
      const rows = await db('workflow.document_type').where((w) => w.whereRaw(`name ILIKE ?`, [like(q)]).orWhereRaw(`description ILIKE ?`, [like(q)]).orWhereRaw('similarity(name, ?) > 0.3', [q]))
        .orderByRaw('similarity(name, ?) DESC', [q]).limit(limit).select('code', 'name', 'group_label', 'description');
      return (rows as any[]).map((r) => ({ type: 'workflow', id: r.code, title: r.name, subtitle: r.group_label ?? undefined, link: `/admin/workflow?open=${r.code}` }));
    },
  });
  registerSearchProvider({
    type: 'role', label: 'Roles', permission: 'iam.matrix.view',
    async search(db, _ctx, q, limit) {
      const rows = await db('iam.roles').where((w) => w.whereRaw(`name ILIKE ?`, [like(q)]).orWhereRaw(`short_name ILIKE ?`, [like(q)]).orWhereRaw(`description ILIKE ?`, [like(q)]))
        .limit(limit).select('code', 'name', 'description');
      return (rows as any[]).map((r) => ({ type: 'role', id: r.code, title: r.name, subtitle: r.description, link: `/admin/permissions/${r.code}` }));
    },
  });
  registerSearchProvider({
    type: 'approval', label: 'Documents and approvals', permission: 'workflow.queue.view',
    async search(db, ctx, q, limit) {
      const rows = await db('workflow.instance as i').where((w) => w.where('i.initiator_id', ctx.user.id).orWhereRaw(`EXISTS (SELECT 1 FROM workflow.action a WHERE a.instance_id = i.id AND a.user_id = ?)`, [ctx.user.id])
        .orWhereRaw('? = true', [can(ctx.user, 'audit.event.view_all')]))
        .where((w) => w.whereRaw(`i.document_no ILIKE ?`, [like(q)]).orWhereRaw(`i.title ILIKE ?`, [like(q)]))
        .orderBy('i.started_at', 'desc').limit(limit).select('i.id', 'i.document_no', 'i.title', 'i.state', 'i.document_type');
      return rows.map((r) => ({ type: 'approval', id: r.id, title: r.document_no ?? r.title, subtitle: `${r.document_type} · ${r.state}`, link: `/approvals/${r.id}` }));
    },
  });
}

export async function globalSearch(db: Db, ctx: Ctx, q: string, perType = 5) {
  const term = q.trim();
  if (term.length < 2) return { query: term, groups: [] as { type: string; label: string; hits: SearchHit[] }[] };
  // exact code / QR first
  for (const p of providers.values()) {
    if (p.resolve && can(ctx.user, p.permission)) {
      const hit = await p.resolve(db, ctx, term);
      if (hit) return { query: term, direct: hit, groups: [{ type: p.type, label: p.label, hits: [hit] }] };
    }
  }
  const groups = [];
  for (const p of providers.values()) {
    if (!can(ctx.user, p.permission)) continue;
    const hits = await p.search(db, ctx, term, perType);
    if (hits.length) groups.push({ type: p.type, label: p.label, hits });
  }
  return { query: term, groups };
}
