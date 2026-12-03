import { readFileSync } from 'node:fs';

export type Role = 'owner' | 'crew';

export interface Draw {
  id: string;
  label: string;
  amount_cents: number;
  status: 'paid' | 'open';
  due_on: string;
  paid_on: string | null;
}

export interface Job {
  id: string;
  contact_id: string;
  customer: string;
  description: string;
  status: 'estimate_sent' | 'sold' | 'in_progress' | 'complete';
  sold_on: string | null;
  estimate_total_cents: number | null;
  contract_total_cents: number | null;
  draws: Draw[];
}

export type ContactResult = 'none' | 'left_voicemail' | 'no_answer' | 'spoke';

export interface Contact {
  id: string;
  name: string;
  type: 'lead' | 'customer';
  status: string;
  phone: string;
  email: string;
  town: string;
  source: string;
  last_contact_on: string;
  last_contact_result: ContactResult;
  follow_up_on: string | null;
  notes: string;
}

export interface Appointment {
  id: string;
  date: string;
  start: string;
  end: string;
  customer: string;
  type: string;
  status: 'scheduled' | 'completed';
  with: string;
  job_id: string | null;
}

export interface Shop {
  shop: { name: string; trade: string; timezone: string; as_of: string; disclaimer: string };
  contacts: Contact[];
  jobs: Job[];
  appointments: Appointment[];
}

/** Rows per page. Strings are also clipped so one result can never flood a model's context. */
export const CAP = 25;

export function loadDemoShop(): Shop {
  const file = new URL('../data/demo-shop.json', import.meta.url);
  return JSON.parse(readFileSync(file, 'utf8')) as Shop;
}

/** Unset means owner (the demo default). Anything unrecognised means crew: fail closed. */
export function parseRole(value: string | undefined): Role {
  if (value === undefined) return 'owner';
  const v = value.trim().toLowerCase();
  return v === 'owner' ? 'owner' : 'crew';
}

export function formatMoney(cents: number): string {
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100).toLocaleString('en-US');
  const rest = String(abs % 100).padStart(2, '0');
  return `${cents < 0 ? '-' : ''}$${dollars}.${rest}`;
}

export function paidCents(job: Job): number {
  return job.draws.filter((d) => d.status === 'paid').reduce((n, d) => n + d.amount_cents, 0);
}

/** Contract total minus paid draws. Null when the job is not sold yet (an estimate has no balance). */
export function balanceDueCents(job: Job): number | null {
  return job.contract_total_cents === null ? null : job.contract_total_cents - paidCents(job);
}

/**
 * The callback rule. A lead needs a callback when it is still open AND either we never reached
 * the person (voicemail, no answer, no contact) or a promised follow-up date has arrived.
 */
export function needsCallback(c: Contact, asOf: string): boolean {
  if (c.type !== 'lead' || c.status === 'won' || c.status === 'lost') return false;
  if (c.last_contact_result !== 'spoke') return true;
  return c.follow_up_on !== null && c.follow_up_on <= asOf;
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

export class CursorError extends Error {}

export function paginate<T>(rows: T[], cursor: string | undefined): { rows: T[]; total: number; next: string | null } {
  let start = 0;
  if (cursor !== undefined) {
    if (!/^\d{1,9}$/.test(cursor)) throw new CursorError('cursor must come from a previous result');
    start = Number(cursor);
  }
  const page = rows.slice(start, start + CAP);
  return { rows: page, total: rows.length, next: start + CAP < rows.length ? String(start + CAP) : null };
}

/** Plain fixed-window limiter. The clock is injectable so tests do not sleep. */
export class RateLimiter {
  private windowStart: number;
  private count = 0;
  private readonly maxCalls: number;
  private readonly windowMs: number;
  private readonly now: () => number;
  constructor(maxCalls: number, windowMs: number, now: () => number = Date.now) {
    this.maxCalls = maxCalls;
    this.windowMs = windowMs;
    this.now = now;
    this.windowStart = now();
  }
  take(): boolean {
    const t = this.now();
    if (t - this.windowStart > this.windowMs) {
      this.windowStart = t;
      this.count = 0;
    }
    if (this.count >= this.maxCalls) return false;
    this.count += 1;
    return true;
  }
}

/** Strip control characters and clip, so stored text cannot smuggle odd bytes or flood the context. */
export function clip(value: string, max = 300): string {
  // eslint-disable-next-line no-control-regex
  const clean = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ');
  return clean.length > max ? clean.slice(0, max - 1) + '…' : clean;
}
