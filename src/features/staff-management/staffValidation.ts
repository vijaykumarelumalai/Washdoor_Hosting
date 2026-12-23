export function cleanPhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits.slice(0, 10);
}

export function isValidMobile10(raw: string): boolean {
  const digits = cleanPhoneInput(raw);
  return /^[6-9]\d{9}$/.test(digits);
}

export function validateEmailAddress(raw: string): string {
  const v = raw.trim();
  if (!v || v.includes('*') || v.includes('•')) return '';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'Enter a valid email address.';
}

export function validateBankAccountNo(raw: string): string {
  const v = raw.trim();
  if (!v || v.includes('*') || v.includes('•')) return '';
  return /^\d{9,18}$/.test(v) ? '' : 'Account number must be 9 to 18 digits.';
}

export function validateIfscCode(raw: string): string {
  const v = raw.trim().toUpperCase();
  if (!v || v.includes('*') || v.includes('•')) return '';
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v) ? '' : 'IFSC must be 11 characters (e.g. SBIN0001234).';
}

const BANK_IFSC_PREFIXES: [RegExp, string][] = [
  [/^(sbi|state bank( of india)?)$/, 'SBIN'],
  [/^indian bank$/, 'IDIB'],
  [/^(iob|indian overseas bank)$/, 'IOBA'],
  [/^hdfc( bank)?$/, 'HDFC'],
  [/^icici( bank)?$/, 'ICIC'],
  [/^axis( bank)?$/, 'UTIB'],
  [/^canara( bank)?$/, 'CNRB'],
  [/^(bob|bank of baroda)$/, 'BARB'],
  [/^(pnb|punjab national bank)$/, 'PUNB'],
  [/^union bank( of india)?$/, 'UBIN'],
];

/** Flags an IFSC that belongs to a different bank. Bank names not listed are not checked. */
export function validateIfscBank(bankName: string, ifsc: string): string {
  const name = bankName.trim().toLowerCase().replace(/\s+/g, ' ');
  const code = ifsc.trim().toUpperCase();
  const match = BANK_IFSC_PREFIXES.find(([pattern]) => pattern.test(name));
  if (!match || !code || code.startsWith(match[1])) return '';
  return `IFSC for ${bankName.trim()} must start with ${match[1]}.`;
}

export function validateUpiAddress(raw: string): string {
  const v = raw.trim();
  if (!v || v.includes('*') || v.includes('•')) return '';
  return /^[^\s@]+@[^\s@]+$/.test(v) ? '' : 'Enter a valid UPI ID (e.g. name@upi).';
}

export function validateUanNumber(raw: string, pfApplicable?: 'Yes' | 'No'): string {
  const v = raw.replace(/\D/g, '');
  if (!v) {
    return pfApplicable === 'Yes' ? 'UAN number is required when PF is applicable.' : '';
  }
  return /^\d{12}$/.test(v) ? '' : 'UAN number must be 12 digits.';
}

export function validateEsiNumber(raw: string, esiApplicable?: 'Yes' | 'No'): string {
  const v = raw.replace(/\D/g, '');
  if (!v) {
    return esiApplicable === 'Yes' ? 'ESI number is required when ESI is applicable.' : '';
  }
  return /^\d{10,17}$/.test(v) ? '' : 'ESI number must be 10 to 17 digits.';
}

/**
 * Normalizes manual numeric text input: keeps digits and at most one decimal point,
 * strips leading zeros before integer digits (e.g., "012" -> "12", "00" -> "0", ".5" -> "0.5").
 */
export function sanitizeNumericAmountInput(raw: string): string {
  const cleaned = raw.replace(/[^\d.]/g, '');
  const dotIdx = cleaned.indexOf('.');
  const normalized =
    dotIdx === -1
      ? cleaned
      : `${cleaned.slice(0, dotIdx)}.${cleaned.slice(dotIdx + 1).replace(/\./g, '')}`;
  if (!normalized) return '';
  if (normalized.startsWith('.')) return `0${normalized}`;
  return normalized.replace(/^0+(?=\d)/, '');
}
