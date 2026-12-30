/* Serves this course to people signed in on the LSH Training Portal, and to nobody else.
   The Portal's card opens /api/launch?tool=<TOOL>, which sends the person here with a ticket good for 5 minutes. The Portal checks the
   ticket (/api/verify-ticket), so no secret is kept here. Each ticket works once; the session it starts lasts 8 hours (LSH_KV, under PREFIX). */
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
    if (!who || who.ok !== true || who.p !== env.TOOL || who.system) return page(env, 'This link has expired', 'Please open the course from the Portal again.');
    const used = env.PREFIX + 'used:' + await sha(ticket);
    if (await env.LSH_KV.get(used)) return page(env, 'This link was already used', 'Please open the course from the Portal again.');
    await env.LSH_KV.put(used, '1', { expirationTtl: 900 });
    const id = hex(crypto.getRandomValues(new Uint8Array(32)));
    const me = { role: who.admin ? 'trainer' : 'trainee', name: who.admin ? who.name || '' : who.full || `${who.first} ${who.last}` };
    await env.LSH_KV.put(env.PREFIX + 'sess:' + await sha(id), JSON.stringify(me), { expirationTtl: HOURS * 3600 });
    return new Response(null, { status: 302, headers: { ...HEAD, Location: '/?in=1', 'Set-Cookie': `${COOKIE}=${id}; Path=/; Max-Age=${HOURS * 3600}; HttpOnly; Secure; SameSite=Lax` } });
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Not allowed', { status: 405, headers: HEAD });
        const ticket = url.searchParams.get('ticket');
        if (ticket) return signIn(env, ticket.slice(0, 4000));
        const id = ((request.headers.get('Cookie') || '').match(/(?:^|;\s*)lsh_track=([0-9a-f]{64})(?:;|$)/) || [])[1];
        const me = id ? await env.LSH_KV.get(env.PREFIX + 'sess:' + await sha(id), 'json') : null;
        if (!me) {
            if (url.pathname !== '/' && url.pathname !== '/index.html') return new Response('Please open this course from the LSH Training Portal.', { status: 401, headers: HEAD });
            // (?in=1: just signed in, but the browser kept no cookie: say so instead of going round in circles)
            if (url.searchParams.get('in')) return page(env, 'Please allow cookies', 'This course needs cookies to keep you signed in. Allow them for this site, then open the course from the Portal again.');
            return new Response(null, { status: 302, headers: { ...HEAD, Location: `${PORTAL}/api/launch?tool=${env.TOOL}` } });
        }
        if (url.pathname === '/api/me') return new Response(JSON.stringify(me), { headers: { ...HEAD, 'Content-Type': 'application/json' } });
        const res = await env.ASSETS.fetch(request), out = new Response(res.body, res);
        for (const k in HEAD) out.headers.set(k, HEAD[k]);
        out.headers.set('Cache-Control', 'private, no-cache');
        return out;
    }
};
