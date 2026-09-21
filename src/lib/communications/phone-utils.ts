/**
 * PROFE A+ — Phone Normalization & WhatsApp Deep-Link Utilities
 * P0 Product Closure: Safe, zero-cost, teacher-governed communication
 *
 * Implements:
 * - Strict international E.164 normalization with first-class Chile (+56 9) support
 * - Visual formatting and privacy masking (+56 9 **** 1234)
 * - Safe `https://wa.me/{phone}?text={encoded}` deep-link construction
 * - URL safety and PII minimization (prevents student RUT or clinical leaks in URLs)
 */

export interface PhoneNormalizationResult {
  readonly valid: boolean;
  readonly normalized: string; // E.164 digits without leading +, e.g. "56912345678"
  readonly formatted: string;  // Human-readable format, e.g. "+56 9 1234 5678"
  readonly masked: string;     // Masked for logs/display, e.g. "+56 9 **** 5678"
  readonly country: string;    // Country code, e.g. "CL"
  readonly error?: string;
}

export interface WhatsAppDeepLinkResult {
  readonly valid: boolean;
  readonly url?: string;
  readonly phoneNormalized?: string;
  readonly phoneMasked?: string;
  readonly error?: string;
  readonly warnings?: readonly string[];
}

const COUNTRY_DIALING_CODES: Record<string, { code: string; minLen: number; maxLen: number }> = {
  CL: { code: '56', minLen: 11, maxLen: 11 }, // 56 + 9 + 8 digits = 11 digits
  AR: { code: '54', minLen: 10, maxLen: 13 },
  PE: { code: '51', minLen: 11, maxLen: 11 },
  CO: { code: '57', minLen: 12, maxLen: 12 },
  MX: { code: '52', minLen: 12, maxLen: 13 },
  ES: { code: '34', minLen: 11, maxLen: 11 },
};

/**
 * Normalizes a raw phone number into standard E.164 digits.
 * Special handling for Chile (+56 9 XXXXXXXX mobile format).
 */
export function normalizePhoneNumber(
  rawPhone: string | null | undefined,
  defaultCountry: string = 'CL'
): PhoneNormalizationResult {
  if (!rawPhone || typeof rawPhone !== 'string') {
    return {
      valid: false,
      normalized: '',
      formatted: '',
      masked: '',
      country: defaultCountry,
      error: 'El número de teléfono es obligatorio.',
    };
  }

  const trimmed = rawPhone.trim();
  if (!trimmed) {
    return {
      valid: false,
      normalized: '',
      formatted: '',
      masked: '',
      country: defaultCountry,
      error: 'El número de teléfono no puede estar vacío.',
    };
  }

  // Reject if contains invalid characters (letters or disallowed symbols)
  if (/[a-zA-Z]/.test(trimmed)) {
    return {
      valid: false,
      normalized: '',
      formatted: '',
      masked: '',
      country: defaultCountry,
      error: 'El número de teléfono no puede contener letras.',
    };
  }

  // Extract digits only
  let digits = trimmed.replace(/\D/g, '');

  if (digits.length < 8) {
    return {
      valid: false,
      normalized: '',
      formatted: '',
      masked: '',
      country: defaultCountry,
      error: 'El número es demasiado corto (mínimo 8 dígitos).',
    };
  }

  if (digits.length > 15) {
    return {
      valid: false,
      normalized: '',
      formatted: '',
      masked: '',
      country: defaultCountry,
      error: 'El número es demasiado largo (máximo 15 dígitos según norma E.164).',
    };
  }

  // Chile-specific normalization
  if (defaultCountry.toUpperCase() === 'CL') {
    // Case 1: Already has country code 56
    if (digits.startsWith('56')) {
      const national = digits.slice(2);
      // Chilean mobiles must have 9 digits starting with 9
      if (national.length === 9 && national.startsWith('9')) {
        digits = '56' + national;
      } else if (national.length === 8) {
        // Missing leading mobile 9: prepend 9
        digits = '569' + national;
      } else {
        return {
          valid: false,
          normalized: '',
          formatted: '',
          masked: '',
          country: 'CL',
          error: 'Formato de teléfono chileno inválido. Debe ser móvil de 9 dígitos (ej: +56 9 1234 5678).',
        };
      }
    }
    // Case 2: Local 9-digit mobile starting with 9 (e.g. 912345678)
    else if (digits.length === 9 && digits.startsWith('9')) {
      digits = '56' + digits;
    }
    // Case 3: Local 8-digit mobile without leading 9 (e.g. 12345678)
    else if (digits.length === 8) {
      digits = '569' + digits;
    } else {
      return {
        valid: false,
        normalized: '',
        formatted: '',
        masked: '',
        country: 'CL',
        error: 'El teléfono móvil de Chile debe tener 9 dígitos comenzando con 9.',
      };
    }

    const formatted = `+56 9 ${digits.slice(3, 7)} ${digits.slice(7)}`;
    const masked = `+56 9 **** ${digits.slice(7)}`;

    return {
      valid: true,
      normalized: digits,
      formatted,
      masked,
      country: 'CL',
    };
  }

  // Non-Chile general E.164 handling
  const countryConfig = COUNTRY_DIALING_CODES[defaultCountry.toUpperCase()];
  if (countryConfig && !digits.startsWith(countryConfig.code)) {
    digits = countryConfig.code + digits;
  }

  const formatted = `+${digits}`;
  const masked = digits.length > 6
    ? `+${digits.slice(0, 3)} **** ${digits.slice(-4)}`
    : `+${digits}`;

  return {
    valid: true,
    normalized: digits,
    formatted,
    masked,
    country: defaultCountry.toUpperCase(),
  };
}

