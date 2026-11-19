import { hash, verify } from '@node-rs/argon2';
import type { Db } from '../../platform/db.js';

// Argon2id (algorithm 2). OWASP-style parameters.
const OPTS = { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export const hashPassword = (pw: string): Promise<string> => hash(pw, OPTS);
export async function verifyPassword(stored: string, pw: string): Promise<boolean> {
  try {
    return await verify(stored, pw);
  } catch {
    return false;
  }
}

// Small bundled breached/common list so the check works offline (County data centre).
// Swap in a larger list file via BREACHED_PASSWORDS_FILE if the County supplies one.
const COMMON = new Set(
  `password,password1,password12,password123,password1234,passw0rd123,12345678,123456789,1234567890,12345678910,qwerty123,
qwertyuiop,qwerty12345,iloveyou123,admin123,admin1234,administrator,welcome123,welcome1234,letmein123,changeme123,
changeme1234,abc123456,abcd1234,abcd12345,1q2w3e4r5t,1qaz2wsx3edc,zaq12wsx,monkey1234,dragon1234,football123,
baseball123,master1234,sunshine123,princess123,trustno1234,kisumu123,kisumu1234,kisumu2026,kisumu@2026,kisumu@123,
kenya123,kenya1234,kenya2026,county123,county1234,asset123,assets123,asset1234,harambee123,nairobi123,nyanza123,
password!234,p@ssw0rd1234,p@ssword123,p@ssw0rd123,welcome@123,admin@123,admin@1234,qwerty@123,123456789012,111111111111,
000000000000,aaaaaaaaaaaa,123123123123,iloveyou1234`
    .split(/[\s,]+/)
    .filter(Boolean),
);

export interface PolicyContext {
  email?: string;
  fullName?: string;
}

export function passwordProblems(pw: string, who: PolicyContext = {}): string[] {
  const out: string[] = [];
  if (pw.length < 12) out.push('Use at least 12 characters');
  if (pw.length > 128) out.push('Use at most 128 characters');
  const lower = pw.toLowerCase();
  if (COMMON.has(lower)) out.push('This password is too common or has appeared in known breaches');
  if (/^(.)\1+$/.test(pw)) out.push('Do not repeat a single character');
  const local = who.email?.split('@')[0]?.toLowerCase();
  if (local && local.length >= 4 && lower.includes(local)) out.push('Do not include your email name');
  for (const part of (who.fullName ?? '').toLowerCase().split(/\s+/)) {
    if (part.length >= 4 && lower.includes(part)) {
      out.push('Do not include your name');
      break;
    }
  }
  return out;
}

/** Last 5 passwords cannot be reused. */
export async function wasRecentlyUsed(db: Db, userId: string, pw: string): Promise<boolean> {
  const rows = await db('iam.password_history').where({ user_id: userId }).orderBy('id', 'desc').limit(5);
  for (const r of rows) if (await verifyPassword(r.password_hash, pw)) return true;
  return false;
}
