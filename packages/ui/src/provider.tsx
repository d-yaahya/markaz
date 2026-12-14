/** Locale, direction and built-in component text for everything inside it. */
import {
  createFormatter,
  createI18n,
  directionOf,
  mergeMessages,
  type Formatter,
  type I18n,
  type Messages,
} from '@markaz/core';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { uiMessages } from './messages.ts';

interface MarkazContextValue {
  locale: string;
  dir: 'rtl' | 'ltr';
  i18n: I18n;
  format: Formatter;
}

const MarkazContext = createContext<MarkazContextValue | null>(null);

export interface MarkazProviderProps {
  locale?: string | undefined;
  /** App messages, merged over the built-in ones per language. */
  messages?: Record<string, Messages> | undefined;
  numerals?: 'latn' | 'arab' | undefined;
  children: ReactNode;
}

export function MarkazProvider({
  locale = 'ar-SA',
  messages = {},
  numerals = 'latn',
  children,
}: MarkazProviderProps) {
  const value = useMemo(() => {
    const merged: Record<string, Messages> = {};
    for (const lang of new Set([...Object.keys(uiMessages), ...Object.keys(messages)]))
      merged[lang] = mergeMessages(
        (uiMessages as Record<string, Messages | undefined>)[lang] ?? {},
        messages[lang] ?? {},
      );
    const dir = directionOf(locale);
    return {
      locale,
      dir,
      i18n: createI18n({ locale, messages: merged, numerals }),
      format: createFormatter({ locale, numerals }),
    };
  }, [locale, messages, numerals]);
  return (
    <MarkazContext.Provider value={value}>
      <div dir={value.dir} lang={locale} className="mk-root">
        {children}
      </div>
    </MarkazContext.Provider>
  );
}

const fallback: MarkazContextValue = (() => {
  const locale = 'ar-SA';
  return {
    locale,
    dir: 'rtl',
    i18n: createI18n({ locale, messages: uiMessages }),
    format: createFormatter({ locale }),
  };
})();

export function useMarkaz(): MarkazContextValue {
  return useContext(MarkazContext) ?? fallback;
}

/** Translate with the provider's catalogs. */
export function useT(): I18n['t'] {
  return useMarkaz().i18n.t;
}
