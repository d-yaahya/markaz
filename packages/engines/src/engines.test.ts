import { AppError, createMemoryStorage } from '@markaz/core';
import { describe, expect, it, vi } from 'vitest';
import {
  addWorkingHours,
  channelsFor,
  checkEvidence,
  checklistScore,
  computeKpi,
  createAiGateway,
  createMemoryQueue,
  createNotifier,
  createOutbox,
  createSearchIndex,
  decide,
  defineScoreModel,
  distanceMeters,
  escalationsDue,
  evaluate,
  evaluateAlerts,
  insideGeofence,
  mapRecord,
  milestoneStatus,
  qrMatrix,
  qrSvg,
  redactPersonalText,
  renderTemplate,
  resolveConflict,
  runEval,
  runRules,
  scheduleHealth,
  score,
  scorers,
  signWebhook,
  slaStatus,
  smsSegments,
  startApproval,
  summarize,
  ticketMachine,
  validateAnswers,
  verifyWebhook,
  workingHoursBetween,
  type ApprovalStep,
  type FormDef,
  type Template,
} from './index.ts';

describe('state machine', () => {
  const can = (perms: string[]) => ({ can: (p: string) => perms.includes(p) });
  it('allows only defined, permitted transitions', () => {
    expect(ticketMachine.transition('new', 'triage', can(['ticket.triage']))).toBe('triaged');
    expect(() => ticketMachine.transition('new', 'triage', can([]))).toThrow(AppError);
    expect(() => ticketMachine.transition('new', 'resolve', can(['ticket.work']))).toThrow(
      /invalidTransition/,
    );
    expect(ticketMachine.events('in_progress', can(['ticket.work'])).map((t) => t.event)).toEqual([
      'askInfo',
      'resolve',
    ]);
    expect(ticketMachine.isFinal('closed')).toBe(true);
    expect(ticketMachine.canFire('closed', 'reopen')).toBe(false);
  });
});

describe('working calendar and SLAs', () => {
  // Thursday 2026-12-17 14:00 Riyadh = 11:00 UTC. Friday and Saturday are off.
  const thu2pm = new Date('2026-12-17T11:00:00Z');
  it('skips weekends and nights', () => {
    expect(addWorkingHours(thu2pm, 4).toISOString()).toBe('2026-12-20T07:00:00.000Z');
    expect(workingHoursBetween(thu2pm, new Date('2026-12-20T07:00:00Z'))).toBe(4);
  });

  it('tracks SLA state and escalations', () => {
    const sunday9am = new Date('2026-12-20T06:00:00Z');
    expect(slaStatus(thu2pm, 4, sunday9am).state).toBe('atRisk');
    expect(slaStatus(thu2pm, 4, new Date('2026-12-20T08:00:00Z')).state).toBe('breached');
    expect(slaStatus(thu2pm, 4, sunday9am, new Date('2026-12-17T12:00:00Z')).state).toBe('met');
    expect(
      escalationsDue(
        thu2pm,
        [
          { afterHours: 2, notify: 'supervisor' },
          { afterHours: 8, notify: 'director' },
        ],
        sunday9am,
      ).map((l) => l.notify),
    ).toEqual(['supervisor']);
  });
});

describe('approvals', () => {
  const steps: ApprovalStep[] = [
    { id: 'review', role: 'reviewer', label: { ar: 'مراجعة', en: 'Review' }, mode: { quorum: 2 } },
    { id: 'sign', role: 'director', label: { ar: 'اعتماد', en: 'Sign-off' }, mode: 'any' },
  ];
  it('advances by quorum and requires reasons for rejection', () => {
    let s = startApproval();
    s = decide(steps, s, { actorId: 'a', actorRoles: ['reviewer'], decision: 'approve' });
    expect(() => decide(steps, s, { actorId: 'a', actorRoles: ['reviewer'], decision: 'approve' })).toThrow(
      /Already/,
    );
    s = decide(steps, s, { actorId: 'b', actorRoles: ['reviewer'], decision: 'approve' });
    expect(s.stepIndex).toBe(1);
    expect(() => decide(steps, s, { actorId: 'c', actorRoles: ['reviewer'], decision: 'approve' })).toThrow(
      /director/,
    );
    expect(() => decide(steps, s, { actorId: 'd', actorRoles: ['director'], decision: 'reject' })).toThrow(
      /comment/,
    );
    expect(decide(steps, s, { actorId: 'd', actorRoles: ['director'], decision: 'approve' }).status).toBe(
      'approved',
    );
  });
});

