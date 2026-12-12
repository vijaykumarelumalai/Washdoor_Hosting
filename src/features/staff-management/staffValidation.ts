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
  if (!v) return '';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'Enter a valid email address.';
}

export function validateBankAccountNo(raw: string): string {
  const v = raw.trim();
  if (!v) return '';
  return /^\d{9,18}$/.test(v) ? '' : 'Account number must be 9 to 18 digits.';
}

export function validateIfscCode(raw: string): string {
  const v = raw.trim().toUpperCase();
  if (!v) return '';
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v) ? '' : 'IFSC must be 11 characters (e.g. SBIN0001234).';
}

export function validateUpiAddress(raw: string): string {
  const v = raw.trim();
  if (!v) return '';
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
