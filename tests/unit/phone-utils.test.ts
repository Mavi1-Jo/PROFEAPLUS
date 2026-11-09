import { describe, it, expect } from 'vitest';
import {
  normalizePhoneNumber,
  maskPhoneNumber,
  buildWhatsAppDeepLink,
} from '@/lib/communications/phone-utils';

describe('phone-utils — Normalization & Formatting', () => {
  describe('Chile (+56 9) Normalization', () => {
    it('normalizes standard formatted mobile +56 9 1234 5678', () => {
      const res = normalizePhoneNumber('+56 9 1234 5678', 'CL');
      expect(res.valid).toBe(true);
      expect(res.normalized).toBe('56912345678');
      expect(res.formatted).toBe('+56 9 1234 5678');
      expect(res.masked).toBe('+56 9 **** 5678');
    });

    it('normalizes national 9-digit format 912345678', () => {
      const res = normalizePhoneNumber('912345678', 'CL');
      expect(res.valid).toBe(true);
      expect(res.normalized).toBe('56912345678');
    });

    it('normalizes compact format 56912345678', () => {
      const res = normalizePhoneNumber('56912345678', 'CL');
      expect(res.valid).toBe(true);
      expect(res.normalized).toBe('56912345678');
    });

    it('normalizes 8-digit mobile without leading 9 (e.g. 12345678)', () => {
      const res = normalizePhoneNumber('12345678', 'CL');
      expect(res.valid).toBe(true);
      expect(res.normalized).toBe('56912345678');
    });

    it('rejects phone numbers with letters', () => {
      const res = normalizePhoneNumber('+56 9 1234 ABCD', 'CL');
      expect(res.valid).toBe(false);
      expect(res.error).toContain('letras');
    });

    it('rejects phone numbers that are too short', () => {
      const res = normalizePhoneNumber('12345', 'CL');
      expect(res.valid).toBe(false);
      expect(res.error).toContain('corto');
    });

    it('rejects phone numbers that are too long', () => {
      const res = normalizePhoneNumber('569123456789012345', 'CL');
      expect(res.valid).toBe(false);
      expect(res.error).toContain('largo');
    });

    it('handles empty or whitespace-only inputs gracefully', () => {
      const resNull = normalizePhoneNumber(null, 'CL');
      expect(resNull.valid).toBe(false);

      const resEmpty = normalizePhoneNumber('', 'CL');
      expect(resEmpty.valid).toBe(false);

      const resSpaces = normalizePhoneNumber('   ', 'CL');
      expect(resSpaces.valid).toBe(false);
    });
  });

  describe('International Normalization', () => {
    it('normalizes international numbers with country prefix', () => {
      // Argentina +54 9 11 1234 5678
      const resAR = normalizePhoneNumber('+54 9 11 1234 5678', 'AR');
      expect(resAR.valid).toBe(true);
      expect(resAR.normalized).toBe('5491112345678');

      // Peru +51 987 654 321
      const resPE = normalizePhoneNumber('+51 987 654 321', 'PE');
      expect(resPE.valid).toBe(true);
      expect(resPE.normalized).toBe('51987654321');
    });
  });

  describe('Masking for Privacy', () => {
    it('masks phone numbers preserving only the last 4 digits', () => {
      expect(maskPhoneNumber('+56 9 1234 5678')).toBe('+56 9 **** 5678');
      expect(maskPhoneNumber('987654321')).toBe('+56 9 **** 4321');
    });
  });

  describe('WhatsApp Deep-Link Construction', () => {
    it('builds a valid wa.me URI with proper encoding for spaces, accents and newlines', () => {
      const message = 'Estimado/a Apoderado/a:\n\nLe comunico que Juan rindió su evaluación.\nSaludos.';
      const res = buildWhatsAppDeepLink({
        phone: '+56 9 1234 5678',
        message,
      });

      expect(res.valid).toBe(true);
      expect(res.phoneNormalized).toBe('56912345678');
      expect(res.url).toBe(
        `https://wa.me/56912345678?text=${encodeURIComponent(message)}`
      );
      expect(res.url).toContain('https://wa.me/56912345678');
      expect(res.url).toContain('%0A'); // Newlines encoded
    });

    it('rejects deep link construction if phone is invalid', () => {
      const res = buildWhatsAppDeepLink({
        phone: 'invalid',
        message: 'Hola apoderado',
      });
      expect(res.valid).toBe(false);
      expect(res.url).toBeUndefined();
    });

    it('rejects deep link construction if message is empty', () => {
      const res = buildWhatsAppDeepLink({
        phone: '+56 9 1234 5678',
        message: '   ',
      });
      expect(res.valid).toBe(false);
      expect(res.error).toContain('vacío');
    });

    it('detects and warns if message contains Chilean RUT (PII guardrail)', () => {
      const res = buildWhatsAppDeepLink({
        phone: '+56 9 1234 5678',
        message: 'Aviso para el alumno RUT 19.876.543-2 sobre reunión.',
      });
      expect(res.valid).toBe(true);
      expect(res.warnings).toBeDefined();
      expect(res.warnings?.[0]).toContain('RUT');
    });
  });
});
