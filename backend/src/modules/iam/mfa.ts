import { generateSecret, generateURI, verifySync } from 'otplib';
import QRCode from 'qrcode';
import type { Db } from '../../platform/db.js';
import { decryptField, encryptField, randomToken, sha256 } from '../../platform/crypto.js';
import { AppError, ErrorCode } from '../../platform/errors.js';

const ISSUER = 'Kisumu County IAMRS';

export function checkTotp(secret: string, code: string): boolean {
  const token = code.replace(/\s/g, '');
  if (!/^\d{6}$/.test(token)) return false;
  try {
    return verifySync({ secret, token, strategy: 'totp', epochTolerance: 30 }).valid;
  } catch {
    return false;
  }
}

export async function beginEnrolment(db: Db, user: { id: string; email: string }) {
  const secret = generateSecret();
  await db('iam.users').where({ id: user.id }).update({ mfa_secret_enc: encryptField(secret), mfa_enabled: false });
  const uri = generateURI({ strategy: 'totp', issuer: ISSUER, label: user.email, secret });
  return { secret, otpauthUri: uri, qrDataUrl: await QRCode.toDataURL(uri, { margin: 1, width: 220 }) };
}

export async function confirmEnrolment(db: Db, userId: string, code: string): Promise<string[]> {
  const u = await db('iam.users').where({ id: userId }).first();
  if (!u?.mfa_secret_enc) throw new AppError(409, 'Start MFA enrolment first', ErrorCode.INVALID_STATE);
  if (!checkTotp(decryptField(u.mfa_secret_enc), code)) {
    throw new AppError(400, 'That code is not valid. Check your authenticator app and try again.', ErrorCode.VALIDATION_ERROR);
  }
  const recovery = Array.from({ length: 10 }, () => randomToken(6));
  await db('iam.users')
    .where({ id: userId })
    .update({ mfa_enabled: true, mfa_recovery_hashes: JSON.stringify(recovery.map((r) => sha256(r))) });
  return recovery;
}

export async function verifyMfaCode(db: Db, userId: string, code: string): Promise<'totp' | 'recovery' | null> {
  const u = await db('iam.users').where({ id: userId }).first();
  if (!u?.mfa_enabled || !u.mfa_secret_enc) return null;
  if (checkTotp(decryptField(u.mfa_secret_enc), code)) return 'totp';
  const hashes: string[] = u.mfa_recovery_hashes ?? [];
  const h = sha256(code.trim());
  if (hashes.includes(h)) {
    await db('iam.users')
      .where({ id: userId })
      .update({ mfa_recovery_hashes: JSON.stringify(hashes.filter((x) => x !== h)) });
    return 'recovery';
  }
  return null;
}

export const resetMfa = (db: Db, userId: string) =>
  db('iam.users').where({ id: userId }).update({ mfa_enabled: false, mfa_secret_enc: null, mfa_recovery_hashes: '[]' });