describe('rules and scoring', () => {
  it('evaluates nested conditions', () => {
    const cond = {
      all: [
        { fact: 'delayDays', op: 'gt' as const, value: 30 },
        {
          any: [
            { fact: 'region', op: 'in' as const, value: ['A', 'B'] },
            { not: { fact: 'owner', op: 'exists' as const } },
          ],
        },
      ],
    };
    expect(evaluate(cond, { delayDays: 45, region: 'A' })).toBe(true);
    expect(evaluate(cond, { delayDays: 45, region: 'C', owner: 'x' })).toBe(false);
    expect(runRules([{ id: 'r', when: cond, then: 'escalate' }], { delayDays: 31, region: 'B' })).toEqual([
      'escalate',
    ]);
  });

  it('scores with weights and grade bands', () => {
    const model = defineScoreModel({
      minSamples: 3,
      components: [
        { key: 'schedule', weight: 60, label: { ar: 'الجدول', en: 'Schedule' } },
        { key: 'quality', weight: 40, label: { ar: 'الجودة', en: 'Quality' } },
      ],
      grades: [
        { key: 'good', min: 70, label: { ar: 'جيد', en: 'Good' }, tone: 'success' },
        { key: 'low', min: 0, label: { ar: 'منخفض', en: 'Low' }, tone: 'danger' },
      ],
    });
    expect(score(model, { schedule: 90, quality: 60 }, 5)).toMatchObject({
      score: 78,
      grade: { key: 'good' },
    });
    expect(score(model, { schedule: 90, quality: 60 }, 2)).toBeNull();
    expect(() =>
      defineScoreModel({ components: [{ key: 'a', weight: 50, label: { ar: '', en: '' } }], grades: [] }),
    ).toThrow(/100/);
  });
});

describe('geo and evidence', () => {
  const site = { center: { lat: 24.7136, lng: 46.6753 }, radiusMeters: 200 };
  const base = {
    fileHash: 'abc',
    location: { lat: 24.714, lng: 46.6755, accuracyMeters: 12 },
    capturedAt: '2026-12-14T08:00:00Z',
    receivedAt: '2026-12-14T09:00:00Z',
    deviceTimeAtUpload: '2026-12-14T09:00:30Z',
    capturedBy: 'u1',
  };
  it('measures distance and geofences', () => {
    expect(
      Math.round(distanceMeters({ lat: 24.7136, lng: 46.6753 }, { lat: 21.4858, lng: 39.1925 }) / 1000),
    ).toBe(845);
    expect(insideGeofence(base.location, site)).toBe(true);
    expect(
      insideGeofence(
        { lat: 1.5, lng: 1.5 },
        {
          polygon: [
            { lat: 0, lng: 0 },
            { lat: 0, lng: 3 },
            { lat: 3, lng: 3 },
            { lat: 3, lng: 0 },
          ],
        },
      ),
    ).toBe(true);
  });
  it('flags inconsistent evidence', () => {
    expect(checkEvidence(base, { site }, 'abc')).toEqual([]);
    expect(
      checkEvidence({ ...base, location: { lat: 24.75, lng: 46.7, accuracyMeters: 120 } }, { site }, 'zzz'),
    ).toEqual(['lowAccuracy', 'outsideSite', 'hashMismatch']);
    expect(checkEvidence({ ...base, deviceTimeAtUpload: '2026-12-14T10:00:00Z' })).toContain('clockSkew');
    expect(checkEvidence({ ...base, capturedAt: '2026-12-01T08:00:00Z' })).toContain('tooOld');
  });
});

describe('forms and checklists', () => {
  const form: FormDef = {
    id: 'site-visit',
    version: 1,
    title: { ar: 'زيارة موقع', en: 'Site visit' },
    sections: [
      {
        id: 's1',
        title: { ar: 'السلامة', en: 'Safety' },
        fields: [
          {
            id: 'fenced',
            type: 'yesNo',
            label: { ar: 'الموقع مسوّر؟', en: 'Fenced?' },
            required: true,
            weight: 2,
          },
          { id: 'signage', type: 'yesNo', label: { ar: 'لوحات إرشادية؟', en: 'Signage?' }, weight: 1 },
          {
            id: 'why',
            type: 'longText',
            label: { ar: 'السبب', en: 'Why' },
            required: true,
            showIf: { field: 'fenced', equals: false },
          },
          { id: 'workers', type: 'number', label: { ar: 'العمال', en: 'Workers' }, min: 0, max: 500 },
          { id: 'photos', type: 'photo', label: { ar: 'صور', en: 'Photos' }, required: true, minPhotos: 2 },
        ],
      },
    ],
  };
  it('validates with conditional fields and scores', () => {
    expect(validateAnswers(form, { fenced: true, photos: ['a', 'b'] })).toEqual([]);
    expect(
      validateAnswers(form, { fenced: false, workers: 900, photos: ['a'] }).map(
        (e) => `${e.field}:${e.message}`,
      ),
    ).toEqual(['why:validation.required', 'workers:validation.tooBig', 'photos:validation.tooSmall']);
    expect(checklistScore(form, { fenced: true, signage: false })).toEqual({
      earned: 2,
      possible: 3,
      percent: 67,
    });
  });
});

