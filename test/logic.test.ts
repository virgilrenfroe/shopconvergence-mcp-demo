import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CAP,
  CursorError,
  RateLimiter,
  balanceDueCents,
  formatMoney,
  loadDemoShop,
  needsCallback,
  paginate,
  paidCents,
  parseRole
} from '../src/logic.ts';
import type { Contact } from '../src/logic.ts';

const shop = loadDemoShop();
const asOf = shop.shop.as_of;

test('formatMoney prints dollars and cents from integer cents', () => {
  assert.equal(formatMoney(690000), '$6,900.00');
  assert.equal(formatMoney(0), '$0.00');
  assert.equal(formatMoney(5), '$0.05');
  assert.equal(formatMoney(123456789), '$1,234,567.89');
  assert.equal(formatMoney(-2500), '-$25.00');
});

test('every sold job: its draws add up to the contract total (data integrity)', () => {
  for (const job of shop.jobs) {
    if (job.contract_total_cents === null) {
      assert.equal(job.draws.length, 0, `${job.id} is unsold and must have no draws`);
      continue;
    }
    const sum = job.draws.reduce((n, d) => n + d.amount_cents, 0);
    assert.equal(sum, job.contract_total_cents, `${job.id} draws must sum to the contract`);
    for (const d of job.draws) assert.ok(Number.isInteger(d.amount_cents), `${d.id} must be integer cents`);
  }
});

test('balance due is the contract total minus paid draws, in cents', () => {
  const smith = shop.jobs.find((j) => j.id === 'JR-1001')!;
  assert.equal(paidCents(smith), 1150000);
  assert.equal(balanceDueCents(smith), 690000);
  const paidInFull = shop.jobs.find((j) => j.id === 'JR-1002')!;
  assert.equal(balanceDueCents(paidInFull), 0);
  const unsold = shop.jobs.find((j) => j.id === 'JR-1003')!;
  assert.equal(balanceDueCents(unsold), null);
});

function lead(over: Partial<Contact>): Contact {
  return {
    id: 'C-X', name: 'Test Lead', type: 'lead', status: 'contacted', phone: '336-555-0199', email: 'x@example.com',
    town: 'Oak Hollow', source: 'Test', last_contact_on: '2026-12-02', last_contact_result: 'spoke', follow_up_on: null, notes: '',
    ...over
  };
}

test('needsCallback: a voicemail is not a callback; a reached lead with no due date is fine', () => {
  assert.equal(needsCallback(lead({ last_contact_result: 'left_voicemail' }), asOf), true);
  assert.equal(needsCallback(lead({ last_contact_result: 'no_answer' }), asOf), true);
  assert.equal(needsCallback(lead({ last_contact_result: 'none' }), asOf), true);
  assert.equal(needsCallback(lead({ last_contact_result: 'spoke', follow_up_on: null }), asOf), false);
});

test('needsCallback: follow-up date that has arrived or passed counts, a future one does not', () => {
  assert.equal(needsCallback(lead({ follow_up_on: '2026-11-30' }), asOf), true);
  assert.equal(needsCallback(lead({ follow_up_on: asOf }), asOf), true);
  assert.equal(needsCallback(lead({ follow_up_on: '2026-12-04' }), asOf), false);
});

test('needsCallback: closed leads and customers never need a callback', () => {
  assert.equal(needsCallback(lead({ status: 'lost', last_contact_result: 'left_voicemail' }), asOf), false);
  assert.equal(needsCallback(lead({ status: 'won', last_contact_result: 'none' }), asOf), false);
  assert.equal(needsCallback(lead({ type: 'customer', status: 'active', last_contact_result: 'none' }), asOf), false);
});

test('paginate caps a page at 25 and hands back a cursor; bad cursors are rejected', () => {
  const rows = Array.from({ length: 30 }, (_, i) => i);
  const first = paginate(rows, undefined);
  assert.equal(first.rows.length, CAP);
  assert.equal(CAP, 25);
  assert.equal(first.next, '25');
  assert.equal(first.total, 30);
  const second = paginate(rows, first.next ?? undefined);
  assert.deepEqual(second.rows, [25, 26, 27, 28, 29]);
  assert.equal(second.next, null);
  for (const bad of ['-1', 'abc', '1.5', '99999999999999999999', ' 2']) {
    assert.throws(() => paginate(rows, bad), CursorError, `cursor ${JSON.stringify(bad)} must be rejected`);
  }
});

test('RateLimiter allows N calls per window, refuses the next, and recovers after the window', () => {
  let now = 1_000;
  const limiter = new RateLimiter(3, 60_000, () => now);
  assert.equal(limiter.take(), true);
  assert.equal(limiter.take(), true);
  assert.equal(limiter.take(), true);
  assert.equal(limiter.take(), false);
  now += 59_999;
  assert.equal(limiter.take(), false);
  now += 2;
  assert.equal(limiter.take(), true);
});

test('parseRole fails closed: unset means owner (demo default), anything unknown means crew', () => {
  assert.equal(parseRole(undefined), 'owner');
  assert.equal(parseRole('owner'), 'owner');
  assert.equal(parseRole('crew'), 'crew');
  assert.equal(parseRole('OWNER '), 'owner');
  assert.equal(parseRole('admin'), 'crew');
  assert.equal(parseRole(''), 'crew');
});