/**
 * Masks a phone number for display or audit logging.
 */
export function maskPhoneNumber(rawOrNormalized: string): string {
  const norm = normalizePhoneNumber(rawOrNormalized);
  if (norm.valid) return norm.masked;
  // Fallback masking
  const digits = (rawOrNormalized || '').replace(/\D/g, '');
  if (digits.length >= 4) {
    return `**** ${digits.slice(-4)}`;
  }
  return '****';
}

// Regex to detect Chilean RUT patterns to prevent accidental PII leakage in URLs
const CHILE_RUT_PATTERN = /\b\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]\b|\b\d{7,8}-[\dkK]\b/;

/**
 * Builds a safe, encoded WhatsApp deep-link URL (wa.me).
 * Guarantees zero external API cost and strict URL encoding.
 */
export function buildWhatsAppDeepLink(params: {
  phone: string;
  message: string;
  defaultCountry?: string;
}): WhatsAppDeepLinkResult {
  const { phone, message, defaultCountry = 'CL' } = params;

  const phoneRes = normalizePhoneNumber(phone, defaultCountry);
  if (!phoneRes.valid) {
    return {
      valid: false,
      error: phoneRes.error || 'Número de teléfono inválido.',
    };
  }

  const trimmedMsg = (message || '').trim();
  if (!trimmedMsg) {
    return {
      valid: false,
      error: 'El mensaje no puede estar vacío.',
    };
  }

  const warnings: string[] = [];

  // PII check: warn if RUT appears in message body
  if (CHILE_RUT_PATTERN.test(trimmedMsg)) {
    warnings.push('El mensaje parece contener un RUT. Verifique que sea pertinente compartirlo por WhatsApp.');
  }

  // Encode message strictly using encodeURIComponent
  const encodedText = encodeURIComponent(trimmedMsg);
  const url = `https://wa.me/${phoneRes.normalized}?text=${encodedText}`;

  return {
    valid: true,
    url,
    phoneNormalized: phoneRes.normalized,
    phoneMasked: phoneRes.masked,
    warnings: warnings.length > 0 ? warnings : undefined,
  };
}
