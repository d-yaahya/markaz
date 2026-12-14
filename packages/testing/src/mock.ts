/**
 * Arabic mock data in valid Saudi formats. Every name, organization and address here is made up;
 * phone numbers use valid prefixes and IDs pass the checksum, but none belongs to anyone.
 */
import { createRandom, type Random } from './random.ts';

const maleNames = [
  'محمد',
  'عبدالله',
  'فهد',
  'سعد',
  'خالد',
  'عبدالرحمن',
  'فيصل',
  'تركي',
  'ناصر',
  'سلطان',
  'ماجد',
  'بندر',
  'عمر',
  'يوسف',
  'إبراهيم',
];
const femaleNames = [
  'نورة',
  'سارة',
  'ريم',
  'هيا',
  'لمى',
  'أمل',
  'منيرة',
  'العنود',
  'جواهر',
  'شهد',
  'مها',
  'لطيفة',
  'دانة',
  'غادة',
  'رهف',
];
const familyNames = [
  'العتيبي',
  'القحطاني',
  'الشمري',
  'الدوسري',
  'الغامدي',
  'الزهراني',
  'المطيري',
  'الحربي',
  'العنزي',
  'السبيعي',
  'الشهري',
  'البقمي',
  'الرشيدي',
  'التميمي',
  'الحارثي',
];
const latin: Record<string, string> = {
  محمد: 'mohammed',
  عبدالله: 'abdullah',
  فهد: 'fahad',
  سعد: 'saad',
  خالد: 'khalid',
  نورة: 'noura',
  سارة: 'sara',
  ريم: 'reem',
  هيا: 'haya',
  لمى: 'lama',
};

export const regions = [
  { ar: 'منطقة الرياض', en: 'Riyadh Region', cities: ['الرياض', 'الخرج', 'المجمعة'] },
  { ar: 'منطقة مكة المكرمة', en: 'Makkah Region', cities: ['جدة', 'مكة المكرمة', 'الطائف'] },
  { ar: 'المنطقة الشرقية', en: 'Eastern Province', cities: ['الدمام', 'الخبر', 'الأحساء'] },
  { ar: 'منطقة المدينة المنورة', en: 'Madinah Region', cities: ['المدينة المنورة', 'ينبع'] },
  { ar: 'منطقة القصيم', en: 'Qassim Region', cities: ['بريدة', 'عنيزة'] },
  { ar: 'منطقة عسير', en: 'Asir Region', cities: ['أبها', 'خميس مشيط'] },
  { ar: 'منطقة تبوك', en: 'Tabuk Region', cities: ['تبوك'] },
] as const;

const streets = [
  'طريق الملك فهد',
  'شارع التحلية',
  'طريق الأمير سلطان',
  'شارع الستين',
  'طريق المدينة',
  'شارع الأمير محمد',
];
const districts = [
  'حي النخيل',
  'حي الروضة',
  'حي الياسمين',
  'حي الملقا',
  'حي الشاطئ',
  'حي العزيزية',
  'حي الصفا',
  'حي النزهة',
];
const orgKinds = ['الإدارة التجريبية', 'المركز التجريبي', 'الهيئة التجريبية', 'المكتب التجريبي'];
const orgFields = ['للخدمات', 'للنقل', 'للبيئة', 'للتعليم', 'للصحة', 'للإسكان', 'للمياه'];
const sentences = [
  'تم استلام الطلب وجارٍ التحقق من البيانات.',
  'يوجد تسرب مياه بالقرب من المدخل الرئيسي.',
  'الإنارة متوقفة في الشارع منذ عدة أيام.',
  'نرجو سرعة المعالجة لأن الوضع يؤثر على المارة.',
  'تمت زيارة الموقع ورفع التقرير للجهة المختصة.',
  'المشروع متأخر عن الجدول الزمني المعتمد.',
  'تم إغلاق البلاغ بعد التأكد من المعالجة.',
];

/** Valid 10-digit ID: kind 'citizen' starts with 1, 'resident' with 2. */
export function nationalId(r: Random, kind: 'citizen' | 'resident' = 'citizen'): string {
  const body = (kind === 'citizen' ? '1' : '2') + r.digits(8);
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let n = Number(body.charAt(i));
    if (i % 2 === 0) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return body + String((10 - (sum % 10)) % 10);
}

export function createMock(seed = 1) {
  const r = createRandom(seed);
  let seq = 0;

  const person = (o: { gender?: 'male' | 'female' } = {}) => {
    const gender = o.gender ?? (r.bool() ? 'male' : 'female');
    const first = r.pick(gender === 'male' ? maleNames : femaleNames);
    const father = r.pick(maleNames);
    const family = r.pick(familyNames);
    const n = ++seq;
    const handle = latin[first] ?? `user${String(n)}`;
    return {
      id: `p-${String(n)}`,
      gender,
      firstName: first,
      fullName: `${first} ${father} ${family}`,
      nationalId: nationalId(r, r.bool(0.8) ? 'citizen' : 'resident'),
      mobile: `05${r.pick(['0', '3', '4', '5', '6', '8', '9'])}${r.digits(7)}`,
      // example.com is reserved for documentation, so these addresses can never reach anyone.
      email: `${handle}.${String(n)}@example.com`,
    };
  };

  const address = () => {
    const region = r.pick(regions);
    return {
      region: region.ar,
      city: r.pick(region.cities),
      district: r.pick(districts),
      street: r.pick(streets),
      buildingNumber: r.digits(4),
      postalCode: String(r.int(11000, 99999)),
    };
  };

  return {
    random: r,
    person,
    address,
    nationalId: (kind?: 'citizen' | 'resident') => nationalId(r, kind),
    organization: () => `${r.pick(orgKinds)} ${r.pick(orgFields)}`,
    sentence: () => r.pick(sentences),
    paragraph: (count = 3) => Array.from({ length: count }, () => r.pick(sentences)).join(' '),
    /** A point inside the Kingdom's rough bounding box, near one of a few city centers. */
    location: () => {
      const centers = [
        [24.71, 46.68],
        [21.49, 39.19],
        [26.42, 50.09],
        [24.47, 39.61],
        [18.22, 42.5],
      ] as const;
      const [lat, lng] = r.pick(centers);
      return {
        lat: Number((lat + (r.next() - 0.5) * 0.2).toFixed(5)),
        lng: Number((lng + (r.next() - 0.5) * 0.2).toFixed(5)),
      };
    },
    /** A date between `from` and `to`. */
    date: (from: Date | string = '2025-01-01', to: Date | string = '2026-12-31') => {
      const a = new Date(from).getTime();
      const b = new Date(to).getTime();
      return new Date(a + Math.floor(r.next() * (b - a)));
    },
    amount: (min = 100, max = 1_000_000) => r.int(min, max),
    many: <T>(count: number, make: (i: number) => T): T[] => Array.from({ length: count }, (_, i) => make(i)),
  };
}

export type Mock = ReturnType<typeof createMock>;
