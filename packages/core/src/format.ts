/** Locale-aware formatting on top of Intl, with Hijri support and region defaults. */
import { saudiDefaults, type RegionDefaults } from './region.ts';

export interface FormatOptions {
  locale?: string | undefined;
  numerals?: 'latn' | 'arab' | undefined;
  calendar?: 'gregory' | 'islamic-umalqura' | undefined;
  timeZone?: string | undefined;
  currency?: string | undefined;
}

export type DateStyle = 'short' | 'medium' | 'long' | 'full';

export interface Formatter {
  number: (n: number, o?: Intl.NumberFormatOptions) => string;
  percent: (ratio: number, fractionDigits?: number) => string;
  currency: (amount: number, currency?: string) => string;
  compact: (n: number) => string;
  date: (d: Date | string | number, style?: DateStyle, calendar?: FormatOptions['calendar']) => string;
  dateTime: (d: Date | string | number, style?: DateStyle) => string;
  time: (d: Date | string | number) => string;
  /** Hijri and Gregorian together, e.g. for official letters. */
  dual: (d: Date | string | number, style?: DateStyle) => string;
  relative: (d: Date | string | number, now?: Date) => string;
  unit: (value: number, unit: Unit) => string;
  fileSize: (bytes: number) => string;
  list: (items: string[], type?: 'conjunction' | 'disjunction') => string;
}

/** Intl units plus area and volume, which Intl does not sanction. */
export type Unit =
  | 'meter'
  | 'kilometer'
  | 'kilogram'
  | 'liter'
  | 'hour'
  | 'day'
  | 'week'
  | 'month'
  | 'percent'
  | 'square-meter'
  | 'cubic-meter';

const customUnits: Record<string, { ar: string; en: string }> = {
  'square-meter': { ar: 'م²', en: 'm²' },
  'cubic-meter': { ar: 'م³', en: 'm³' },
};

const toDate = (d: Date | string | number): Date => (d instanceof Date ? d : new Date(d));

export function createFormatter(
  options: FormatOptions = {},
  region: RegionDefaults = saudiDefaults,
): Formatter {
  const locale = options.locale ?? region.locale;
  const numerals = options.numerals ?? region.numerals;
  const timeZone = options.timeZone ?? region.timeZone;
  const calendarDefault = options.calendar ?? region.calendar;
  const currencyDefault = options.currency ?? region.currency;
  const tag = (calendar?: string): string => `${locale}-u-nu-${numerals}${calendar ? `-ca-${calendar}` : ''}`;
  const lang = locale.split('-')[0] === 'ar' ? 'ar' : 'en';

  const number = (n: number, o?: Intl.NumberFormatOptions): string =>
    new Intl.NumberFormat(tag(), o).format(n);
  const date = (d: Date | string | number, style: DateStyle = 'medium', calendar = calendarDefault): string =>
    new Intl.DateTimeFormat(tag(calendar), { dateStyle: style, timeZone }).format(toDate(d));

  return {
    number,
    percent: (ratio, fractionDigits = 0) =>
      number(ratio, { style: 'percent', maximumFractionDigits: fractionDigits }),
    currency: (amount, currency = currencyDefault) => number(amount, { style: 'currency', currency }),
    compact: (n) => number(n, { notation: 'compact' }),
    date,
    dateTime: (d, style = 'medium') =>
      new Intl.DateTimeFormat(tag(calendarDefault), {
        dateStyle: style,
        timeStyle: 'short',
        timeZone,
      }).format(toDate(d)),
    time: (d) => new Intl.DateTimeFormat(tag(), { timeStyle: 'short', timeZone }).format(toDate(d)),
    dual: (d, style = 'long') => `${date(d, style, 'islamic-umalqura')} (${date(d, style, 'gregory')})`,
    relative: (d, now = new Date()) => {
      const diff = (toDate(d).getTime() - now.getTime()) / 1000;
      const rtf = new Intl.RelativeTimeFormat(tag(), { numeric: 'auto' });
      const steps: [Intl.RelativeTimeFormatUnit, number][] = [
        ['year', 31536000],
        ['month', 2592000],
        ['week', 604800],
        ['day', 86400],
        ['hour', 3600],
        ['minute', 60],
      ];
      for (const [unit, secs] of steps)
        if (Math.abs(diff) >= secs) return rtf.format(Math.round(diff / secs), unit);
      return rtf.format(Math.round(diff), 'second');
    },
    unit: (value, unit) => {
      const custom = customUnits[unit];
      return custom
        ? `${number(value)} ${custom[lang]}`
        : number(value, { style: 'unit', unit, unitDisplay: 'short' });
    },
    fileSize: (bytes) => {
      const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const;
      let i = 0;
      let v = bytes;
      while (v >= 1024 && i < units.length - 1) {
        v /= 1024;
        i++;
      }
      return number(v, {
        style: 'unit',
        unit: units[i] ?? 'byte',
        unitDisplay: 'short',
        maximumFractionDigits: 1,
      });
    },
    list: (items, type = 'conjunction') => new Intl.ListFormat(locale, { type }).format(items),
  };
}
