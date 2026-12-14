import { createMock } from '@markaz/testing';
import {
  Alert,
  AppShell,
  BarChart,
  Badge,
  Breadcrumb,
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  DashboardTemplate,
  DataTable,
  EmptyState,
  Field,
  FilePreview,
  FilterChips,
  IconButton,
  Input,
  MarkazProvider,
  Menu,
  PageHeader,
  ProgressBar,
  RadioGroup,
  Select,
  Skeleton,
  Sparkline,
  Spinner,
  Stack,
  StatCard,
  Switch,
  Tabs,
  Textarea,
  ToastProvider,
  Tooltip,
  useMarkaz,
  useToast,
  type Column,
} from '@markaz/ui';
import { useEffect, useState, type ReactNode } from 'react';

const mock = createMock(2026);
const statuses = ['جديد', 'قيد المعالجة', 'مغلق'] as const;
const people = mock.many(23, (i) => {
  const p = mock.person();
  return {
    id: p.id,
    name: p.fullName,
    city: mock.address().city,
    count: mock.random.int(0, 40),
    status: statuses[i % 3] ?? 'جديد',
  };
});
type Person = (typeof people)[number];

const columns: Column<Person>[] = [
  { key: 'name', header: 'الاسم', sortable: true },
  { key: 'city', header: 'المدينة', sortable: true },
  { key: 'count', header: 'الطلبات', sortable: true, align: 'end' },
  {
    key: 'status',
    header: 'الحالة',
    render: (r) => (
      <Badge tone={r.status === 'مغلق' ? 'success' : r.status === 'جديد' ? 'info' : 'warning'}>
        {r.status}
      </Badge>
    ),
  },
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="gallery-section">
      <Card title={title}>{children}</Card>
    </section>
  );
}

function ToastDemo() {
  const toast = useToast();
  return (
    <Button
      variant="secondary"
      icon="bell"
      onClick={() => {
        toast('تم حفظ التغييرات', 'success');
      }}
    >
      إظهار إشعار
    </Button>
  );
}

