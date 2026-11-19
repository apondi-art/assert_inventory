import type { Db } from '../platform/db.js';
import { hashPassword } from '../modules/iam/passwords.js';
import type { RoleCode } from '../contracts/roles.js';

export const DEMO_PASSWORD = 'Demo@Kisumu#2026';

interface DemoUser { email: string; name: string; title: string; roles: { role: RoleCode; dept?: string; store?: string }[] }

const USERS: DemoUser[] = [
  { email: 'hamu@demo.kisumu.go.ke', name: 'Achieng Odhiambo', title: 'Head of Asset Management Unit', roles: [{ role: 'HAMU' }] },
  { email: 'amuo@demo.kisumu.go.ke', name: 'Brian Otieno', title: 'AMU Officer', roles: [{ role: 'AMUO' }] },
  { email: 'daco.health@demo.kisumu.go.ke', name: 'Dr. Grace Atieno', title: 'Accounting Officer, Health', roles: [{ role: 'DACO', dept: 'HEALTH' }] },
  { email: 'daso.health@demo.kisumu.go.ke', name: 'Peter Owino', title: 'Asset Officer, Health', roles: [{ role: 'DASO', dept: 'HEALTH' }] },
  { email: 'daco.water@demo.kisumu.go.ke', name: 'Joyce Akinyi', title: 'Accounting Officer, Water', roles: [{ role: 'DACO', dept: 'WATER' }] },
  { email: 'daso.water@demo.kisumu.go.ke', name: 'Collins Onyango', title: 'Asset Officer, Water', roles: [{ role: 'DASO', dept: 'WATER' }] },
  { email: 'val@demo.kisumu.go.ke', name: 'Samuel Ouma', title: 'Valuer', roles: [{ role: 'VAL' }] },
  { email: 'msk@demo.kisumu.go.ke', name: 'Mercy Adhiambo', title: 'Main County Storekeeper', roles: [{ role: 'MSK', store: 'MAINSTORE' }] },
  { email: 'proc@demo.kisumu.go.ke', name: 'Kevin Odongo', title: 'Procurement Officer', roles: [{ role: 'PROC' }] },
  { email: 'facc@demo.kisumu.go.ke', name: 'Lilian Awuor', title: 'Finance Accountant', roles: [{ role: 'FACC' }] },
  { email: 'facc2@demo.kisumu.go.ke', name: 'Nelson Okoth', title: 'Finance Accountant', roles: [{ role: 'FACC' }] },
  { email: 'ia@demo.kisumu.go.ke', name: 'Rose Anyango', title: 'Internal Audit', roles: [{ role: 'IA' }] },
  { email: 'df@demo.kisumu.go.ke', name: 'Dennis Omondi', title: 'Director Finance', roles: [{ role: 'DF' }] },
  { email: 'cecm@demo.kisumu.go.ke', name: 'Hon. Tabitha Auma', title: 'CECM Finance', roles: [{ role: 'CECM' }] },
  { email: 'gov@demo.kisumu.go.ke', name: 'H.E. the Governor', title: 'Governor', roles: [{ role: 'GOV' }] },
  { email: 'ict@demo.kisumu.go.ke', name: 'Victor Wanjala', title: 'ICT System Administrator', roles: [{ role: 'ICT' }] },
  { email: 'cust@demo.kisumu.go.ke', name: 'Faith Nyawira', title: 'Nurse in Charge', roles: [{ role: 'CUST', dept: 'HEALTH' }] },
];

/** Demo accounts (SEED=demo). One per role; two departments so department scoping is visible. Never use in production. */
export async function seedDemo(db: Db): Promise<void> {
  const hash = await hashPassword(DEMO_PASSWORD);
  for (const u of USERS) {
    const existing = await db('iam.users').where({ email: u.email }).first('id');
    if (existing) continue;
    const homeCode = u.roles[0]?.dept;
    const home = homeCode ? await db('core.org_unit').where({ code: homeCode }).first('id') : null;
    const [row] = await db('iam.users').insert({ email: u.email, full_name: u.name, job_title: u.title, password_hash: hash, status: 'active', must_change_password: false, home_unit_id: home?.id ?? null, password_changed_at: db.fn.now() }).returning('id');
    await db('iam.password_history').insert({ user_id: row.id, password_hash: hash });
    for (const r of u.roles) {
      let scopeType = 'county';
      let scopeIds: string[] = [];
      if (r.dept) { scopeType = r.role === 'CUST' ? 'own' : 'department'; scopeIds = r.role === 'CUST' ? [] : [(await db('core.org_unit').where({ code: r.dept }).first('id')).id]; }
      else if (r.store) { scopeType = 'store'; scopeIds = [(await db('core.org_unit').where({ code: r.store }).first('id')).id]; }
      else if (r.role === 'ICT') scopeType = 'none';
      await db('iam.user_roles').insert({ user_id: row.id, role_code: r.role, scope_type: scopeType, scope_ids: scopeIds });
    }
  }
  // demo stations and stores so org screens are not empty
  const health = await db('core.org_unit').where({ code: 'HEALTH' }).first('id');
  for (const [code, name, kind] of [['JOOTRH', 'Jaramogi Oginga Odinga Teaching & Referral Hospital', 'station'], ['HEALTHSTORE', 'Health Department Store', 'store']] as const) {
    await db('core.org_unit').insert({ kind, code, name, parent_id: health.id }).onConflict(['kind', 'code']).ignore();
  }
}