describe('timeline', () => {
  const s = { start: new Date('2026-01-01'), end: new Date('2026-12-31') };
  it('compares actual and planned progress', () => {
    const h = scheduleHealth(s, 30, new Date('2026-07-02'));
    expect(h.planned).toBeCloseTo(50, 0);
    expect(h.status).toBe('atRisk');
    expect(h.forecastDelayDays).toBe(243);
    expect(
      milestoneStatus(
        { id: 'm', label: { ar: '', en: '' }, due: new Date('2026-07-05') },
        new Date('2026-07-02'),
      ),
    ).toBe('dueSoon');
  });
});

describe('QR', () => {
  it('encodes Arabic URLs into SVG that follows currentColor', () => {
    const m = qrMatrix('https://example.sa/p/مشروع-1', 'H');
    expect(m.length).toBeGreaterThanOrEqual(21);
    const svg = qrSvg('https://example.sa/p/ABC123', { title: 'رمز <المشروع>' });
    expect(svg).toContain('fill="currentColor"');
    expect(svg).toContain('&#60;');
  });
});

describe('notifications', () => {
  const t: Template = {
    channels: ['push', 'sms', 'inApp'],
    messages: {
      ar: {
        title: 'تحديث طلبك',
        body: 'تم تحديث الطلب {ref}. {count, plural, one {تعليق جديد} two {تعليقان جديدان} other {# تعليقات جديدة}}',
      },
      en: { title: 'Request updated', body: 'Request {ref} was updated.' },
    },
  };
  it('renders per locale with Arabic plurals', () => {
    expect(renderTemplate(t, 'sms', 'ar-SA', { ref: 'REQ-1', count: 2 }).body).toBe(
      'تم تحديث الطلب REQ-1. تعليقان جديدان',
    );
    expect(renderTemplate(t, 'push', 'en', { ref: 'REQ-1' }).title).toBe('Request updated');
  });
  it('counts SMS segments for Arabic', () => {
    expect(smsSegments('Hello')).toMatchObject({ encoding: 'GSM-7', segments: 1 });
    expect(smsSegments('م'.repeat(70)).segments).toBe(1);
    expect(smsSegments('م'.repeat(71)).segments).toBe(2);
  });
  it('respects quiet hours and falls back from push to SMS', async () => {
    const prefs = { channels: { sms: true }, quietHours: { from: 22, to: 7, utcOffsetMinutes: 180 } };
    expect(channelsFor(t, prefs, new Date('2026-12-14T20:00:00Z'))).toEqual(['inApp']);
    const sent: string[] = [];
    const notifier = createNotifier(
      {
        push: { send: () => Promise.reject(new Error('no token')) },
        sms: {
          send: (_to, m) => {
            sent.push(m.body);
            return Promise.resolve();
          },
        },
        inApp: { send: () => Promise.resolve() },
      },
      { retries: 0, fallback: true },
    );
    const r = await notifier.send(
      { ...t, channels: ['push', 'inApp'] },
      { id: 'u', locale: 'ar' },
      { ref: 'R', count: 1 },
      { channels: {} },
      new Date('2026-12-14T09:00:00Z'),
    );
    expect(r.delivered).toEqual(['sms', 'inApp']);
    expect(sent).toHaveLength(1);
  });
});

