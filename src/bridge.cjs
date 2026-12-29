'use strict';

// Also serialized into an n8n Code node. Keep every dependency inside this function.
function bridge(source, payload) {
  const out = [], ids = new Set();
  const check = (condition, label = 'payload') => {
    if (!condition) throw new Error('Invalid bridge ' + label + '. No records imported.');
  };
  const obj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  check(['basebase', 'promise_ledger', 'the_machine', 'etherlabs', 'connectai'].includes(source), 'source');
  check(obj(payload) || Array.isArray(payload));
  // Count UTF-8 bytes without a Node Buffer dependency. Input must already be parsed JSON.
  const encoded = JSON.stringify(payload);
  check(encoded.length <= 1048576 && encodeURIComponent(encoded).replace(/%../g, 'x').length <= 1048576, 'size (1 MiB maximum)');
  const rows = a => {
    check(Array.isArray(a) && a.length <= 100 && a.every(obj), 'rows (100 maximum)');
    return a;
  };
  const clean = (v, n = 160) => {
    if (v == null) return '';
    check(typeof v === 'string', 'text');
    const s = v.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ')
      .replace(/\s+/g, ' ').trim().replace(/</g, '‹').replace(/>/g, '›').replace(/^[=+\-@]/, "'$&");
    return s.length > n ? s.slice(0, n - 1).replace(/[\uD800-\uDBFF]$/, '') + '…' : s;
  };
  const required = (v, n) => {
    const s = clean(v, n);
    check(s, 'required text');
    return s;
  };
  const key = v => {
    check(typeof v === 'string' && v.trim() && v.length <= 200 && !/[\u0000-\u001f\u007f]/.test(v), 'identifier');
    return encodeURIComponent(v);
  };
  function stamp(v) {
    if (!v) return '';
    check(typeof v === 'string', 'date');
    // Some upstream snapshots append Z to an already explicit UTC offset.
    const s = v.replace(/\+00:00Z$/, 'Z');
    if (!/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d))?$/.test(s) ||
        !Number.isFinite(Date.parse(s)) || new Date(s.slice(0,10)).toISOString().slice(0,10) !== s.slice(0,10)) return '';
    return s.length === 10 ? s : new Date(s).toISOString();
  }
  function add(keys, customer, title, owner, detail, evidence, observed, concern = false) {
    const id = [source, ...keys.map(key)].join(':');
    check(out.length < 100 && !ids.has(id), 'duplicate ID or item limit');
    ids.add(id);
    out.push({id, customer: clean(customer), title: required(title, 200), owner: clean(owner),
      detail: required(detail, 1200), evidence: required(evidence, 500),
      observed_at: stamp(observed), concern});
  }
  const join = (...parts) => parts.filter(Boolean).join(' · ');
  if (source === 'basebase') {
    if (Object.hasOwn(payload, 'memories')) {
      for (const m of rows(payload.memories)) {
        add(['memory',m.id], '', clean(m.category) || 'Saved memory', m.created_by_user_id,
          m.content, join('Basebase memory', m.id), m.updated_at || m.created_at);
      }
    } else {
      for (const d of rows(payload.deals)) {
        check(d.amount == null || Number.isFinite(d.amount), 'deal amount');
        add(['deal',d.id], d.account_name, d.name, d.owner_name,
          join('Deal', clean(d.stage), d.amount != null && 'Amount ' + d.amount,
            d.close_date && 'Close date ' + clean(d.close_date)), 'Basebase deal ' + d.id);
      }
      for (const a of rows(payload.accounts)) {
        add(['account',a.id], a.name, a.name, '', join('Account',clean(a.industry),clean(a.domain)), 'Basebase account ' + a.id);
      }
    }
  } else if (source === 'promise_ledger') {
    const backup = payload.exportedFrom === 'Promise Ledger' && payload.version === 1;
    const packs = backup ? rows(payload.workspaces) : [payload];
    for (const pack of packs) {
      if (backup && pack.analysis === null) continue;
      const a = pack.analysis;
      check(obj(a) && obj(a.account) && ['sample','byo'].includes(a.account.kind), 'analysis');
      check(!pack.account || pack.account.id === a.account.id, 'account');
      const sample = a.account.kind === 'sample' || pack.syntheticData === true;
      const account = required(a.account.name);
      const docs = rows(a.sources);
      for (const c of rows(a.commitments)) {
        check(['committed','tentative'].includes(c.intent) &&
          ['blocked','overdue','verify','on-track','verified','discussed','unknown'].includes(c.verdict), 'commitment');
        const cites = rows(c.evidence);
        check(cites.length && cites.length <= 6, 'citations');
        const refs = cites.map(e => {
          const doc = docs.find(d => d.id === e.sourceId && d.accountId === a.account.id);
          check(doc && typeof doc.text === 'string' && typeof e.quote === 'string' && e.quote.trim() &&
            doc.text.replace(/\s+/g,' ').includes(e.quote.replace(/\s+/g,' ').trim()), 'source quotation');
          return required(e.sourceId);
        });
        const issue = !sample && c.intent === 'committed' && ['blocked','overdue','verify','unknown'].includes(c.verdict);
        add([backup ? pack.id : a.account.id,c.id],account,c.title,c.owner,
          join(sample && 'Sample', c.intent, c.verdict, c.dueDate && 'Due ' + clean(c.dueDate),
            clean(c.reason,480),clean(c.nextAction,360)), refs.join(', ') + ' — ' + clean(cites[0].quote,360), a.asOf,issue);
      }
    }
  } else if (source === 'the_machine') {
    const list = Array.isArray(payload) ? payload : payload.promises ?? [payload];
    for (const p of rows(list)) {
      check(['mine','theirs'].includes(p.direction), 'promise direction');
      const state = required(p.state);
      const mine = p.direction === 'mine';
      const refs = p.sources ?? [];
      check(Array.isArray(refs) && refs.every(x => typeof x === 'string'), 'source references');
      add([p.id], p.who, p.what, mine ? 'Account owner' : p.who,
        join(mine ? 'Outgoing promise' : 'Incoming promise',state,p.due && 'Due ' + clean(p.due), clean(p.what,920)),
        join(p.id, refs.slice(0,6).join(', ')), p.made_at, mine && ['open','card'].includes(state));
    }
  } else if (source === 'etherlabs') {
    for (const e of rows(Array.isArray(payload) ? payload : [payload])) {
      check(['finding','clear','blocked','grace'].includes(e.outcome) &&
        ['none','low','medium','high'].includes(e.severity) && obj(e.evidence), 'evaluation');
      const amounts = ['expected_value','actual_value','difference','impact_estimate'].map(k => {
        if (e[k] == null) return '';
        check(typeof e[k] === 'string' && /^-?\d+(?:\.\d+)?$/.test(e[k]) && e[k].length < 50,'decimal');
        return k.replaceAll('_',' ') + ' ' + e[k];
      });
      add([e.finding_key],required(e.customer_id),required(e.rule_id).replaceAll('_',' '),'',
        join(e.outcome,e.severity,clean(e.currency),...amounts, clean(e.evidence.reason,350)),
        join('Etherlabs',clean(e.rule_version),e.finding_key), '', ['finding','blocked'].includes(e.outcome));
    }
  } else {
    const result = payload.result ?? payload;
    check(obj(result) && !result.isError && !payload.error, 'MCP response');
    const data = result.structuredContent ?? result;
    for (const p of rows(data.passages)) {
      const type = required(p.sourceType);
      add([p.chunkId], '', 'Search passage · ' + type, '', p.text,
        join(type,clean(p.breadcrumb?.externalId),p.chunkId),p.occurredAt);
    }
  }
  return out;
}

module.exports = {bridge};
