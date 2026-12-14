// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  AppShell,
  Breadcrumb,
  Button,
  DataTable,
  Field,
  FilterChips,
  Input,
  MarkazProvider,
  Tabs,
  pageWindow,
  type TabItem,
} from './index.ts';

beforeAll(() => {
  // jsdom has no matchMedia; report a phone-sized screen.
  window.matchMedia = vi.fn((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
});

afterEach(() => {
  cleanup();
});

describe('MarkazProvider', () => {
  it('sets Arabic direction and language by default', () => {
    const { container } = render(
      <MarkazProvider>
        <p>مرحبا</p>
      </MarkazProvider>,
    );
    const root = container.firstElementChild;
    expect(root?.getAttribute('dir')).toBe('rtl');
    expect(root?.getAttribute('lang')).toBe('ar-SA');
  });

  it('switches to LTR for English', () => {
    const { container } = render(
      <MarkazProvider locale="en">
        <p>hi</p>
      </MarkazProvider>,
    );
    expect(container.firstElementChild?.getAttribute('dir')).toBe('ltr');
  });
});

describe('Button', () => {
  it('is busy and disabled while loading', () => {
    render(<Button loading>حفظ</Button>);
    const btn = screen.getByRole('button', { name: /حفظ/ });
    expect(btn.hasAttribute('disabled')).toBe(true);
    expect(btn.getAttribute('aria-busy')).toBe('true');
  });
});

describe('Field', () => {
  it('links the label, hint and error to the input', () => {
    render(
      <Field label="الاسم" hint="كما في الهوية" error="مطلوب" required>
        <Input />
      </Field>,
    );
    const input = screen.getByLabelText(/الاسم/);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const described = input.getAttribute('aria-describedby') ?? '';
    expect(described.split(' ').length).toBe(2);
  });
});

function TabsDemo() {
  const items: TabItem[] = [
    { id: 'a', label: 'الأول', content: 'محتوى أ' },
    { id: 'b', label: 'الثاني', content: 'محتوى ب' },
    { id: 'c', label: 'الثالث', content: 'محتوى ج' },
  ];
  const [v, setV] = useState('a');
  return (
    <MarkazProvider>
      <Tabs label="أقسام" items={items} value={v} onChange={setV} />
    </MarkazProvider>
  );
}

describe('Tabs', () => {
  it('moves with ArrowLeft in RTL and wraps with Home/End', () => {
    render(<TabsDemo />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs[0]?.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'الأول' }), { key: 'ArrowLeft' });
    expect(screen.getByRole('tab', { name: 'الثاني' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tabpanel').textContent).toBe('محتوى ب');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'الثاني' }), { key: 'End' });
    expect(screen.getByRole('tab', { name: 'الثالث' }).getAttribute('aria-selected')).toBe('true');
  });
});

describe('pageWindow', () => {
  it('shows every page when there are few', () => {
    expect(pageWindow(1, 5)).toEqual([1, 2, 3, 4, 5]);
  });
  it('collapses the middle with gaps', () => {
    expect(pageWindow(10, 20)).toEqual([1, 'gap', 9, 10, 11, 'gap', 20]);
    expect(pageWindow(1, 20)).toEqual([1, 2, 3, 4, 'gap', 20]);
    expect(pageWindow(20, 20)).toEqual([1, 'gap', 17, 18, 19, 20]);
  });
});

describe('Breadcrumb', () => {
  it('marks the last item as the current page', () => {
    render(<Breadcrumb items={[{ label: 'الرئيسية', href: '/' }, { label: 'الطلبات' }]} />);
    expect(screen.getByText('الطلبات').getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'الرئيسية' }).getAttribute('href')).toBe('/');
  });
});

interface Row {
  id: string;
  name: string;
  count: number;
}
const rows: Row[] = [
  { id: '1', name: 'أحمد', count: 3 },
  { id: '2', name: 'سارة', count: 10 },
  { id: '3', name: 'إبراهيم', count: 1 },
];

describe('DataTable', () => {
  const columns = [
    { key: 'name', header: 'الاسم', sortable: true },
    { key: 'count', header: 'العدد', sortable: true, align: 'end' as const },
  ];

  it('sorts by a column and announces aria-sort', () => {
    render(<DataTable caption="الأشخاص" rows={rows} columns={columns} rowKey={(r) => r.id} />);
    fireEvent.click(screen.getByRole('button', { name: /العدد/ }));
    const header = screen.getByRole('columnheader', { name: /العدد/ });
    expect(header.getAttribute('aria-sort')).toBe('ascending');
    const cells = screen.getAllByRole('cell').filter((c) => c.getAttribute('data-label') === 'العدد');
    expect(cells.map((c) => c.textContent)).toEqual(['1', '3', '10']);
    fireEvent.click(screen.getByRole('button', { name: /العدد/ }));
    expect(header.getAttribute('aria-sort')).toBe('descending');
  });

  it('paginates', () => {
    render(<DataTable caption="الأشخاص" rows={rows} columns={columns} rowKey={(r) => r.id} pageSize={2} />);
    expect(screen.getAllByRole('row')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'التالي' }));
    expect(screen.getAllByRole('row')).toHaveLength(2);
  });

  it('shows an empty state with no rows', () => {
    render(<DataTable caption="الأشخاص" rows={[]} columns={columns} rowKey={(r: Row) => r.id} />);
    expect(screen.getByText('لا توجد بيانات بعد')).toBeTruthy();
  });
});

describe('FilterChips', () => {
  it('toggles values with aria-pressed', () => {
    const onChange = vi.fn();
    render(
      <FilterChips
        label="الحالة"
        options={[{ value: 'open', label: 'مفتوح' }]}
        value={[]}
        onChange={onChange}
      />,
    );
    const chip = screen.getByRole('button', { name: 'مفتوح' });
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(chip);
    expect(onChange).toHaveBeenCalledWith(['open']);
  });
});

describe('AppShell', () => {
  it('has a skip link, one main landmark and a menu toggle on small screens', () => {
    render(
      <MarkazProvider>
        <AppShell brand="منصة" nav={[{ href: '/', label: 'الرئيسية', current: true }]}>
          <p>محتوى</p>
        </AppShell>
      </MarkazProvider>,
    );
    expect(screen.getByRole('link', { name: 'تخطَّ إلى المحتوى' }).getAttribute('href')).toBe('#mk-main');
    expect(screen.getAllByRole('main')).toHaveLength(1);
    const toggle = screen.getByRole('button', { name: 'فتح القائمة' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'إغلاق القائمة' }).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('link', { name: 'الرئيسية' }).getAttribute('aria-current')).toBe('page');
  });
});
