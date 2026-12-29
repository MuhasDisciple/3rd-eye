'use strict';

// Keep helpers local. The n8n Code node embeds adapt.toString() verbatim.
function adapt(cfg, calendar, invoice, sent, now) {
  function read(value, parse) {
    try {
      if (!value || typeof value !== 'object' || Array.isArray(value) || value.error ||
          value.ok === false || (value.statusCode != null && value.statusCode !== 200)) return null;
      return parse(value);
    } catch {
      // A malformed source must never discard independent evidence.
      return null;
    }
  }
  function customer(email) {
    return typeof email === 'string' && email.trim() !== '' &&
      email.trim().toLowerCase() === cfg.customerEmail.trim().toLowerCase();
  }
  function visit(event) {
    if (!event.id || event.id !== cfg.eventId || event.status !== 'confirmed' ||
        (event.kind != null && event.kind !== 'calendar#event') ||
        !Array.isArray(event.attendees) || !event.attendees.some(a => customer(a?.email))) return null;
    const start = event.start;
    if (!start || (start.date != null && start.dateTime != null)) return null;
    let date = start.date;
    if (start.dateTime != null) {
      const dt = start.dateTime;
      if (typeof dt !== 'string' ||
          !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)?$/.test(dt) ||
          !Number.isFinite(Date.parse(dt)) ||
          (!/(Z|[+-]\d\d:\d\d)$/.test(dt) && !start.timeZone)) return null;
      // Compare the date displayed at the event's own offset, not its UTC date.
      date = dt.slice(0, 10);
    }
    if (typeof date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(date) ||
        new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) !== date) return null;
    return {id: event.id, date, proof: 'Google Calendar event ' + event.id + ' confirmed for ' + date};
  }
  function fee(bill) {
    if (!bill.id || bill.id !== cfg.invoiceId || !customer(bill.customer_email) ||
        bill.currency !== 'usd' || (bill.object != null && bill.object !== 'invoice') ||
        (bill.status != null && !['open', 'draft', 'paid'].includes(bill.status)) ||
        bill.latest_revision != null || bill.last_finalization_error) return null;
    const list = bill.lines;
    if (!Array.isArray(list?.data) || list.has_more !== false ||
        (list.total_count != null && list.total_count !== list.data.length)) return null;
    // This pilot observes one explicit fee line, not net payments or refunds.
    // Discounts, credits, prorations and offsets require a separate reconciliation.
    function adjusted(obj) {
      return obj.discount != null || obj.proration === true ||
        obj.parent?.invoice_item_details?.proration === true ||
        obj.parent?.subscription_item_details?.proration === true ||
        ['discounts', 'discount_amounts', 'total_discount_amounts', 'pretax_credit_amounts',
          'total_pretax_credit_amounts', 'credit_notes', 'refunds'].some(k =>
          obj[k] != null && (!Array.isArray(obj[k]) || obj[k].length !== 0)) ||
        ['pre_payment_credit_notes_amount', 'post_payment_credit_notes_amount',
          'starting_balance', 'ending_balance', 'amount_refunded', 'amount_overpaid'].some(k =>
          obj[k] != null && obj[k] !== 0);
    }
    if (adjusted(bill)) return null;
    let cents = null;
    const ids = new Set();
    for (const line of list.data) {
      if (!line || typeof line.id !== 'string' || !line.id || ids.has(line.id) ||
          (line.invoice != null && line.invoice !== bill.id) ||
          (line.currency != null && line.currency !== 'usd') ||
          !Number.isSafeInteger(line.amount) || line.amount < 0 || adjusted(line)) return null;
      ids.add(line.id);
      if (line.id === cfg.feeLineId) cents = line.amount;
    }
    if (cents === null) return null;
    return {id: bill.id, cents, proof: 'Stripe invoice ' + bill.id + ', line ' + cfg.feeLineId + ', ' + cents + ' USD cents'};
  }
  function delivery(msg) {
    if (typeof msg.id !== 'string' || !msg.id || !Array.isArray(msg.labelIds) ||
        !msg.labelIds.includes('SENT') || msg.labelIds.includes('DRAFT') ||
        !Array.isArray(msg.payload?.headers)) return null;
    function header(name) {
      const matches = msg.payload.headers.filter(h => h?.name?.toLowerCase() === name);
      if (matches.length !== 1 || typeof matches[0].value !== 'string') return '';
      return matches[0].value.replace(/\r\n[ \t]+/g, ' ').trim();
    }
    // Accept simple mailbox lists, including quoted display names. Reject unusual
    // address syntax rather than finding the customer inside a display name.
    const to = header('to');
    const address = /(?:(?:"(?:[^"\\\r\n]|\\.)*"[ \t]*|[^,;<>"@()\r\n]*)<([^<>,\s"]+)>|([^<>,\s"]+))[ \t]*(?:,[ \t]*|$)/y;
    let matched = false;
    if (!to || to.endsWith(',')) return null;
    while (address.lastIndex < to.length) {
      const hit = address.exec(to);
      if (!hit) return null;
      if (customer(hit[1] || hit[2])) matched = true;
    }
    const tokens = header('subject').split(/[^\p{L}\p{N}_-]+/u);
    if (!matched || !tokens.includes(cfg.invoiceId) || !tokens.includes(cfg.revisionToken)) return null;
    const ms = Number(msg.internalDate);
    if (!['string', 'number'].includes(typeof msg.internalDate) || !/^\d+$/.test(String(msg.internalDate)) ||
        !Number.isSafeInteger(ms) || !(ms > Date.parse(cfg.promisedAt) && ms <= Date.parse(now))) return null;
    // SENT metadata is evidence of a sent-folder record, not customer receipt.
    return {id: cfg.invoiceId, sentAt: new Date(ms).toISOString(),
      proof: 'Gmail SENT message ' + msg.id + ' references ' + cfg.invoiceId + ' ' + cfg.revisionToken};
  }
  return {observedAt: now, visit: read(calendar, visit), fee: read(invoice, fee), delivery: read(sent, delivery)};
}

module.exports = {adapt};
