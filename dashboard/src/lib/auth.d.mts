export const AUTH_COOKIE_NAME: string;
export const SESSION_TTL_SECONDS: number;

export interface AuthConfig {
  configured: boolean;
  authId: string;
  authPassword: string;
  sessionSecret: string;
}

export type SessionVerificationResult =
  | { valid: true; authId: string; expiresAt: number }
  | { valid: false };

export function getAuthConfig(
  env?: Record<string, string | undefined>
): AuthConfig;

export function verifyCredentials(
  inputId: string,
  inputPassword: string,
  config: AuthConfig
): boolean;

export function createSessionToken(
  authId: string,
  secret: string,
  nowMs?: number,
  ttlSeconds?: number
): string;

export function verifySessionToken(
  token: string | undefined | null,
  config: AuthConfig,
  nowMs?: number
): SessionVerificationResult;

export function sanitizeNextPath(nextParam: string | null | undefined): string;
