'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {adapt} = require('../src/adapter.cjs');

const cfg = {
  customer: 'Robin', job: 'job-122', customerEmail: 'robin@example.test', eventId: 'evt122',
  invoiceId: 'in_122', feeLineId: 'il_456', expectedDate: '2026-12-30', feeCents: 15000,
  promisedAt: '2026-12-20T10:00:00Z', deadline: '2026-12-24T12:00:00Z',
  quote: 'Move the visit, waive the fee, and send a revised invoice.', source: 'msg1', revisionToken: 'REV-2'
};
const now = '2026-12-29T10:00:00Z';
const event = {id: cfg.eventId, status: 'confirmed', attendees: [{email: cfg.customerEmail}],
  start: {dateTime: '2026-12-30T23:30:00-05:00'}};
const line = {id: cfg.feeLineId, amount: 15000, currency: 'usd', discounts: [], discount_amounts: []};
const bill = {object: 'invoice', id: cfg.invoiceId, customer_email: cfg.customerEmail, currency: 'usd',
  status: 'open', discounts: [], lines: {data: [line], has_more: false}};
function payload(to = '"West, Robin" <Robin@example.test>', subject = 'Revised [in_122] REV-2') {
  return {headers: [{name: 'tO', value: to}, {name: 'Subject', value: subject}]};
}
const mail = {id: 'ab123', labelIds: ['SENT'], payload: payload(),
  internalDate: String(Date.parse('2026-12-25T01:02:03Z'))};
const observe = (e = event, i = bill, s = mail) => adapt(cfg, e, i, s, now);
const good = observe();

test('adapter can be embedded in n8n without module dependencies', () => {
  const isolated = new Function('return (' + adapt.toString() + ')')();
  assert.deepEqual(isolated(cfg, event, bill, mail, now), good);
  assert.equal(good.observedAt, now);
  for (const key of ['visit', 'fee', 'delivery']) assert.ok(good[key].proof);
  assert.equal(good.visit.id, cfg.eventId);
  assert.equal(good.fee.id, cfg.invoiceId);
  assert.equal(good.delivery.id, cfg.invoiceId);
});
test('Calendar returns observed local day, including all-day and wrong-day visits', () => {
  assert.equal(good.visit.date, '2026-12-30');
  assert.equal(observe({...event, start: {date: '2027-01-03'}}).visit.date, '2027-01-03');
  for (const bad of [{id: 'wrong'}, {status: 'cancelled'}, {attendees: [{email: 'j@example.test'}]},
    {start: {date: '2026-02-30'}}, {start: {dateTime: '2026-11-30T26:00:00Z'}}, {start: {}}]) {
    assert.equal(observe({...event, ...bad}).visit, null);
  }
});
test('Stripe observes the pinned amount and never infers a waiver from a missing line', () => {
  const lines = (...data) => ({lines: {has_more: false, data}});
  for (const amount of [0, 5700, 15000]) {
    assert.equal(observe(event, {...bill, ...lines({...line, amount})}).fee.cents, amount);
  }
  for (const bad of [lines(), lines({...line, id: 'other'}), lines(line, line),
    {lines: {data: [line]}}, {lines: {...bill.lines, has_more: true}}, {lines: {...bill.lines, total_count: 2}},
    {currency: 'eur'}, {status: 'void'}, {id: 'wrong'}, {customer_email: 'j@example.test'},
    {post_payment_credit_notes_amount: 15000}, {discounts: ['di_22']}, {latest_revision: 'in_999'},
    lines(line, {id: 'credit', amount: -15000}), lines({...line, currency: 'cad'}),
    lines({...line, amount: '0'}), lines({...line, amount: 0.3}), lines({...line, discount_amounts: [{amount: 1}]}),
    lines({...line, parent: {invoice_item_details: {proration: true}}})]) {
    assert.equal(observe(event, {...bill, ...bad}).fee, null, JSON.stringify(bad));
  }
});
test('Gmail checks To, subject tokens and time, allowing a late sent record', () => {
  const delivered = patch => observe(event, bill, {...mail, ...patch}).delivery;
  assert.equal(good.delivery.sentAt, '2026-12-25T01:02:03.000Z');
  for (const to of [cfg.customerEmail, 'Jo <jo@example.test>, Robin <robin@example.test>']) {
    assert.deepEqual(delivered({payload: payload(to)}), good.delivery);
  }
  for (const to of ['robin@example.test.invalid', 'xrobin@example.test',
    '"robin@example.test" <other@example.test>', 'robin@example.test <other@example.test>']) {
    assert.equal(delivered({payload: payload(to)}), null);
  }
  for (const subject of ['in_122 REV-20', 'in_122 REV-2-old', 'xin_122 REV-2', 'in_1220 REV-2', 'in_122']) {
    assert.equal(delivered({payload: payload(cfg.customerEmail, subject)}), null);
  }
  for (const internalDate of [Date.parse(cfg.promisedAt), Date.parse(cfg.promisedAt) - 1,
    Date.parse(now) + 1, 'abc', null]) assert.equal(delivered({internalDate}), null);
  assert.equal(delivered({labelIds: ['INBOX']}), null);
  assert.equal(delivered({payload: {headers: [...payload().headers, {name: 'TO', value: cfg.customerEmail}]}}), null);
});
test('error responses, absent values and malformed source objects are isolated', () => {
  for (const bad of [null, {}, [], {error: {message: 'Unavailable'}}, {get id() { throw Error('error'); }}]) {
    assert.deepEqual(observe(bad), {...good, visit: null});
    assert.deepEqual(observe(event, bad), {...good, fee: null});
    assert.deepEqual(observe(event, bill, bad), {...good, delivery: null});
  }
  assert.deepEqual(adapt(cfg, undefined, undefined, undefined, now),
    {observedAt: now, visit: null, fee: null, delivery: null});
});
