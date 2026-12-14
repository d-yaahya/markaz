/** Regional defaults. Every app can override them; nothing in markaz assumes them. */
export interface RegionDefaults {
  country: string;
  locale: string;
  timeZone: string;
  currency: string;
  dialCode: string;
  calendar: 'gregory' | 'islamic-umalqura';
  numerals: 'latn' | 'arab';
  /** 0 = Sunday. */
  weekStart: number;
  weekend: readonly number[];
}

export const saudiDefaults: RegionDefaults = {
  country: 'SA',
  locale: 'ar-SA',
  timeZone: 'Asia/Riyadh',
  currency: 'SAR',
  dialCode: '+966',
  calendar: 'gregory',
  numerals: 'latn',
  weekStart: 0,
  weekend: [5, 6],
};
