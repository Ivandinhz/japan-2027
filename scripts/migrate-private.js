#!/usr/bin/env node
// One-off move to separate logins (Dec 2026). Moves each person's private items
// out of the shared collections into private/<Name>/...
//   flights and insurance          -> private/<Name>/bookings
//   booking refs on shared bookings -> private/<Name>/refs (one copy per person on the booking)
//   budgets in meta/settings        -> private/<Name>/meta/settings
//   spends paid by and split only to one person -> private/<Name>/expenses
//   receipt photos                  -> private/<owner>/receipts
// Usage, from japan-2027-site/:
//   node scripts/migrate-private.js            shows what would change
//   node scripts/migrate-private.js --apply    makes the changes (back up first)
//   node scripts/migrate-private.js --file backup/x.json --out y.json   applies to a backup file, offline
const fs = require('fs');

function plan(data) {
  const { PEOPLE } = { PEOPLE: ['Ivan', 'Shae', 'Joeyy', 'Sammie', 'Isaac', 'Alex'] };
  const ops = []; // [kind, path, value|field]
  const crewOf = who => { const w = (who || []).filter(n => PEOPLE.includes(n)); return w.length ? w : PEOPLE; };
  for (const [id, b] of Object.entries(data.bookings || {})) {
    if (b.kind === 'Flight' || b.kind === 'Insurance') {
      for (const p of crewOf(b.who)) ops.push(['set', `private/${p}/bookings/${id}`, { ...b, id, who: [p] }]);
      ops.push(['delete', `bookings/${id}`]);
    } else if (b.ref) {
      for (const p of crewOf(b.who)) ops.push(['set', `private/${p}/refs/${id}`, { id, ref: b.ref }]);
      ops.push(['unset', `bookings/${id}`, 'ref']);
    }
  }
  const st = (data.meta || {}).settings;
  if (st && st.budgets) {
    for (const [p, v] of Object.entries(st.budgets)) if (PEOPLE.includes(p) && v !== '' && v != null) ops.push(['set', `private/${p}/meta/settings`, { id: 'settings', budget: +v }]);
    ops.push(['unset', 'meta/settings', 'budgets']);
  }
  for (const [id, e] of Object.entries(data.expenses || {})) {
    const s = e.split || [];
    if (PEOPLE.includes(e.paidBy) && s.length === 1 && s[0] === e.paidBy) {
      ops.push(['set', `private/${e.paidBy}/expenses/${id}`, { ...e, id }]);
      ops.push(['delete', `expenses/${id}`]);
    }
  }
  for (const [id, r] of Object.entries(data.receipts || {})) {
    const e = (data.expenses || {})[r.exp] || {};
    const owner = [r.by, e.by, e.paidBy].find(n => PEOPLE.includes(n)) || 'Ivan';
    ops.push(['set', `private/${owner}/receipts/${id}`, { id, exp: r.exp, img: r.img, at: r.at }]);
    ops.push(['delete', `receipts/${id}`]);
    if (r.exp && e.id) ops.push(['merge', `expenses/${r.exp}`, { rby: owner }]);
  }
  return ops;
}

function applyOffline(data, ops) {
  const out = JSON.parse(JSON.stringify(data));
  const split = p => { const i = p.lastIndexOf('/'); return [p.slice(0, i), p.slice(i + 1)]; };
  for (const [kind, path, v] of ops) {
    const [c, id] = split(path);
    out[c] = out[c] || {};
    if (kind === 'set') out[c][id] = v;
    else if (kind === 'delete') delete out[c][id];
    else if (kind === 'unset') { if (out[c][id]) delete out[c][id][v]; }
    else if (kind === 'merge') { if (out[c][id]) Object.assign(out[c][id], v); else for (const k of Object.keys(out)) if (k.endsWith('/expenses') && out[k][id]) Object.assign(out[k][id], v); }
  }
  return out;
}

(async () => {
  const args = process.argv.slice(2);
  const fi = args.indexOf('--file');
  if (fi >= 0) {
    const data = JSON.parse(fs.readFileSync(args[fi + 1], 'utf8'));
    const ops = plan(data);
    const oi = args.indexOf('--out');
    fs.writeFileSync(args[oi + 1], JSON.stringify(applyOffline(data, ops), null, 1));
    console.log(ops.length, 'changes written to', args[oi + 1]);
    return;
  }
  const db = require('./db.js');
  const tok = await db.token();
  const data = {};
  for (const c of ['bookings', 'expenses', 'meta', 'receipts']) data[c] = await db.list(tok, c);
  const ops = plan(data);
  for (const [kind, path, v] of ops) console.log(kind.padEnd(6), path, kind === 'unset' ? '(' + v + ')' : '');
  if (!args.includes('--apply')) { console.log(`\n${ops.length} changes. Nothing changed yet. Run with --apply to make them.`); return; }
  // Copy first, then remove, so nothing is lost if this stops halfway.
  const order = k => ({ set: 0, merge: 1, unset: 2, delete: 3 })[k];
  for (const [kind, path, v] of [...ops].sort((a, b) => order(a[0]) - order(b[0]))) {
    if (kind === 'set') await db.setDoc(tok, path, v);
    else if (kind === 'merge') { const cur = await db.get(tok, path); if (cur) await db.setDoc(tok, path, { ...cur, ...v }); }
    else if (kind === 'unset') await db.unset(tok, path, v);
    else await db.del(tok, path);
  }
  console.log(`\nDone: ${ops.length} changes.`);
})().catch(e => { console.error('Failed:', e.message); process.exit(1); });
