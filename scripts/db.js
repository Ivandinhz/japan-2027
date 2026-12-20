#!/usr/bin/env node
// Read and change the planner's data in Firestore, using the Firebase CLI's sign-in
// on this computer (run `firebase login` first). The owner account bypasses the
// trip-password rules, so be careful with set/merge/delete.
//
//   node scripts/db.js count
//   node scripts/db.js list bookings
//   node scripts/db.js get days/2027-01-23
//   node scripts/db.js set bookings/new-id '{"title":"…"}'     replaces the whole item
//   node scripts/db.js merge days/2027-01-23 '{"mark":"…"}'     changes only these fields
//   node scripts/db.js delete todo/abc123
//   node scripts/db.js backup backup/trip-data.json             saves everything to a file
//
// Data shape: collections days (id YYYY-MM-DD), bookings, expenses, ideas, todo, meta.

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const PROJECT = 'japan-2027-idf';
const COLS = ['days', 'bookings', 'expenses', 'ideas', 'todo', 'meta'];
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

function firebaseTools() {
  const root = execSync('npm root -g').toString().trim();
  return require(path.join(root, 'firebase-tools', 'lib', 'auth'));
}

async function token() {
  const auth = firebaseTools();
  const acct = auth.getGlobalDefaultAccount();
  if (!acct) throw new Error('Not signed in. Run: firebase login');
  const t = await auth.getAccessToken(acct.tokens.refresh_token, ['https://www.googleapis.com/auth/cloud-platform']);
  return t.access_token;
}

// Firestore REST values <-> plain JSON
function toValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue) } };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'object') return { mapValue: { fields: toFields(v) } };
  return { stringValue: String(v) };
}
function toFields(o) { return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, toValue(v)])); }
function fromValue(v) {
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromValue);
  if ('mapValue' in v) return fromFields(v.mapValue.fields || {});
  return null;
}
function fromFields(f) { return Object.fromEntries(Object.entries(f).map(([k, v]) => [k, fromValue(v)])); }

async function call(tok, url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${r.status} ${j.error?.message || ''}`);
  return j;
}
async function list(tok, col) {
  const out = {};
  let page = '';
  do {
    const j = await call(tok, `${BASE}/${col}?pageSize=300${page ? '&pageToken=' + page : ''}`);
    for (const d of j.documents || []) out[d.name.split('/').pop()] = fromFields(d.fields || {});
    page = j.nextPageToken || '';
  } while (page);
  return out;
}
const check = p => { if (!/^[a-z]+\/[^/]+$/.test(p || '')) throw new Error('Path must look like collection/id'); return p; };

(async () => {
  const [cmd, a, b] = process.argv.slice(2);
  const tok = await token();
  if (cmd === 'count') {
    for (const c of COLS) console.log(c, Object.keys(await list(tok, c)).length);
  } else if (cmd === 'list') {
    for (const [id, d] of Object.entries(await list(tok, a))) console.log(JSON.stringify({ id, ...d }));
  } else if (cmd === 'get') {
    const j = await call(tok, `${BASE}/${check(a)}`);
    console.log(JSON.stringify(fromFields(j.fields || {}), null, 1));
  } else if (cmd === 'set' || cmd === 'merge') {
    const data = JSON.parse(b);
    const mask = cmd === 'merge' ? '?' + Object.keys(data).map(k => 'updateMask.fieldPaths=' + encodeURIComponent('`' + k + '`')).join('&') : '';
    await call(tok, `${BASE}/${check(a)}${mask}`, { method: 'PATCH', body: JSON.stringify({ fields: toFields(data) }) });
    console.log(cmd === 'set' ? 'Saved' : 'Updated', a);
  } else if (cmd === 'delete') {
    await call(tok, `${BASE}/${check(a)}`, { method: 'DELETE' });
    console.log('Deleted', a);
  } else if (cmd === 'backup') {
    const all = {};
    for (const c of COLS) all[c] = await list(tok, c);
    fs.mkdirSync(path.dirname(a), { recursive: true });
    fs.writeFileSync(a, JSON.stringify(all, null, 1));
    console.log('Saved', Object.values(all).reduce((n, o) => n + Object.keys(o).length, 0), 'items to', a);
  } else {
    console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 15).join('\n'));
  }
})().catch(e => { console.error('Failed:', e.message); process.exit(1); });