function Content() {
  const { format } = useMarkaz();
  const [tab, setTab] = useState('overview');
  const [chips, setChips] = useState<string[]>(['open']);
  const [confirm, setConfirm] = useState(false);
  const [notify, setNotify] = useState(true);
  const [contact, setContact] = useState('sms');

  return (
    <DashboardTemplate
      header={
        <PageHeader
          breadcrumb={<Breadcrumb items={[{ label: 'الرئيسية', href: '#' }, { label: 'معرض المكونات' }]} />}
          title="معرض المكونات"
          description={
            <>
              كل مكونات <bdi>@markaz/ui</bdi> ببيانات تجريبية.
            </>
          }
          actions={
            <>
              <Button icon="plus">طلب جديد</Button>
              <Menu
                label="خيارات"
                items={[
                  { id: 'edit', label: 'تعديل', icon: 'edit', onSelect: () => undefined },
                  { id: 'del', label: 'حذف', icon: 'trash', danger: true, onSelect: () => undefined },
                ]}
              />
            </>
          }
        />
      }
      stats={
        <>
          <StatCard
            label="إجمالي الطلبات"
            value={format.number(1284)}
            icon="file"
            delta={{ text: '+12%', tone: 'success' }}
            hint="عن الشهر الماضي"
          />
          <StatCard
            label="قيد المعالجة"
            value={format.number(312)}
            icon="users"
            delta={{ text: '+4%', tone: 'warning' }}
          />
          <StatCard
            label="متوسط الإغلاق"
            value={format.unit(3.4, 'day')}
            icon="calendar"
            hint={<Sparkline values={[5, 4.6, 4.8, 4.1, 3.9, 3.4]} />}
          />
          <StatCard
            label="الميزانية"
            value={format.currency(2_450_000)}
            icon="location"
            delta={{ text: '-3%', tone: 'danger' }}
          />
        </>
      }
    >
      <Section id="buttons" title="الأزرار">
        <Stack direction="row" wrap gap="sm">
          <Button>أساسي</Button>
          <Button variant="secondary">ثانوي</Button>
          <Button variant="ghost">شفاف</Button>
          <Button variant="danger" icon="trash">
            حذف
          </Button>
          <Button loading>حفظ</Button>
          <Button disabled>معطّل</Button>
          <Button iconEnd="arrowForward">التالي</Button>
          <IconButton icon="settings" label="الإعدادات" variant="secondary" />
          <Tooltip content="يظهر عند المرور أو التركيز">
            <IconButton icon="info" label="معلومة" />
          </Tooltip>
        </Stack>
      </Section>

      <Section id="forms" title="النماذج">
        <Stack gap="md">
          <Field label="الاسم الكامل" required hint="كما في الهوية الوطنية">
            <Input defaultValue={people[0]?.name} />
          </Field>
          <Field label="رقم الجوال" error="رقم الجوال غير صحيح">
            <Input inputMode="tel" defaultValue="0512" />
          </Field>
          <Field label="المدينة">
            <Select options={['الرياض', 'جدة', 'الدمام'].map((c) => ({ value: c, label: c }))} />
          </Field>
          <Field label="الوصف">
            <Textarea defaultValue={mock.paragraph(2)} />
          </Field>
          <RadioGroup
            legend="طريقة التواصل"
            name="contact"
            value={contact}
            onChange={setContact}
            options={[
              { value: 'sms', label: 'رسالة نصية' },
              { value: 'email', label: 'البريد الإلكتروني' },
            ]}
          />
          <Checkbox label="أوافق على الشروط" defaultChecked />
          <Switch
            label="الإشعارات"
            checked={notify}
            onChange={(e) => {
              setNotify(e.target.checked);
            }}
          />
        </Stack>
      </Section>

      <Section id="feedback" title="التنبيهات والحالات">
        <Stack gap="sm">
          <Alert tone="info" title="معلومة">
            تم تحديث سياسة الخصوصية.
          </Alert>
          <Alert tone="success">تم إرسال الطلب بنجاح.</Alert>
          <Alert tone="warning">ينتهي التفويض خلال ٣ أيام.</Alert>
          <Alert tone="danger" title="خطأ">
            تعذّر رفع الملف.
          </Alert>
          <Stack direction="row" wrap gap="sm">
            <Badge>محايد</Badge>
            <Badge tone="info">جديد</Badge>
            <Badge tone="success">مكتمل</Badge>
            <Badge tone="warning">متأخر</Badge>
            <Badge tone="danger">مرفوض</Badge>
            <Spinner label="جارٍ التحميل" />
            <ToastDemo />
            <Button
              variant="danger"
              onClick={() => {
                setConfirm(true);
              }}
            >
              نافذة تأكيد
            </Button>
          </Stack>
          <ProgressBar value={68} label="نسبة الإنجاز" tone="success" />
          <Skeleton lines={3} />
          <EmptyState title="لا توجد طلبات">ابدأ بإنشاء طلب جديد.</EmptyState>
        </Stack>
        <ConfirmDialog
          open={confirm}
          title="حذف الطلب؟"
          description="لا يمكن التراجع عن هذا الإجراء."
          danger
          onConfirm={() => {
            setConfirm(false);
          }}
          onCancel={() => {
            setConfirm(false);
          }}
        />
      </Section>

      <Section id="data" title="البيانات">
        <Tabs
          label="عرض البيانات"
          value={tab}
          onChange={setTab}
          items={[
            {
              id: 'overview',
              label: 'الجدول',
              content: (
                <Stack gap="md">
                  <FilterChips
                    label="الحالة"
                    value={chips}
                    onChange={setChips}
                    options={[
                      { value: 'open', label: 'مفتوح' },
                      { value: 'late', label: 'متأخر' },
                      { value: 'closed', label: 'مغلق' },
                    ]}
                  />
                  <DataTable
                    caption="الطلبات"
                    rows={people}
                    columns={columns}
                    rowKey={(r) => r.id}
                    searchable
                    pageSize={6}
                  />
                </Stack>
              ),
            },
            {
              id: 'chart',
              label: 'الرسم البياني',
              content: (
                <BarChart
                  label="الطلبات حسب المنطقة"
                  data={[
                    { label: 'الرياض', value: 420 },
                    { label: 'مكة المكرمة', value: 310 },
                    { label: 'الشرقية', value: 260 },
                    { label: 'القصيم', value: 90 },
                  ]}
                />
              ),
            },
            {
              id: 'files',
              label: 'المرفقات',
              content: (
                <Stack gap="sm">
                  <FilePreview name="تقرير-الزيارة.pdf" size={482_113} type="application/pdf" />
                  <FilePreview name="صورة-الموقع.jpg" size={1_920_000} type="image/jpeg" />
                </Stack>
              ),
            },
          ]}
        />
      </Section>
    </DashboardTemplate>
  );
}

export function Gallery() {
  const [locale, setLocale] = useState<'ar-SA' | 'en'>(() =>
    new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'ar-SA',
  );
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    new URLSearchParams(location.search).get('theme') === 'dark' ? 'dark' : 'light',
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'en' ? 'ltr' : 'rtl';
  }, [theme, locale]);

  return (
    <MarkazProvider locale={locale}>
      <ToastProvider>
        <AppShell
          brand="مركز"
          nav={[
            { href: '#buttons', label: 'الأزرار', icon: 'plus', current: true },
            { href: '#forms', label: 'النماذج', icon: 'edit' },
            { href: '#feedback', label: 'التنبيهات', icon: 'bell', badge: <Badge tone="danger">٣</Badge> },
            { href: '#data', label: 'البيانات', icon: 'file' },
          ]}
          headerActions={
            <>
              <Button
                variant="ghost"
                onClick={() => {
                  setLocale(locale === 'en' ? 'ar-SA' : 'en');
                }}
              >
                {locale === 'en' ? 'العربية' : 'English'}
              </Button>
              <IconButton
                icon="eye"
                label={theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}
                onClick={() => {
                  setTheme(theme === 'dark' ? 'light' : 'dark');
                }}
              />
            </>
          }
          footer={<p>بيانات تجريبية فقط.</p>}
        >
          <Content />
        </AppShell>
      </ToastProvider>
    </MarkazProvider>
  );
}
