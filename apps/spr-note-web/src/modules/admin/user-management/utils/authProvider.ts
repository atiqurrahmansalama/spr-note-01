/**
 * SPR Note — User Auth Provider Resolver (Single Source of Truth)
 * ================================================================
 * Deterministically resolves how a user authenticates:
 * - 'google': Google OAuth account
 * - 'id': Student / Staff / Guardian ID & Password (no email)
 * - 'phone': Mobile Phone & Password (no email)
 * - 'email': Email & Password
 */

import type { UserRecord } from '../types';

export type CanonicalAuthProvider = 'google' | 'id' | 'phone' | 'email';

export function resolveUserAuthProvider(user?: Partial<UserRecord> | null): CanonicalAuthProvider {
  if (!user) return 'email';

  const explicitResolved = String(user.resolved_auth_provider || '').trim().toLowerCase();
  if (explicitResolved === 'google' || explicitResolved === 'id' || explicitResolved === 'phone' || explicitResolved === 'email') {
    return explicitResolved;
  }

  if (String(user.auth_provider || '').toLowerCase() === 'google') {
    return 'google';
  }

  const emailVal = String(user.email || '').trim();
  if (emailVal) {
    return 'email';
  }

  const identifierVal = String(user.phone_number || '').trim();
  const upperId = identifierVal.toUpperCase();
  const userType = String(user.user_type || user.role?.code || user.role_info?.code || '').toUpperCase();

  if (
    upperId.startsWith('STU-') ||
    upperId.startsWith('STD-') ||
    upperId.startsWith('EMP-') ||
    upperId.startsWith('GRD-') ||
    userType === 'STUDENT'
  ) {
    return 'id';
  }

  const normalizedDigits = identifierVal.replace(/[\s\-+()]/g, '');
  if (normalizedDigits.length >= 6 && /^\d+$/.test(normalizedDigits)) {
    return 'phone';
  }

  return userType === 'GUARDIAN' ? 'id' : 'email';
}

export function getAuthProviderLabel(
  provider: CanonicalAuthProvider,
  t: (key: string, fallback: string) => string
): string {
  switch (provider) {
    case 'google':
      return t('providerGoogle', 'Google');
    case 'id':
      return t('providerId', 'ID & Password');
    case 'phone':
      return t('providerPhone', 'Phone & Password');
    case 'email':
    default:
      return t('providerEmail', 'Email & Password');
  }
}

export function getAuthProviderCsvLabel(user?: Partial<UserRecord> | null): string {
  const provider = resolveUserAuthProvider(user);
  switch (provider) {
    case 'google':
      return 'Google';
    case 'id':
      return 'ID/Password';
    case 'phone':
      return 'Phone/Password';
    case 'email':
    default:
      return 'Email/Password';
  }
}

export function isInstitutionalIdentifier(identifier?: string | null): boolean {
  const val = String(identifier || '').trim().toUpperCase();
  return (
    val.startsWith('STU-') ||
    val.startsWith('STD-') ||
    val.startsWith('EMP-') ||
    val.startsWith('GRD-')
  );
}
