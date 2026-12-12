import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import type { LanguageItem } from '../../context/LanguageContext';

export interface StaffPrefsValue {
  currencySymbol: string;
  currencyCode: string;
  numberLocale: string;
  dateLocale: string;
  language: LanguageItem;
  isRtl: boolean;
  t: (key: string, paramsOrFallback?: Record<string, string | number> | string) => string;
  formatMoney: (amount: number, opts?: { pdfSafe?: boolean }) => string;
}

const CURRENCY_LOCALES: Record<string, string> = {
  IN: 'en-IN',
  US: 'en-US',
  AE: 'en-AE',
  UK: 'en-GB',
  EU: 'en-IE',
  SG: 'en-SG',
  CA: 'en-CA',
  AU: 'en-AU',
};

const DATE_LOCALES: Record<string, string> = {
  en: 'en-IN',
  ta: 'ta-IN',
  hi: 'hi-IN',
  te: 'te-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
  ar: 'ar-AE',
  fr: 'fr-FR',
  es: 'es-ES',
};

const StaffPrefsContext = createContext<StaffPrefsValue | null>(null);

export function StaffPrefsProvider({
  currencySymbol = '₹',
  currencyCode = 'IN',
  children,
}: {
  currencySymbol?: string;
  currencyCode?: string;
  children: ReactNode;
}): ReactNode {
  const { language, t, isRtl } = useLanguage();
  const numberLocale = CURRENCY_LOCALES[currencyCode] || 'en-IN';
  const dateLocale = DATE_LOCALES[language.code] || 'en-IN';

  const formatMoney = (amount: number, opts?: { pdfSafe?: boolean }): string => {
    const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
    const sym = opts?.pdfSafe && currencySymbol === '₹' ? 'Rs ' : currencySymbol;
    const prefix = sym.length > 1 && !sym.endsWith('$') ? `${sym} ` : sym;
    return `${prefix}${rounded.toLocaleString(numberLocale)}`;
  };

  return (
    <StaffPrefsContext.Provider
      value={{
        currencySymbol,
        currencyCode,
        numberLocale,
        dateLocale,
        language,
        isRtl,
        t,
        formatMoney,
      }}
    >
      {children}
    </StaffPrefsContext.Provider>
  );
}

export function useStaffPrefs(): StaffPrefsValue {
  const ctx = useContext(StaffPrefsContext);
  const { language, t, isRtl } = useLanguage();
  if (ctx) return ctx;
  const dateLocale = DATE_LOCALES[language.code] || 'en-IN';
  return {
    currencySymbol: '₹',
    currencyCode: 'IN',
    numberLocale: 'en-IN',
    dateLocale,
    language,
    isRtl,
    t,
    formatMoney: (amount: number, opts?: { pdfSafe?: boolean }): string => {
      const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
      const sym = opts?.pdfSafe ? 'Rs ' : '₹';
      return `${sym}${rounded.toLocaleString('en-IN')}`;
    },
  };
}
