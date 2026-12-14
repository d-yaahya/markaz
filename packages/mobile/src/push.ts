/**
 * Push notifications: device registration and one message shape that becomes an APNs or FCM
 * payload. Sending happens on the server through the notify engine's channel interface.
 */
import type { Platform } from './version.ts';

export interface DeviceRegistration {
  /** Stable per install; lets one user have several devices. */
  deviceId: string;
  platform: Exclude<Platform, 'web'> | 'web';
  token: string;
  locale: string;
  appVersion: string;
}

export function validateRegistration(r: DeviceRegistration): string[] {
  const errors: string[] = [];
  if (!r.deviceId) errors.push('deviceId');
  if (!['ios', 'android', 'web'].includes(r.platform)) errors.push('platform');
  // APNs tokens are 64 hex chars; FCM tokens are long opaque strings.
  if (r.platform === 'ios' && !/^[0-9a-f]{64}$/i.test(r.token)) errors.push('token');
  if (r.platform !== 'ios' && r.token.length < 20) errors.push('token');
  if (!r.locale) errors.push('locale');
  return errors;
}

export interface PushMessage {
  title: string;
  body: string;
  /** Deep link opened when the user taps the notification. */
  link?: string | undefined;
  /** Small string data for the app; never put personal data here, it passes through Apple/Google. */
  data?: Record<string, string> | undefined;
  badge?: number | undefined;
  /** Groups notifications and lets a newer one replace an older one. */
  threadId?: string | undefined;
  priority?: 'normal' | 'high' | undefined;
  ttlSeconds?: number | undefined;
}

/** APNs limit for a notification payload. FCM's is the same order of size. */
export const PUSH_PAYLOAD_LIMIT = 4096;

export function toApns(m: PushMessage) {
  return {
    headers: {
      'apns-push-type': 'alert',
      'apns-priority': m.priority === 'high' ? '10' : '5',
      ...(m.ttlSeconds === undefined
        ? {}
        : { 'apns-expiration': String(Math.floor(Date.now() / 1000) + m.ttlSeconds) }),
      ...(m.threadId === undefined ? {} : { 'apns-collapse-id': m.threadId.slice(0, 64) }),
    },
    body: {
      aps: {
        alert: { title: m.title, body: m.body },
        sound: 'default',
        ...(m.badge === undefined ? {} : { badge: m.badge }),
        ...(m.threadId === undefined ? {} : { 'thread-id': m.threadId }),
      },
      ...(m.link === undefined ? {} : { link: m.link }),
      ...m.data,
    },
  };
}

export function toFcm(m: PushMessage, token: string) {
  return {
    message: {
      token,
      notification: { title: m.title, body: m.body },
      data: { ...m.data, ...(m.link === undefined ? {} : { link: m.link }) },
      android: {
        priority: m.priority === 'high' ? 'HIGH' : 'NORMAL',
        ...(m.ttlSeconds === undefined ? {} : { ttl: `${String(m.ttlSeconds)}s` }),
        ...(m.threadId === undefined ? {} : { collapse_key: m.threadId }),
      },
    },
  };
}

/** Bytes of the APNs body; check against PUSH_PAYLOAD_LIMIT before sending. */
export function payloadSize(m: PushMessage): number {
  return new TextEncoder().encode(JSON.stringify(toApns(m).body)).length;
}
