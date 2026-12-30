// 🧑‍💼 The staff edition: its sign-in, its own records, when a day is done, and no words that need a trainer. Run: node test/staff.test.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const root = new URL('..', import.meta.url), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'track-')); let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };
fs.writeFileSync(tmp + '/package.json', '{"type":"module"}'); for (const f of ['worker.js', 'staff.js', 'staff-days.js']) fs.copyFileSync(new URL(f, root), path.join(tmp, f));
const { default: worker } = await import(pathToFileURL(tmp + '/worker.js').href), { PRACTICES } = await import(pathToFileURL(tmp + '/staff-days.js').href), { staffId } = await import(pathToFileURL(tmp + '/staff.js').href);
const vars = JSON.parse(fs.readFileSync(new URL('wrangler.json', root))).vars, kv = new Map(), S = vars.STAFF_PREFIX; let says = {};
const env = { ...vars, ASSETS: { fetch: async () => new Response('page') }, LSH_KV: { get: async (k, t) => kv.has(k) ? (t === 'json' ? JSON.parse(kv.get(k)) : kv.get(k)) : null, put: async (k, v) => { kv.set(k, String(v)); }, delete: async (k) => { kv.delete(k); }, list: async ({ prefix }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }) } };
globalThis.fetch = async () => new Response(JSON.stringify(says));
const O = 'https://track.example', go = (p, o = {}) => worker.fetch(new Request(O + p, o), env); let n = 0;
const enter = async (who) => { says = { ok: true, first: 'Ana', last: 'Cruz', batch: 'B01012026', full: 'Ana M. Cruz', u: '7', ...who }; const r = await go('/?ticket=t' + ++n); return { r, cookie: r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') }; };
const put = async (cookie, b) => go('/api/record', { method: 'PUT', headers: { cookie, Origin: O }, body: JSON.stringify(b) }), rec = (id) => JSON.parse(kv.get(S + 'trainee:' + id) || 'null');

check(staffId('Ana Cruz', 'B01012026') === 'ana-cruz--b010126' && staffId('José  Ñuñez', '110126') === 'jose-nunez--b110126', 'an id is the name and batch, slugged as the Portal does');
const a = await enter({ p: vars.STAFF_TOPIC }), id = 'ana-cruz--b010126';
check(a.r.status === 302 && rec(id).name === 'Ana M. Cruz' && rec(id).portalUid === '7' && rec(id).approved, 'a staff ticket signs in, under the edition’s own prefix');
check(![...kv.keys()].some((k) => k.startsWith(vars.PREFIX + 'rec:')), 'nothing among the trainees’ records');
const me = await (await go('/api/me', { headers: { cookie: a.cookie } })).json(); check(me.staff === true && me.id === id, '/api/me says staff');
const at = (s) => `2026-12-30T10:00:0${s}.000Z`, first = Object.entries(PRACTICES[1]), full = (k) => Array(k).fill('x');
await put(a.cookie, { best: { 1: 100 } }); check(rec(id).dayProgress[1].done === false && rec(id).dayProgress[1].score === 100, 'a passed check alone doesn’t finish the day');
await put(a.cookie, { work: Object.fromEntries(first.map(([p, k]) => [p, { a: [...full(k - 1), ' '], at: at(1), sent: at(1) }])) }); check(!rec(id).dayProgress[1].done, 'a practice with an empty step isn’t handed in');
await put(a.cookie, { work: { ...Object.fromEntries(first.map(([p, k]) => [p, { a: full(k), at: at(2), sent: at(2) }])), other: { a: full(4), at: at(2) } } });
const d1 = rec(id).dayProgress[1]; check(d1.done && !!d1.doneAt, 'every practice handed in and the check passed: done');
await put(a.cookie, { best: { 1: 20 }, work: { [first[0][0]]: { a: ['old'], at: at(1) } } }); const got = (await (await go('/api/record', { headers: { cookie: a.cookie } })).json()).rec;
check(got.best[1] === 100 && got.work[first[0][0]].a[0] === 'x' && !got.work.other && rec(id).dayProgress[1].doneAt === d1.doneAt, 'an older window or a worse try takes nothing back; only this course’s practices are kept');
for (const s of [4, 5]) await put(a.cookie, { work: { [first[0][0]]: { a: [' ', ...full(first[0][1] - 1)], at: at(s) } } });
const kept = (await (await go('/api/record', { headers: { cookie: a.cookie } })).json()).rec.work[first[0][0]]; check(kept.sent === at(2) && kept.a[0] === 'x', 'a step emptied after it was handed in keeps its last answer');
for (const [d, ps] of Object.entries(PRACTICES)) await put(a.cookie, { best: { [d]: 80 }, work: Object.fromEntries(Object.entries(ps).map(([p, k]) => [p, { a: full(k), at: at(3), sent: at(3) }])) });
check(Object.keys(PRACTICES).every((d) => rec(id).dayProgress[d].done), 'every day can be finished');
const moved = await enter({ p: vars.STAFF_TOPIC, batch: 'B020226' }); check(rec('ana-cruz--b020226').dayProgress[1].done && !rec(id) && kv.has(S + 'progress:ana-cruz--b020226') && moved.r.status === 302, 'a corrected batch keeps their work');
await enter({ p: vars.STAFF_TOPIC, u: '8' }); check(!Object.keys(rec(id).dayProgress).length, 'someone else with the same name starts their own');
const t = await enter({ p: vars.TOOL }); check(kv.has(vars.PREFIX + 'rec:7') && !(await (await go('/api/me', { headers: { cookie: t.cookie } })).json()).staff, 'a trainee’s ticket opens the trainee course as before');
const boss = await enter({ p: vars.STAFF_TOPIC, admin: true, name: 'Coach' }); check((await go('/api/records', { headers: { cookie: boss.cookie } })).status === 403 && (await put(boss.cookie, { best: { 1: 100 } })).status === 403, 'an admin looks round; nothing is kept');
check((await enter({ p: 'STAFF SOMETHING ELSE' })).r.status === 401, 'another course’s ticket is refused');
check(/program=STAFF/.test((await go('/', { headers: { cookie: 'lsh_edition=staff' } })).headers.get('Location')) && /tool=/.test((await go('/')).headers.get('Location')), 'an ended session signs in to the same edition again');
kv.set(S + 'access:blocked', JSON.stringify({ ids: { 'ana-cruz--b020226': {} } })); check((await put(moved.cookie, { best: { 1: 100 } })).status === 403 && (await enter({ p: vars.STAFF_TOPIC, batch: 'B020226' })).r.status === 401, 'access closed on the Portal is refused');

// the slides: the practices are the ones staff-days.js names, and the staff words need nobody else
const w = {}, src = (f) => fs.readFileSync(new URL('public/' + f, root), 'utf8'); new Function('window', src('slides.js'))(w); const { days, slides } = w.LSH_TRACK, idOf = (s) => /id="([^"]+)"/.exec(s[3])[1], found = {};
slides.forEach((s, i) => { if (s[0] === 'practice') (found[days.filter((d) => d.at <= i + 1).pop().n] ??= {})[idOf(s)] = (s[3].match(/class="step-body"/g) || []).length; });
check(JSON.stringify(found) === JSON.stringify(PRACTICES), 'staff-days.js names every practice and its steps');
const words = src('staff-edition.js').replace(/^\/\*[\s\S]*?\*\//, ''), swaps = new Function(words.match(/const SWAP = .*;/)[0] + 'return SWAP;')(), own = [...words.matchAll(/^        '?([\w-]+)'?: \{$/gm)].map((m) => m[1]), NEEDS = /trainer|trainee|\bpairs?\b(?! reaches)|threes|out loud,|in order, out loud/i;
const left = slides.filter((s) => !own.includes(idOf(s)) && NEEDS.test(swaps.reduce((h, [x, y]) => h.split(x).join(y), s[3]).replace(/<[^>]+>/g, ' '))).map(idOf); check(!left.length, 'no slide the staff see needs a trainer or a partner' + (left.length ? ': ' + left : ''));
check(own.every((x) => slides.some((s) => idOf(s) === x)) && !NEEDS.test(words.slice(words.indexOf('const TEXT')).replace(/was: '[^']*'/g, '')), 'nor do the words written for them');
fs.rmSync(tmp, { recursive: true, force: true }); process.exit(failed ? 1 : 0);
