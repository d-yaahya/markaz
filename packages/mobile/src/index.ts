/**
 * @markaz/mobile — app logic shared by the Android and iOS apps and their server, independent of
 * the mobile framework (ADR-0009). Platform features come in through small adapter interfaces.
 */
export * from './version.ts';
export * from './deeplinks.ts';
export * from './push.ts';
export * from './permissions.ts';
export * from './app-lock.ts';
export * from './offline-queue.ts';
