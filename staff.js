/* 🧑‍💼 The staff edition's records. It is this same site, opened from the Portal's Staff CLE Index with a ticket made for STAFF <topic>:
   self-paced, with nothing a trainer runs or marks, and nothing of it in the trainees' records. Kept as every LSH program keeps them, so
   the Portal's Staff CLE completion report, Program Progress and Revoke all read them (COURSE-PROGRAMS.md in the Training-Portal repo):
     <p>trainee:<id>      { id, name, batch, portalUid, approved, lastActive, dayProgress: { n: { done, doneAt, score } } }
     <p>progress:<id>     the work itself, whatever this course keeps
     <p>uid:<account>     the id a Portal account's records are under, so a corrected name or batch moves them instead of starting again
     <p>access:blocked    { ids }: whose access the Portal closed
   <p> is the edition's own prefix ("webstaff:"), <id> the name and batch, slugged. The same file is in the four Beyond-Legal tracks. */
const slug = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// a batch in the Portal's one form: B11012026, 110126 and "b 11-01-26" are all B110126 (canonicalBatch there)
const batchForm = (raw) => { const m = /^B?(\d{2})(\d{2})(\d{4}|\d{2})(?:LSH[A-Z]*\d+)?$/.exec(String(raw || '').toUpperCase().replace(/[\s-]/g, '')); return m ? `B${m[1]}${m[2]}${m[3].slice(-2)}` : String(raw || '').trim(); };
export function staffId(name, batch) {
    const n = String(name || '').replace(/\s+/g, ' ').trim(); let s = slug(n).slice(0, 40);
    if (!s) { let h = 0; for (const c of n) h = (h * 31 + c.codePointAt(0)) >>> 0; s = 'trainee-' + h.toString(36); }
    const b = slug(batchForm(batch)).slice(0, 20);
    return b ? `${s}--${b}` : s;
}
const read = async (kv, k) => { try { return JSON.parse(await kv.get(k) || 'null'); } catch (e) { return null; } };
const write = (kv, k, v) => kv.put(k, JSON.stringify(v));
export const isBlocked = async (kv, p, id) => { const b = await read(kv, p + 'access:blocked'); return !!(b && b.ids && b.ids[id]); };

// who: the Portal's answer about a ticket. → { id, name, batch }, or null when the Portal closed their access
export async function staffSignIn(kv, p, who) {
    const batch = String(who.batch || ''), plain = `${who.first} ${who.last}`, name = String(who.full || plain), id = staffId(plain, batch), uid = String(who.u);
    if (await isBlocked(kv, p, id)) return null;
    let rec = await read(kv, p + 'trainee:' + id);
    const was = rec ? null : await kv.get(p + 'uid:' + uid);
    if (was && was !== id) {
        const old = await read(kv, p + 'trainee:' + was);
        if (old && String(old.portalUid) === uid) {   // (the new copy is written before the old one goes)
            const work = await read(kv, p + 'progress:' + was); if (work) await write(kv, p + 'progress:' + id, work);
            rec = old; await write(kv, p + 'trainee:' + id, { ...old, id, name, batch }); await kv.delete(p + 'trainee:' + was); await kv.delete(p + 'progress:' + was);
        }
    }
    await write(kv, p + 'trainee:' + id, { dayProgress: {}, ...rec, id, name, batch, firstName: String(who.first || ''), lastName: String(who.last || ''), portalUid: uid, approved: true, staff: true, lastActive: new Date().toISOString() });
    if (was !== id) await kv.put(p + 'uid:' + uid, id);
    return { id, name, batch };
}
export const staffWork = (kv, p, id) => read(kv, p + 'progress:' + id);
// work: what the course keeps; days: { n: { done, score } } as it stands now. A finished day stays finished, with the date it was.
export async function staffSave(kv, p, me, work, days) {
    const rec = await read(kv, p + 'trainee:' + me.id) || { id: me.id, name: me.name, batch: me.batch, approved: true, staff: true }, now = new Date().toISOString(), dayProgress = { ...rec.dayProgress };
    for (const [n, d] of Object.entries(days)) { const old = dayProgress[n] || {}, done = !!(d.done || old.done); dayProgress[n] = { ...d, done, ...(done ? { doneAt: old.doneAt || now } : {}) }; }
    await write(kv, p + 'progress:' + me.id, work);
    await write(kv, p + 'trainee:' + me.id, { ...rec, dayProgress, lastActive: now });
    return dayProgress;
}
// 🧪 a practice: an answer to each step ({ a, at, sent }). The newest writing stays, and once handed in it stays handed in: an empty step
// can't be, and one emptied later keeps its last answer.
const STAMP = /^\d{4}-\d\d-\d\dT[\d:.]{8,12}Z$/;
export function practice(v, steps = 4) {
    if (!v || typeof v !== 'object' || !Array.isArray(v.a) || !STAMP.test(v.at || '')) return null;
    const a = Array.from({ length: steps }, (x, i) => String(v.a[i] == null ? '' : v.a[i]).slice(0, 6000));
    return { a, at: v.at, ...(STAMP.test(v.sent || '') && a.every((t) => t.trim()) ? { sent: v.sent } : {}) };
}
export function newest(old, inc, steps) {
    const w = [practice(old, steps), practice(inc, steps)].filter(Boolean).sort((x, y) => (x.at < y.at ? 1 : -1)); if (!w.length) return null;
    const sent = w.map((x) => x.sent).filter(Boolean).sort()[0];
    return { a: sent && w[1] ? w[0].a.map((t, i) => (t.trim() ? t : w[1].a[i])) : w[0].a, at: w[0].at, ...(sent ? { sent } : {}) };
}
