/**
 * Notifications: templates per channel and language, user preferences with
 * quiet hours, SMS segment counting for Arabic, and delivery with fallback.
 */
import { createI18n, retry } from '@markaz/core';

export type Channel = 'inApp' | 'push' | 'sms' | 'email';

export interface Template {
  channels: readonly Channel[];
  /** Messages per locale: `title`, `body` and for email `subject`. ICU plurals and `{params}` allowed. */
  messages: Record<string, { title: string; body: string; subject?: string }>;
  /** Critical notices ignore quiet hours (e.g. security alerts). */
  critical?: boolean | undefined;
}

export interface Rendered {
  channel: Channel;
  locale: string;
  title: string;
  body: string;
  subject?: string | undefined;
}

export function renderTemplate(
  t: Template,
  channel: Channel,
  locale: string,
  params: Record<string, string | number> = {},
): Rendered {
  const lang = locale.split('-')[0] ?? locale;
  const msg = t.messages[locale] ?? t.messages[lang] ?? t.messages.ar ?? Object.values(t.messages)[0];
  if (!msg) throw new Error('Template has no messages');
  const i18n = createI18n({ locale, messages: { [locale]: msg } });
  return {
    channel,
    locale,
    title: i18n.t('title', params),
    body: i18n.t('body', params),
    ...(msg.subject ? { subject: i18n.t('subject', params) } : {}),
  };
}

const GSM7 = /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[~\]|€]*$/;

/** SMS parts needed: GSM-7 fits 160 (153 per part); Arabic needs UCS-2, which fits 70 (67 per part). */
export function smsSegments(text: string): { encoding: 'GSM-7' | 'UCS-2'; length: number; segments: number } {
  const gsm = GSM7.test(text);
  const length = gsm
    ? Array.from(text).reduce((n, ch) => n + ('^{}\\[~]|€'.includes(ch) ? 2 : 1), 0)
    : Array.from(text).length;
  const [single, multi] = gsm ? [160, 153] : [70, 67];
  return {
    encoding: gsm ? 'GSM-7' : 'UCS-2',
    length,
    segments: length <= single ? 1 : Math.ceil(length / multi),
  };
}

export interface Preferences {
  channels: Partial<Record<Channel, boolean>>;
  /** Local hours, e.g. 22 → 7. */
  quietHours?: { from: number; to: number; utcOffsetMinutes: number } | undefined;
}

export function inQuietHours(p: Preferences, now: Date): boolean {
  if (!p.quietHours) return false;
  const h = new Date(now.getTime() + p.quietHours.utcOffsetMinutes * 60000).getUTCHours();
  const { from, to } = p.quietHours;
  return from <= to ? h >= from && h < to : h >= from || h < to;
}

/** Channels to use, in the template's order of preference. In-app always records. */
export function channelsFor(t: Template, p: Preferences, now: Date): Channel[] {
  const quiet = !t.critical && inQuietHours(p, now);
  return t.channels.filter(
    (c) => c === 'inApp' || (p.channels[c] !== false && !(quiet && (c === 'push' || c === 'sms'))),
  );
}

export interface Recipient {
  id: string;
  locale: string;
  phone?: string | undefined;
  email?: string | undefined;
  pushTokens?: readonly string[] | undefined;
}

export interface ChannelAdapter {
  send: (to: Recipient, message: Rendered) => Promise<void>;
}

export interface SendResult {
  delivered: Channel[];
  failed: { channel: Channel; error: unknown }[];
}

/**
 * Sends on every eligible channel with retries. If `fallback` is set and
 * push fails, SMS is tried instead.
 */
export function createNotifier(
  adapters: Partial<Record<Channel, ChannelAdapter>>,
  options: { retries?: number; fallback?: boolean } = {},
) {
  return {
    send: async (
      t: Template,
      to: Recipient,
      params: Record<string, string | number>,
      prefs: Preferences,
      now = new Date(),
    ): Promise<SendResult> => {
      const result: SendResult = { delivered: [], failed: [] };
      const channels = channelsFor(t, prefs, now);
      const attempt = async (channel: Channel): Promise<boolean> => {
        const adapter = adapters[channel];
        if (!adapter) return false;
        try {
          await retry(() => adapter.send(to, renderTemplate(t, channel, to.locale, params)), {
            retries: options.retries ?? 2,
            minDelayMs: 50,
            shouldRetry: () => true,
          });
          result.delivered.push(channel);
          return true;
        } catch (error) {
          result.failed.push({ channel, error });
          return false;
        }
      };
      for (const c of channels) {
        const ok = await attempt(c);
        if (
          !ok &&
          c === 'push' &&
          options.fallback &&
          !channels.includes('sms') &&
          prefs.channels.sms !== false
        )
          await attempt('sms');
      }
      return result;
    },
  };
}
