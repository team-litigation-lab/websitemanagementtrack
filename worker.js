/* Serves this course to people signed in on the LSH Training Portal, and to nobody else.
   The Portal's card opens /api/launch?tool=<TOOL>, which sends the person here with a ticket good for 5 minutes. The Portal checks the
   ticket (/api/verify-ticket), so no secret is kept here. Each ticket works once; the session it starts lasts 8 hours (LSH_KV, under PREFIX).
   The Scorecard: rec:<Portal account id> is a trainee's own record (answers, best scores, last step), which only they write; mark:<id> is
   what trainers write about them (practice scores, a remark). Kept apart so the two never overwrite each other.
   🧑‍💼 The staff edition (a ticket for STAFF_TOPIC) is the same course, self-paced: its practices are written and handed in, no trainer marks
   them, and its records are its own (staff.js, under STAFF_PREFIX). */
import { staffSignIn, staffWork, staffSave, isBlocked, newest } from './staff.js';
import { PRACTICES } from './staff-days.js';
const PORTAL = 'https://cm-training-activity.pages.dev';
const HOURS = 8, COOKIE = 'lsh_track';
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const HEAD = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex', 'Content-Security-Policy': "frame-ancestors 'none'" };
const page = (env, title, msg) => new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${esc(env.TITLE)}</title></head>
<body style="font-family:Arial,sans-serif;background:#1a2238;color:#fff;text-align:center;padding:60px 20px"><h1 style="font-size:22px">${esc(title)}</h1><p>${esc(msg)}</p><p><a href="${PORTAL}/programs.html" style="color:#e8b84a;font-weight:700">Back to LSH Academy Index</a></p></body></html>`,
    { status: 401, headers: { ...HEAD, 'Content-Type': 'text/html; charset=UTF-8' } });
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha = async (t) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));

async function signIn(env, ticket) {
    let who = null;
    try {
        const r = await fetch(PORTAL + '/api/verify-ticket', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ticket }) });
        who = await r.json();
        if (!r.ok) who.ok = false;
    } catch (e) { return page(env, 'Couldn\'t reach the Portal', 'Your sign-in couldn\'t be checked. Please open the course from the Portal again.'); }
    // only a ticket the Portal made for this course (p), for a person
    const staff = !!who && !!env.STAFF_TOPIC && who.p === env.STAFF_TOPIC;
    if (!who || who.ok !== true || (who.p !== env.TOOL && !staff) || who.system) return page(env, 'This link has expired', 'Please open the course from the Portal again.');
    const used = env.PREFIX + 'used:' + await sha(ticket);
    if (await env.LSH_KV.get(used)) return page(env, 'This link was already used', 'Please open the course from the Portal again.');
    await env.LSH_KV.put(used, '1', { expirationTtl: 900 });
    const id = hex(crypto.getRandomValues(new Uint8Array(32)));
    const me = { role: who.admin ? 'trainer' : 'trainee', name: who.admin ? who.name || '' : who.full || `${who.first} ${who.last}`, ...(staff ? { staff: true } : {}) };
    if (staff && !who.admin) {
        if (!who.u) return page(env, 'Your account couldn\'t be found', 'Please open the course from the Portal again.');
        const mine = await staffSignIn(env.LSH_KV, env.STAFF_PREFIX, who);
        if (!mine) return page(env, 'Access revoked', 'Your access to this course has been closed. Please ask your administrator if you believe this is a mistake.');
        Object.assign(me, mine);
    } else if (!who.admin) {
        if (!who.u) return page(env, 'Your account couldn\'t be found', 'Please open the course from the Portal again.');
        me.id = String(who.u); me.batch = who.batch || '';
        // on the Scorecards from the first visit, under the name and batch the Portal has today
        const key = env.PREFIX + 'rec:' + me.id, rec = await env.LSH_KV.get(key, 'json');
        if (!rec || rec.name !== me.name || rec.batch !== me.batch) await env.LSH_KV.put(key, JSON.stringify({ ...EMPTY, ...rec, name: me.name, batch: me.batch }));
    }
    await env.LSH_KV.put(env.PREFIX + 'sess:' + await sha(id), JSON.stringify(me), { expirationTtl: HOURS * 3600 });
    // (lsh_edition: which edition this browser opened last, so a session that ends signs in to the same one again)
    const headers = new Headers({ ...HEAD, Location: '/?in=1', 'Set-Cookie': `${COOKIE}=${id}; Path=/; Max-Age=${HOURS * 3600}; HttpOnly; Secure; SameSite=Lax` });
    headers.append('Set-Cookie', `lsh_edition=${staff ? 'staff' : ''}; Path=/; Max-Age=${staff ? 180 * 86400 : 0}; HttpOnly; Secure; SameSite=Lax`);
    return new Response(null, { status: 302, headers });
}

/* ---------- the Scorecard ---------- */
const EMPTY = { step: '', ans: {}, best: {}, tries: {}, at: 0 };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...HEAD, 'Content-Type': 'application/json' } });
const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const only = (o, key, val, max) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => key.test(k) && val(v)).slice(0, max));
const ID = /^[\w-]{1,30}$/, DAY = /^\d$/;
async function body(request, max = 20000) { const t = await request.text(); if (t.length > max) return null; try { const o = JSON.parse(t); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } }
async function getAll(env, kind) {
    const P = env.PREFIX + kind, keys = [], out = {}; let cursor;
    do { const l = await env.LSH_KV.list({ prefix: P, cursor }); keys.push(...l.keys.map((k) => k.name)); cursor = l.list_complete ? null : l.cursor; } while (cursor);
    for (let i = 0; i < keys.length; i += 100) (await env.LSH_KV.get(keys.slice(i, i + 100), 'json')).forEach((v, k) => { if (v) out[k.slice(P.length)] = v; });
    return out;
}
// the staff edition: a day is done when its Knowledge Check is passed and every practice of the day is handed in
const PASS = 80;
export function staffDays(rec) {
    const out = {};
    for (const [n, of] of Object.entries(PRACTICES)) {
        const ids = Object.keys(of), score = rec.best[n], sent = ids.filter((id) => (rec.work[id] || {}).sent).length;
        if (score !== undefined || ids.some((id) => rec.work[id])) out[n] = { done: score >= PASS && sent === ids.length, ...(score !== undefined ? { score } : {}), practices: sent };
    }
    return out;
}
async function staffApi(request, env, me, path, write) {
    if (path !== '/api/record' || me.role !== 'trainee') return json({ error: 'not allowed' }, 403);
    const kv = env.LSH_KV, P = env.STAFF_PREFIX;
    if (await isBlocked(kv, P, me.id)) return json({ error: 'Your access to this course has been closed.', code: 'access-offboarded' }, 403);
    const old = { ...EMPTY, work: {}, ...await staffWork(kv, P, me.id) };
    if (!write) return json({ rec: old, marks: {} });
    const b = await body(request, 400000); if (!b) return json({ error: 'body' }, 400);
    const rec = merged(old, b), work = { ...old.work };
    for (const [id, steps] of Object.values(PRACTICES).flatMap(Object.entries)) { const w = newest(old.work[id], (b.work || {})[id], steps); if (w) work[id] = w; }
    Object.assign(rec, { work, at: Date.now() });
    await staffSave(kv, P, me, rec, staffDays(rec));
    return json({ at: rec.at });
}
// a best score never goes down, whichever computer it was made on
function merged(old, b) {
    const best = { ...old.best }; for (const [d, v] of Object.entries(only(b.best, DAY, (v) => whole(v, 0, 100), 9))) best[d] = Math.max(v, best[d] ?? 0);
    const tries = { ...old.tries }; for (const [d, v] of Object.entries(only(b.tries, DAY, (v) => whole(v, 0, 999), 9))) tries[d] = Math.max(v, tries[d] ?? 0);
    return { step: /^[a-z]{0,6}\d{1,3}$/.test(b.step) ? b.step : '', ans: only(b.ans, ID, (v) => /^[A-D]$/.test(v), 100), best, tries };
}
async function api(request, env, me, path) {
    const kv = env.LSH_KV, P = env.PREFIX, write = request.method === 'PUT';
    if (write && request.headers.get('Origin') !== new URL(request.url).origin) return json({ error: 'origin' }, 403);
    if (path === '/api/me' && !write) return json(me);
    if (me.staff) return staffApi(request, env, me, path, write);
    if (path === '/api/record' && me.role === 'trainee') {
        const old = { ...EMPTY, ...await kv.get(P + 'rec:' + me.id, 'json') };
        if (!write) return json({ rec: old, marks: await kv.get(P + 'mark:' + me.id, 'json') || {} });
        const b = await body(request); if (!b) return json({ error: 'body' }, 400);
        const rec = { name: me.name, batch: me.batch, ...merged(old, b), at: Date.now() };
        await kv.put(P + 'rec:' + me.id, JSON.stringify(rec));
        return json({ at: rec.at });
    }
    if (path === '/api/records' && !write && me.role === 'trainer') {
        const [recs, marks] = await Promise.all([getAll(env, 'rec:'), getAll(env, 'mark:')]);
        return json(Object.entries(recs).map(([id, rec]) => ({ id, rec: { ...EMPTY, ...rec }, marks: marks[id] || {} })));
    }
    if (path === '/api/marks' && write && me.role === 'trainer') {
        const b = await body(request); if (!b || !ID.test(b.id) || !await kv.get(P + 'rec:' + b.id)) return json({ error: 'trainee' }, 400);
        const marks = { scores: only(b.scores, ID, (v) => whole(v, 0, 100), 40), note: String(b.note || '').slice(0, 500), by: me.name, at: Date.now() };
        await kv.put(P + 'mark:' + b.id, JSON.stringify(marks));
        return json(marks);
    }
    return json({ error: 'not allowed' }, 403);
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        const isApi = url.pathname.startsWith('/api/');
        if (request.method !== 'GET' && request.method !== 'HEAD' && !(isApi && request.method === 'PUT')) return new Response('Not allowed', { status: 405, headers: HEAD });
        const ticket = url.searchParams.get('ticket');
        if (ticket) return signIn(env, ticket.slice(0, 4000));
        const id = ((request.headers.get('Cookie') || '').match(/(?:^|;\s*)lsh_track=([0-9a-f]{64})(?:;|$)/) || [])[1];
        let me = id ? await env.LSH_KV.get(env.PREFIX + 'sess:' + await sha(id), 'json') : null;
        if (me && me.role === 'trainee' && !me.id) me = null;   // a session from before the Scorecard: signed in again through the Portal
        if (!me) {
            if (url.pathname !== '/' && url.pathname !== '/index.html') return new Response('Please open this course from the LSH Training Portal.', { status: 401, headers: HEAD });
            // (?in=1: just signed in, but the browser kept no cookie: say so instead of going round in circles)
            if (url.searchParams.get('in')) return page(env, 'Please allow cookies', 'This course needs cookies to keep you signed in. Allow them for this site, then open the course from the Portal again.');
            return new Response(null, { status: 302, headers: { ...HEAD, Location: `${PORTAL}/api/launch?${env.STAFF_TOPIC && /(?:^|;\s*)lsh_edition=staff(?:;|$)/.test(request.headers.get('Cookie') || '') ? 'program=' + encodeURIComponent(env.STAFF_TOPIC) : 'tool=' + env.TOOL}` } });
        }
        if (isApi) return api(request, env, me, url.pathname);
        const res = await env.ASSETS.fetch(request), out = new Response(res.body, res);
        for (const k in HEAD) out.headers.set(k, HEAD[k]);
        out.headers.set('Cache-Control', 'private, no-cache');
        return out;
    }
};
