import { describe, it, expect } from 'vitest';
import { DOCUMENT_TYPES } from '../src/contracts/workflow-defaults.js';
import { GRANTS } from '../src/contracts/permissions.js';

// The engine only offers a step to people whose role holds the step's permission
// (<prefix>.approve / .validate_post / .endorse …). A default route whose roles lack it has
// no eligible approver and every request lands in the exception queue.
const ACTION_PERMISSION: Record<string, string> = { approve: 'approve', endorse: 'endorse', accept: 'approve', validate: 'validate_post', statutory_approve: 'statutory_approve' };

describe('default approval routes', () => {
  for (const t of DOCUMENT_TYPES) {
    const routes = [{ name: 'default', steps: t.steps }, ...(t.variants ?? [])];
    for (const r of routes) {
      for (const step of r.steps) {
        it(`${t.code} / ${r.name} / ${step.name}: a listed role holds the permission`, () => {
          const key = `${t.prefix}.${ACTION_PERMISSION[step.kind ?? 'approve']}`;
          if (!(key in GRANTS)) return; // the engine skips the permission check when the key does not exist
          expect(step.roles.some((role) => (GRANTS[key] as string[]).includes(role)), `${key} is not granted to ${step.roles.join(', ')}`).toBe(true);
        });
      }
    }
  }
});