describe('webhooks, queue and outbox', () => {
  it('signs and verifies webhooks with replay protection', async () => {
    const now = new Date('2026-12-14T10:00:00Z');
    const header = await signWebhook('{"a":1}', 'sec', now);
    expect(await verifyWebhook(header, '{"a":1}', 'sec', { now })).toBe(true);
    expect(await verifyWebhook(header, '{"a":2}', 'sec', { now })).toBe(false);
    expect(await verifyWebhook(header, '{"a":1}', 'sec', { now: new Date(now.getTime() + 600000) })).toBe(
      false,
    );
  });

  it('retries jobs with backoff, de-duplicates and dead-letters', async () => {
    let t = new Date('2026-12-14T10:00:00Z');
    const q = createMemoryQueue(() => t);
    await q.enqueue('send', { n: 1 }, { key: 'k', maxAttempts: 2 });
    expect(await q.enqueue('send', { n: 1 }, { key: 'k' })).toBeNull();
    const handler = vi.fn(() => Promise.reject(new Error('down')));
    expect(await q.work({ send: handler })).toBe(1);
    expect(await q.work({ send: handler })).toBe(0);
    t = new Date(t.getTime() + 5000);
    await q.work({ send: handler });
    expect((await q.dead())[0]?.lastError).toBe('down');
  });

  it('keeps offline changes in order and drops only permanent failures', async () => {
    const outbox = createOutbox(createMemoryStorage());
    await outbox.add('POST /a', { n: 1 });
    await outbox.add('POST /b', { n: 2 });
    await outbox.add('POST /c', { n: 3 });
    const r1 = await outbox.flush((i) =>
      i.operation === 'POST /b' ? Promise.reject(new AppError('unavailable')) : Promise.resolve(),
    );
    expect(r1).toMatchObject({ sent: 1, remaining: 2 });
    const r2 = await outbox.flush((i) =>
      i.operation === 'POST /b' ? Promise.reject(new AppError('validation')) : Promise.resolve(),
    );
    expect(r2.sent).toBe(1);
    expect(r2.rejected.map((i) => i.operation)).toEqual(['POST /b']);
  });

  it('merges conflicts field by field', () => {
    const base = { title: 'a', status: 'open', note: '' };
    const merged = resolveConflict(
      base,
      { ...base, note: 'local' },
      { ...base, status: 'closed' },
      'serverWins',
    );
    expect(merged).toEqual({ title: 'a', status: 'closed', note: 'local' });
    expect(resolveConflict(base, { ...base, title: 'L' }, { ...base, title: 'R' }, 'clientWins').title).toBe(
      'L',
    );
  });
});

describe('KPIs, search, integration and AI', () => {
  const rows = [
    { region: 'A', late: true, cost: 10 },
    { region: 'A', late: false, cost: 30 },
    { region: 'B', late: false, cost: 20 },
  ];
  it('computes KPIs, summaries and alerts', () => {
    const onTime = computeKpi(rows, {
      id: 'onTime',
      label: { ar: '', en: '' },
      aggregate: 'ratio',
      numerator: (r) => !r.late,
      target: 80,
    });
    expect(onTime).toEqual({ id: 'onTime', value: 66.7, target: 80, status: 'bad' });
    expect(summarize(rows, (r) => r.region, { avgCost: { aggregate: 'avg', value: (r) => r.cost } })).toEqual(
      { A: { avgCost: 20 }, B: { avgCost: 20 } },
    );
    expect(
      evaluateAlerts([onTime], [{ kpi: 'onTime', when: 'below', threshold: 75, severity: 'warning' }]),
    ).toHaveLength(1);
  });

  it('searches Arabic text regardless of hamza and taa marbuta', () => {
    const idx = createSearchIndex([{ name: 'مدرسة الأمل' }, { name: 'مستشفى النور' }], [(x) => x.name]);
    expect(idx.search('مدرسه امل').map((x) => x.name)).toEqual(['مدرسة الأمل']);
    expect(idx.search('مستشفي')).toHaveLength(1);
  });

  it('maps external records', () => {
    expect(
      mapRecord({ a: { b: 1 }, n: 'x' }, { value: 'a.b', name: (s) => String(s.n).toUpperCase() }),
    ).toEqual({ value: 1, name: 'X' });
  });

  it('redacts before calling the model and evaluates prompts', async () => {
    const seen: string[] = [];
    const gateway = createAiGateway({
      defaultModel: 'test-model',
      redact: redactPersonalText,
      provider: {
        id: 'mock',
        complete: (req) => {
          seen.push(req.messages[1]?.content ?? '');
          return Promise.resolve({
            text: 'ملخص',
            model: req.model,
            usage: { inputTokens: 5, outputTokens: 2 },
          });
        },
      },
    });
    const prompt = { id: 'summarize', version: 2, system: 'لخّص.', template: 'النص: {text}' };
    await gateway.run(prompt, { text: 'اتصل بي 0501234567 أو a@b.sa رقم الهوية 1012345678' });
    expect(seen[0]).toBe('النص: اتصل بي [phone] أو [email] رقم الهوية [id]');
    const report = await runEval(
      gateway.run,
      prompt,
      [{ id: '1', params: { text: 'x' }, expected: 'ملخص' }],
      { exact: scorers.exact, short: scorers.maxLength(10) },
    );
    expect(report.averages).toEqual({ exact: 1, short: 1 });
  });
});
