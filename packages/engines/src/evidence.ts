/**
 * Verified field evidence: a photo or file bound to where and when it was
 * captured, with checks that flag anything that doesn't add up.
 */
import { distanceMeters, insideGeofence, isValidPoint, type Geofence, type Point } from './geo.ts';

export interface Evidence {
  /** SHA-256 of the file bytes, computed on the device before upload. */
  fileHash: string;
  location: Point & { accuracyMeters: number };
  /** When the device says it captured the file. */
  capturedAt: string;
  /** When the server received it. */
  receivedAt: string;
  /** Device clock at upload time, to detect a wrong clock. */
  deviceTimeAtUpload: string;
  capturedBy: string;
}

export type EvidenceIssue =
  | 'invalidLocation'
  | 'lowAccuracy'
  | 'outsideSite'
  | 'tooOld'
  | 'clockSkew'
  | 'capturedInFuture'
  | 'hashMismatch';

export interface EvidencePolicy {
  site?: Geofence | undefined;
  maxAccuracyMeters?: number | undefined;
  /** Max time between capture and upload (offline work needs slack). */
  maxAgeHours?: number | undefined;
  maxClockSkewMinutes?: number | undefined;
}

export const defaultEvidencePolicy = {
  maxAccuracyMeters: 50,
  maxAgeHours: 72,
  maxClockSkewMinutes: 10,
} as const;

/** Returns the problems found; an empty list means the evidence is consistent. */
export function checkEvidence(
  e: Evidence,
  policy: EvidencePolicy = {},
  actualFileHash?: string,
): EvidenceIssue[] {
  const p = {
    site: policy.site,
    maxAccuracyMeters: policy.maxAccuracyMeters ?? defaultEvidencePolicy.maxAccuracyMeters,
    maxAgeHours: policy.maxAgeHours ?? defaultEvidencePolicy.maxAgeHours,
    maxClockSkewMinutes: policy.maxClockSkewMinutes ?? defaultEvidencePolicy.maxClockSkewMinutes,
  };
  const issues: EvidenceIssue[] = [];
  const received = new Date(e.receivedAt).getTime();
  const skewMs = new Date(e.deviceTimeAtUpload).getTime() - received;
  const captured = new Date(e.capturedAt).getTime() - skewMs;

  if (!isValidPoint(e.location)) issues.push('invalidLocation');
  else {
    if (e.location.accuracyMeters > p.maxAccuracyMeters) issues.push('lowAccuracy');
    if (p.site && !insideGeofence(e.location, p.site)) issues.push('outsideSite');
  }
  if (Math.abs(skewMs) > p.maxClockSkewMinutes * 60000) issues.push('clockSkew');
  if (captured > received + 60000) issues.push('capturedInFuture');
  else if (received - captured > p.maxAgeHours * 3600000) issues.push('tooOld');
  if (actualFileHash !== undefined && actualFileHash !== e.fileHash) issues.push('hashMismatch');
  return issues;
}

/** Distance from the site center, for display ("captured 35 m from the site"). */
export function distanceFromSite(e: Evidence, site: Geofence): number | null {
  return 'center' in site ? Math.round(distanceMeters(e.location, site.center)) : null;
}
