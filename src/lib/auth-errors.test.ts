import { describe, expect, it } from 'vitest';
import { isAuthError } from './auth-errors';

describe('isAuthError', () => {
  it('should return true for known string errors', () => {
    expect(isAuthError('unauthorized')).toBe(true);
    expect(isAuthError('no autenticado')).toBe(true);
    expect(isAuthError('not authenticated')).toBe(true);
    expect(isAuthError('auth session missing!')).toBe(true);
    expect(isAuthError('invalid jwt token')).toBe(true);
    expect(isAuthError('session expired')).toBe(true);
  });

  it('should return true for known Error instances', () => {
    expect(isAuthError(new Error('unauthorized'))).toBe(true);
    expect(isAuthError(new Error('no autenticado'))).toBe(true);
    expect(isAuthError(new Error('not authenticated'))).toBe(true);
    expect(isAuthError(new Error('Auth session missing'))).toBe(true);
    expect(isAuthError(new Error('Invalid JWT signature'))).toBe(true);
    expect(isAuthError(new Error('Session not found'))).toBe(true);
  });

  it('should return true for messages with different casings', () => {
    expect(isAuthError('UNAUTHORIZED')).toBe(true);
    expect(isAuthError('No Autenticado')).toBe(true);
    expect(isAuthError('Not Authenticated')).toBe(true);
    expect(isAuthError('Auth Session Missing')).toBe(true);
    expect(isAuthError('JWT error')).toBe(true);
    expect(isAuthError('SESSION')).toBe(true);
  });

  it('should return false for unrelated string errors', () => {
    expect(isAuthError('internal server error')).toBe(false);
    expect(isAuthError('database connection failed')).toBe(false);
    expect(isAuthError('timeout')).toBe(false);
    expect(isAuthError('not found')).toBe(false);
    expect(isAuthError('bad request')).toBe(false);
  });

  it('should return false for unrelated Error instances', () => {
    expect(isAuthError(new Error('internal server error'))).toBe(false);
    expect(isAuthError(new Error('database connection failed'))).toBe(false);
    expect(isAuthError(new Error('timeout'))).toBe(false);
    expect(isAuthError(new Error('not found'))).toBe(false);
  });

  it('should return false for non-string, non-Error objects', () => {
    expect(isAuthError(null)).toBe(false);
    expect(isAuthError(undefined)).toBe(false);
    expect(isAuthError(123)).toBe(false);
    expect(isAuthError({})).toBe(false);
    expect(isAuthError({ message: 'unauthorized' })).toBe(false);
    expect(isAuthError([])).toBe(false);
    expect(isAuthError(true)).toBe(false);
    expect(isAuthError(false)).toBe(false);
  });
});
