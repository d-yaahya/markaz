import { isSaudiNationalId, nationalIdKind, normalizeSaudiMobile } from '@markaz/core';
import { describe, expect, it } from 'vitest';
import { createMock, createRandom, defineFactory } from './index.ts';

describe('createRandom', () => {
  it('is deterministic per seed', () => {
    const a = createRandom(42);
    const b = createRandom(42);
    expect(Array.from({ length: 5 }, () => a.next())).toEqual(Array.from({ length: 5 }, () => b.next()));
    expect(createRandom(1).next()).not.toBe(createRandom(2).next());
  });

  it('keeps ints in range and shuffles without losing items', () => {
    const r = createRandom(7);
    for (let i = 0; i < 200; i++) {
      const n = r.int(3, 5);
      expect(n >= 3 && n <= 5).toBe(true);
    }
    expect(r.shuffle([1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4]);
  });
});

describe('createMock', () => {
  it('makes people in valid Saudi formats', () => {
    const m = createMock(3);
    for (const p of m.many(50, () => m.person())) {
      expect(isSaudiNationalId(p.nationalId)).toBe(true);
      expect(normalizeSaudiMobile(p.mobile)).not.toBeNull();
      expect(p.email.endsWith('@example.com')).toBe(true);
      expect(p.fullName.split(' ')).toHaveLength(3);
    }
  });

  it('respects the requested kind and gender', () => {
    const m = createMock(5);
    expect(nationalIdKind(m.nationalId('resident'))).toBe('resident');
    expect(m.person({ gender: 'female' }).gender).toBe('female');
  });

  it('is repeatable', () => {
    expect(createMock(9).person()).toEqual(createMock(9).person());
  });

  it('keeps locations in the Kingdom and dates in range', () => {
    const m = createMock(11);
    for (let i = 0; i < 50; i++) {
      const { lat, lng } = m.location();
      expect(lat > 16 && lat < 33 && lng > 34 && lng < 56).toBe(true);
      const d = m.date('2026-01-01', '2026-02-01');
      expect(d >= new Date('2026-01-01') && d <= new Date('2026-02-01')).toBe(true);
    }
    expect(m.address().region).toMatch(/^(منطقة|المنطقة)/);
  });
});

describe('defineFactory', () => {
  const users = defineFactory((n) => ({ id: n, name: `مستخدم ${String(n)}`, active: true }));

  it('builds with sequences and overrides', () => {
    users.reset();
    expect(users.build()).toEqual({ id: 1, name: 'مستخدم 1', active: true });
    expect(users.build({ active: false })).toMatchObject({ id: 2, active: false });
    expect(users.buildMany(3, (i) => ({ active: i % 2 === 0 })).map((u) => u.active)).toEqual([
      true,
      false,
      true,
    ]);
    users.reset();
    expect(users.build().id).toBe(1);
  });
});
