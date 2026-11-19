import type { Request } from 'express';
import type { RoleCode, ScopeType } from '../contracts/roles.js';

export interface RoleGrant {
  role: RoleCode;
  scopeType: ScopeType;
  scopeIds: string[];
  /** Set when this grant is borrowed through an approved delegation. */
  actingFor?: string;
  actingForName?: string;
}

export interface ExtraGrant {
  permissionKey: string;
  scopeType: ScopeType;
  scopeIds: string[];
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  status: string;
  mfaEnabled: boolean;
  mustChangePassword: boolean;
  homeUnitId: string | null;
  grants: RoleGrant[];
  extraGrants: ExtraGrant[];
  /** Compat with PR #1 PermissionUser */
  roles: RoleCode[];
  department_id?: string;
  store_ids?: string[];
  sessionId?: string;
}

export interface RequestMeta {
  requestId: string;
  ip: string;
  userAgent: string;
  deviceId?: string;
}

export interface Ctx extends RequestMeta {
  user: AuthUser;
  sessionId: string;
  /** True when MFA / password was re-entered recently enough for a sensitive action. */
  stepUpValid: boolean;
  /** Set while the session may only call the auth endpoints that clear the requirement. */
  pending?: 'mfa' | 'mfa_enrol' | 'password';
}

export type AuthedRequest = Request & { ctx: Ctx };
export type MaybeAuthedRequest = Request & { ctx?: Ctx; meta: RequestMeta; id: string };
