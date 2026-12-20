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
//   node scripts/db.js unset bookings/jl52 ref                    removes one field
//   node scripts/db.js delete todo/abc123
//   node scripts/db.js backup backup/trip-data.json             saves everything to a file
//
// Data shape: shared by all six: days (id YYYY-MM-DD), ideas, todo, meta.
// Per travel group: groups/<ivan-shae-joeyy|sammie-isaac-alex>/<bookings|expenses>/<id>.
// Private, one area per person: private/<Ivan|Shae|Joeyy|Sammie|Isaac|Alex>/<bookings|refs|expenses|meta|receipts>/<id>.
// Paths work for both, e.g. private/Ivan/bookings/jl52.

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const PROJECT = 'japan-2027-idf';
const COLS = ['days', 'bookings', 'expenses', 'ideas', 'todo', 'meta', 'travel'];
const PEOPLE = ['Ivan', 'Shae', 'Joeyy', 'Sammie', 'Isaac', 'Alex'];
const PCOLS = ['bookings', 'refs', 'expenses', 'meta', 'receipts'];
const GROUPS = ['ivan-shae-joeyy', 'sammie-isaac-alex'];
const ALL = [...COLS, ...GROUPS.flatMap(g => ['bookings', 'expenses'].map(c => `groups/${g}/${c}`)), ...PEOPLE.flatMap(p => PCOLS.map(c => `private/${p}/${c}`))];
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
const check = p => { if (!/^([a-z]+|private\/(Ivan|Shae|Joeyy|Sammie|Isaac|Alex)\/[a-z]+|groups\/(ivan-shae-joeyy|sammie-isaac-alex)\/[a-z]+)\/[^/]+$/.test(p || '')) throw new Error('Path must look like collection/id or private/Name/collection/id'); return p; };
const get = async (tok, p) => { const r = await fetch(`${BASE}/${check(p)}`, { headers: { Authorization: 'Bearer ' + tok } }); if (r.status === 404) return null; const j = await r.json(); if (!r.ok) throw new Error(`${r.status} ${j.error?.message || ''}`); return fromFields(j.fields || {}); };
const setDoc = (tok, p, data) => call(tok, `${BASE}/${check(p)}`, { method: 'PATCH', body: JSON.stringify({ fields: toFields(data) }) });
const unset = (tok, p, field) => call(tok, `${BASE}/${check(p)}?updateMask.fieldPaths=${encodeURIComponent('`' + field + '`')}`, { method: 'PATCH', body: JSON.stringify({ fields: {} }) });
const del = (tok, p) => call(tok, `${BASE}/${check(p)}`, { method: 'DELETE' });
module.exports = { token, list, get, setDoc, unset, del, PEOPLE, GROUPS };

if (require.main === module) (async () => {
  const [cmd, a, b] = process.argv.slice(2);
  const tok = await token();
  if (cmd === 'count') {
    for (const c of ALL) { const n = Object.keys(await list(tok, c)).length; if (n || COLS.includes(c)) console.log(c, n); }
  } else if (cmd === 'list') {
    for (const [id, d] of Object.entries(await list(tok, a))) console.log(JSON.stringify({ id, ...d }));
  } else if (cmd === 'get') {
    console.log(JSON.stringify(await get(tok, a), null, 1));
  } else if (cmd === 'set' || cmd === 'merge') {
    const data = JSON.parse(b);
    const mask = cmd === 'merge' ? '?' + Object.keys(data).map(k => 'updateMask.fieldPaths=' + encodeURIComponent('`' + k + '`')).join('&') : '';
    await call(tok, `${BASE}/${check(a)}${mask}`, { method: 'PATCH', body: JSON.stringify({ fields: toFields(data) }) });
    console.log(cmd === 'set' ? 'Saved' : 'Updated', a);
  } else if (cmd === 'unset') {
    await unset(tok, a, b);
    console.log('Removed', b, 'from', a);
  } else if (cmd === 'delete') {
    await call(tok, `${BASE}/${check(a)}`, { method: 'DELETE' });
    console.log('Deleted', a);
  } else if (cmd === 'backup') {
    const all = {};
    for (const c of ALL) { const o = await list(tok, c); if (Object.keys(o).length || COLS.includes(c)) all[c] = o; }
    fs.mkdirSync(path.dirname(a), { recursive: true });
    fs.writeFileSync(a, JSON.stringify(all, null, 1));
    console.log('Saved', Object.values(all).reduce((n, o) => n + Object.keys(o).length, 0), 'items to', a);
  } else {
    console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 19).join('\n'));
  }
})().catch(e => { console.error('Failed:', e.message); process.exit(1); });
