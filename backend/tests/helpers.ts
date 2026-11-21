import request from 'supertest';
import '../src/mount-modules.js'; // register Dev B + Dev C routers before createApp()
import { createApp } from '../src/platform/app.js';
import { db } from '../src/platform/db.js';
import { loadMatrix } from '../src/modules/iam/permissions.js';
import { DEMO_PASSWORD } from '../src/seed/demo.js';
import { invalidateUser } from '../src/platform/http.js';
import { resetFailureCounters } from '../src/modules/iam/auth.service.js';
import { syncDocumentTypes } from '../src/modules/workflow/registry.js';
import { loadAuthUser } from '../src/modules/iam/user-loader.js';
import type { Ctx } from '../src/platform/context.js';

export const app = createApp();
export { db, DEMO_PASSWORD };

export async function prepare(): Promise<void> {
  await loadMatrix(db);
  await syncDocumentTypes(db);
  invalidateUser();
  resetFailureCounters();
}

export const DEMO = {
  hamu: 'hamu@demo.kisumu.go.ke', amuo: 'amuo@demo.kisumu.go.ke', dacoHealth: 'daco.health@demo.kisumu.go.ke', dasoHealth: 'daso.health@demo.kisumu.go.ke',
  dacoWater: 'daco.water@demo.kisumu.go.ke', dasoWater: 'daso.water@demo.kisumu.go.ke', val: 'val@demo.kisumu.go.ke', msk: 'msk@demo.kisumu.go.ke',
  proc: 'proc@demo.kisumu.go.ke', facc: 'facc@demo.kisumu.go.ke', facc2: 'facc2@demo.kisumu.go.ke', ia: 'ia@demo.kisumu.go.ke', df: 'df@demo.kisumu.go.ke',
  cecm: 'cecm@demo.kisumu.go.ke', gov: 'gov@demo.kisumu.go.ke', ict: 'ict@demo.kisumu.go.ke', cust: 'cust@demo.kisumu.go.ke',
} as const;

export type Agent = ReturnType<typeof request.agent>;

export async function loginAs(email: string, password = DEMO_PASSWORD): Promise<Agent> {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`login ${email} failed: ${res.status} ${JSON.stringify(res.body)}`);
  return agent;
}

/** Step-up (password re-entry when MFA is off) so e-signature / sensitive routes pass. */
export async function stepUp(agent: Agent, password = DEMO_PASSWORD): Promise<void> {
  const r = await agent.post('/api/v1/auth/step-up').send({ password });
  if (r.status !== 200) throw new Error(`step-up failed ${r.status} ${JSON.stringify(r.body)}`);
}

export const userId = async (email: string): Promise<string> => (await db('iam.users').where({ email }).first('id')).id;
export const deptId = async (code: string): Promise<string> => (await db('core.org_unit').where({ code }).first('id')).id;

/** Service-level context for calling engine functions directly. */
export async function ctxFor(email: string, stepUpValid = true): Promise<Ctx> {
  const user = await loadAuthUser(db, await userId(email));
  return { user: user!, sessionId: '00000000-0000-0000-0000-000000000000', requestId: 'test', ip: '127.0.0.1', userAgent: 'vitest', stepUpValid };
}
