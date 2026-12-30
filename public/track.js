/* The course page: the dashboard of day cards, and the lesson player (one slide at a time, sized to fill the window). The days and
   slides come from slides.js (window.LSH_TRACK). A slide sits in a shadow root with deck.css + slide.css, so the deck's styles and
   the page's never mix. A day runs in the Closing Specialist format: Objectives, Training Agenda, the modules' slides, Day Complete. A trainee
   picks an answer in a Knowledge Check and gets a score (pass mark 80); a trainer can also just show it. Nothing is saved on the server: the last step,
   the answers and the days completed are kept in this browser. #12 opens slide 12, #day2 a day's Objectives; nothing is the dashboard. */
(function () {
    const $ = (id) => document.getElementById(id), nav = $('tk-nav'), PORTAL = 'https://cm-training-activity.pages.dev';
    nav.innerHTML = `<a class="tk-link" href="${PORTAL}/programs.html">← LSH Academy Index</a>`;
    // who is signed in (worker.js): a trainee gets the watermark and the copy and print guards, a trainer doesn't
    let trainer = false, cur = -1;
    fetch('/api/me').then((r) => r.ok ? r.json() : null).then((me) => { if (!me) location.reload(); else { trainer = me.role === 'trainer'; if (window.lshNoCopy) lshNoCopy.setUser(me); if (cur >= 0) buttons(); } }).catch(() => {});

    const { days, slides } = window.LSH_TRACK, N = slides.length, KEY = 'LSH_TRACK_' + document.body.dataset.track, PASS = 80;
    const KIND = { lesson: 'Lesson', practice: 'Practice', quiz: 'Knowledge Check' };
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const valid = (v) => { const n = parseInt(v, 10); return n >= 1 && n <= N ? n : 0; };
    days.forEach((d, i) => { d.end = i + 1 < days.length ? days[i + 1].at - 1 : N; d.name = 'Day ' + d.n; });
    const dayOf = (n) => days.findIndex((d) => n >= d.at && n <= d.end);
    const inDay = (d, kind) => { const out = []; for (let n = d.at; n <= d.end; n++) if (!kind || slides[n - 1][0] === kind) out.push(n); return out; };
    const label = (n) => { const [k, topic, title] = slides[n - 1]; return k === 'quiz' ? topic : title; };
    let at = 0;   // the slide on screen (0: none)

    // the steps, in order: each day's Objectives, its Training Agenda, its slides, then Day Complete
    const steps = days.flatMap((d, i) => [{ t: 'obj', i }, { t: 'agenda', i }, ...inDay(d).map((n) => ({ t: 'slide', i, n })), { t: 'done', i }]);
    const stepOf = (t, i) => steps.findIndex((s) => s.t === t && s.i === i), slideStep = (n) => steps.findIndex((s) => s.n === n);
    const PAGE = { obj: 'Objectives', agenda: 'Training Agenda', done: 'Day Complete' };
    const name = (s) => s.t === 'slide' ? label(s.n) : PAGE[s.t];
    const modAt = (d, n) => d.modules.reduce((m, x, k) => x[1] <= n ? k : m, 0);
    const TAG = (m) => m[0] === 'Knowledge Check' ? 'Assessment' : /^Capstone/.test(m[0]) ? 'Capstone' : /^Practice/.test(m[0]) ? 'Practice' : 'Lesson';

    /* ---------- the trainee's own record, in this browser ---------- */
    let rec = { step: '', ans: {}, done: {} };
    try { rec = Object.assign(rec, JSON.parse(localStorage.getItem(KEY + '_REC') || '{}')); } catch (e) { /* a new record */ }
    const save = () => { try { localStorage.setItem(KEY + '_REC', JSON.stringify(rec)); } catch (e) { /* not saved */ } };
    const hashOf = (s) => s.t === 'slide' ? String(s.n) : (s.t === 'obj' ? 'day' : s.t) + days[s.i].n;
    const fromHash = (h) => steps.findIndex((s) => hashOf(s) === h);
    const quizId = (n) => slides[n - 1][3].match(/id="([^"]+)"/)[1], right = (n) => slides[n - 1][3].match(/Answer: ([A-D])/)[1];
    function score(d) {
        const q = inDay(d, 'quiz'), a = q.filter((n) => rec.ans[quizId(n)]), ok = a.filter((n) => rec.ans[quizId(n)] === right(n));
        return { of: q.length, answered: a.length, ok: ok.length, all: a.length === q.length, pct: Math.round(ok.length / q.length * 100) };
    }
    const passed = (d) => { const s = score(d); return s.all && s.pct >= PASS; };
    const isDone = (d) => !!rec.done[d.n] && passed(d);

    /* ---------- the dashboard ---------- */
    const count = (k) => slides.filter((s) => s[0] === k).length;
    $('tk-stats').innerHTML = [[days.length, 'Training days'], [days.reduce((t, d) => t + d.modules.length, 0), 'Modules'], [count('practice'), 'Practices'], [PASS + '%', 'Pass mark']].map(([n, t]) => `<div><b>${n}</b><span>${t}</span></div>`).join('');
    $('tk-days').style.setProperty('--cols', days.length);
    function cards() {
        $('tk-days').innerHTML = days.map((d, i) => {
            const p = inDay(d, 'practice'), q = inDay(d, 'quiz'), s = score(d);
            const st = isDone(d) ? `✓ Completed · ${s.pct}` : s.all ? `Score ${s.pct}` : '';
            return `<article class="tk-day"><div class="hd"><small>${d.name}${st ? ` · <b>${st}</b>` : ''}</small><h2>${esc(d.title)}</h2></div><div class="bd"><i aria-hidden="true">${d.icon}</i><p>${esc(d.theme)}</p></div>
            <div class="ac"><button type="button" data-step="${stepOf('obj', i)}" aria-label="Start ${esc(d.name)}">Start</button><button type="button" data-map="${i}">☰ Topics · ${d.modules.length}</button></div>
            <div class="ft"><button type="button" data-go="${p[0]}">✍️ Practice · ${p.length}</button><button type="button" data-go="${q[0]}">✅ Checks · ${q.length}</button></div></article>`;
        }).join('');
    }
    function home() {
        at = 0; cur = -1;
        if (document.fullscreenElement) document.exitFullscreen();
        $('tk-home').hidden = false; $('tk-player').hidden = true;
        cards();
        const k = fromHash(rec.step), s = steps[k];
        $('tk-next-t').textContent = k > 0 ? 'Pick Up Where You Left Off' : 'New Here?';
        $('tk-next-s').textContent = k > 0 ? `${days[s.i].name} · ${name(s)}` : 'Day 1 begins with what this training covers.';
        $('tk-resume').textContent = k > 0 ? 'Continue →' : 'Start →'; $('tk-resume').dataset.step = Math.max(0, k);
        history.replaceState(null, '', location.pathname + location.search);
    }

    /* ---------- a day's own pages ---------- */
    const page = $('tk-page'), li = (a) => a.map((x) => `<li>${esc(x)}</li>`).join('');
    const draw = {
        obj: (d) => `<div class="pg-card pg-obj"><h2>🎯 By The End Of Today You’ll Be Able To</h2><ul>${li(d.objectives)}</ul></div>`,
        agenda: (d) => `<div class="pg-ag"><section class="pg-seq"><h3>Activity &amp; Task Sequence</h3>${d.modules.map((m, k) => `<button type="button" data-go="${m[1]}"><span>${String(k + 1).padStart(2, '0')}</span><b>${esc(m[0])}</b><small class="${TAG(m) === 'Assessment' ? 'a' : ''}">${TAG(m)}</small></button>`).join('')}</section>
            <section class="pg-card pg-focus"><h3>Today’s Focus</h3><p class="f">${esc(d.focus)}</p><h4>🎯 Objective</h4><p>${esc(d.objectives[0])}.</p><h4>Key Takeaways</h4><ul>${li(d.takeaways)}</ul></section></div>`,
        done(d, i) {
            const s = score(d), ok = passed(d), left = s.of - s.answered;
            return `<div class="pg-card pg-done"><h4>🏁 ${d.name} · ${esc(d.title)}</h4><h2>${ok ? `${d.name} Complete` : s.all ? 'Almost There' : 'Finish The Knowledge Check First'}</h2>
                <p class="n"><b class="${ok ? 'ok' : ''}">${s.all ? s.pct : `${s.answered}/${s.of}`}</b><span>${s.all ? `${s.ok} of ${s.of} correct · Pass mark ${PASS}` : `${left} question${left > 1 ? 's' : ''} left to answer`}</span></p>
                <p>${ok ? (days[i + 1] ? `Next: ${days[i + 1].name}, ${esc(days[i + 1].title)}.` : 'That was the last day of the training. Well done.') : s.all ? 'Look again at the lessons you missed, then take the Knowledge Check again.' : 'A day is complete when its Knowledge Check is passed.'}</p>
                ${ok ? `<ul>${li(d.takeaways)}</ul>` : `<button type="button" class="tk-gold" data-${s.all ? 'retake' : 'go'}="${s.all ? i : inDay(d, 'quiz').find((n) => !rec.ans[quizId(n)])}">${s.all ? 'Take It Again' : 'Go To The Knowledge Check'} →</button>`}</div>`;
        }
    };
    // the page's words shrink until it fits the stage (on a phone the page scrolls instead)
    function fitPage() { const c = page.firstElementChild; if (page.hidden || !c) return; let z = 1; c.style.zoom = 1; if (innerWidth <= 1000) return; while (z > .5 && (page.scrollHeight > page.clientHeight + 1 || [...c.querySelectorAll('.pg-seq,.pg-card')].some((x) => x.scrollHeight > x.clientHeight + 1))) { z -= .03; c.style.zoom = z; } }
    new ResizeObserver(fitPage).observe(page);

    /* ---------- the player ---------- */
    const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const ICON = { lesson: svg('<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>'), practice: svg('<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M13 20h7"/>'),
        quiz: svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.7.3-.9.8-.9 1.7M12 17h.01"/>') };
    const STRIPE = '<div class="stripe" aria-hidden="true"><svg viewBox="0 0 200 1080" preserveAspectRatio="none"><path d="M60 0H200V1080H180z" fill="#1a2238"/><path d="M46 0H60L180 1080H166z" fill="#d4772a"/></svg></div>';
    const box = $('tk-slide'), root = box.attachShadow({ mode: 'open' });
    root.innerHTML = '<link rel="stylesheet" href="/deck.css"><link rel="stylesheet" href="/slide.css"><div id="s"></div>';
    const stage = root.getElementById('s');

    // a deck slide, dressed in the standard look: the left panel, the title with its icon and gold rule, the stripe
    function dress(n) {
        const [kind, , , html] = slides[n - 1], day = days[dayOf(n)];
        stage.innerHTML = html;
        const sec = stage.firstElementChild;
        if (sec.id === 'cover') { sec.classList.add('cover'); sec.removeAttribute('style'); sec.firstElementChild.remove(); sec.firstElementChild.style.width = 'auto'; sec.querySelector('img').src = '/lsh-logo-dark.svg'; sec.querySelector('.lead').style.maxWidth = 'none'; return; }
        if (sec.classList.contains('accent') || sec.classList.contains('dark')) return;
        const eyebrow = sec.querySelector(':scope > .eyebrow'), h = sec.querySelector(':scope > h2'), foot = sec.querySelector(':scope > .foot');
        const note = foot ? foot.querySelector('.brand p').textContent : ''; if (foot) foot.remove();
        const top = document.createElement('div'); top.className = 'top'; top.innerHTML = `<div class="ic">${ICON[kind]}</div><div></div>`;
        if (eyebrow) top.lastChild.append(eyebrow);
        if (h) top.lastChild.append(h); else { const t = document.createElement('h2'); t.textContent = 'Knowledge Check'; top.lastChild.append(t); }
        const main = document.createElement('div'); main.className = 'main'; main.innerHTML = '<div class="fit"></div>'; main.firstChild.append(...sec.children);
        const rule = document.createElement('div'); rule.className = 'rule';
        sec.classList.add('std'); sec.append(top, rule, main);
        if (/fictional/i.test(note)) { const p = document.createElement('p'); p.className = 'src'; p.textContent = note; sec.append(p); }
        // the panel's page: this slide among the day's, so a trainee sees where they are
        const from = Math.max(day.at, Math.min(n - 1, day.end - 3)), near = [];
        for (let i = from; i <= day.end && near.length < 4; i++) near.push(`<p class="${i === n ? 'on' : ''}">${esc(label(i))}</p>`);
        sec.insertAdjacentHTML('beforeend', `<div class="side" aria-hidden="true"><div class="lg"><img src="/lsh-logo-dark.svg" alt=""></div><div class="paper"><span class="ic">${day.icon}</span><h4>${KIND[kind]}</h4>${near.join('')}</div><div class="cap"><p>${esc(day.title)}</p></div></div>${STRIPE}`);
    }
    // 1080 tall, as wide as the stage: the slide fills it edge to edge; then the words grow (or shrink) until they fill the slide
    function fit() {
        const w = box.clientWidth, h = box.clientHeight, sec = stage.firstElementChild; if (!w || !h || !sec) return;
        const W = Math.max(1920, Math.min(3200, 1080 * w / h)), k = Math.min(w / W, h / 1080), panel = W >= 2150 ? Math.min(560, W * .2) : 0;
        stage.style.width = W + 'px'; stage.style.setProperty('--w', W + 'px'); stage.style.setProperty('--p', panel + 'px'); stage.style.setProperty('--r', Math.min(200, W * .075) + 'px');
        sec.classList.toggle('nopanel', !panel);
        stage.style.transform = `translate(${(w - W * k) / 2}px, ${(h - 1080 * k) / 2}px) scale(${k})`;
        const main = sec.querySelector('.main'); if (!main) return;
        const f = main.firstChild, ok = () => f.getBoundingClientRect().height <= main.getBoundingClientRect().height + 1 && f.scrollWidth <= f.clientWidth + 1;
        let z = 1.45; f.style.zoom = z; while (z > .5 && !ok()) { z -= .03; f.style.zoom = z; }
    }
    new ResizeObserver(fit).observe(box);
    root.querySelectorAll('link').forEach((l) => l.addEventListener('load', fit));
    if (document.fonts) { document.fonts.ready.then(fit); document.fonts.addEventListener('loadingdone', fit); }

    const hidden = () => at ? stage.querySelector('.fragment:not(.shown)') : null;
    // a Knowledge Check: the trainee's pick, right or wrong, with the answer under it
    function mark() {
        const mine = rec.ans[quizId(at)], good = right(at);
        stage.querySelectorAll('.opt').forEach((o) => { const l = o.querySelector('.ltr').textContent.trim(); o.classList.toggle('good', !!mine && l === good); o.classList.toggle('bad', l === mine && l !== good); o.disabled = !!mine; o.setAttribute('role', 'button'); o.tabIndex = mine ? -1 : 0; });
        if (mine) { const f = hidden(); if (f) f.classList.add('shown'); }
    }
    function pick(o) {
        if (rec.ans[quizId(at)] || !hidden()) return;
        const l = o.querySelector('.ltr').textContent.trim();
        rec.ans[quizId(at)] = l; save(); mark(); buttons();
        $('tk-live').textContent = l === right(at) ? 'Correct.' : `Not quite. The answer is ${right(at)}.`;
    }
    function buttons() {
        const end = cur === steps.length - 1, ask = !!hidden(), up = steps[cur + 1], s = steps[cur];
        $('tk-next').disabled = ask && !trainer;
        $('tk-next').textContent = ask ? (trainer ? 'Show Answer' : 'Pick An Answer') : s.t === 'obj' ? `Start ${days[s.i].name} →` : s.t === 'done' ? (end ? '🏁 Finish' : '🏁 END Of Day') : 'Next →';
        $('tk-up').hidden = end; if (!end) $('tk-up-t').textContent = up.t === 'obj' ? days[up.i].name + ' Objectives' : name(up);
    }
    function go(k) {
        cur = Math.min(steps.length - 1, Math.max(0, k));
        const s = steps[cur], i = s.i, d = days[i], first = stepOf('obj', i), len = stepOf('done', i) - first + 1, pos = cur - first + 1, m = s.t === 'slide' ? modAt(d, s.n) : s.t === 'done' ? d.modules.length : -1;
        at = s.n || 0;
        $('tk-home').hidden = true; $('tk-player').hidden = false; box.hidden = !at; page.hidden = !!at;
        if (at) { dress(at); fit(); if (slides[at - 1][0] === 'quiz') mark(); }
        else { if (s.t === 'done' && passed(d)) rec.done[d.n] = true; page.innerHTML = draw[s.t](d, i); page.scrollTop = 0; fitPage(); }
        $('tk-chip').textContent = `${d.name} · ${at ? KIND[slides[at - 1][0]] : PAGE[s.t]}`;
        $('tk-title').textContent = at ? d.modules[m][0] : d.title;
        const mEnd = at ? (d.modules[m + 1] ? d.modules[m + 1][1] : d.end + 1) - d.modules[m][1] : 0;
        $('tk-badge').hidden = !at; if (at) $('tk-badge').textContent = `${at - d.modules[m][1] + 1} of ${mEnd}`;
        $('tk-prog').style.width = (pos / len * 100) + '%';
        $('tk-step').textContent = `Step ${pos} of ${len}`;
        $('tk-live').textContent = at ? `Slide ${at}: ${slides[at - 1][2]}` : `${d.name}: ${PAGE[s.t]}`;
        $('tk-dots').innerHTML = d.modules.map((x, j) => `<button type="button" data-go="${x[1]}" class="${j < m ? 'past' : j === m ? 'on' : ''}" title="${esc(x[0])}" aria-label="${esc(x[0])}"></button>`).join('');
        rec.step = hashOf(s); save(); history.replaceState(null, '', '#' + rec.step);
        buttons();
    }
    const show = (n) => go(slideStep(n));
    function next() {
        const f = hidden();
        if (f) { if (trainer) { f.classList.add('shown'); buttons(); } return; }
        if (cur < steps.length - 1) go(cur + 1); else home();
    }

    /* ---------- ☰ Topics and the 🗺 Slide Map ---------- */
    const map = $('tk-map');
    function openMap(i) {
        $('tk-map-t').textContent = `🗺 ${days[i].name} · ${days[i].title}`;
        $('tk-map-d').innerHTML = days.map((d, j) => `<button type="button" data-map="${j}" aria-pressed="${j === i}">${d.name}</button>`).join('');
        const d = days[i], row = (k, s) => `<li><button type="button" data-step="${k}" class="${k === cur ? 'on' : ''}"><small>${s}</small><span>${esc(name(steps[k]))}</span></button></li>`;
        $('tk-map-l').innerHTML = row(stepOf('obj', i), '🎯') + row(stepOf('agenda', i), '📅') + d.modules.map((m, k) => `<li class="mod">${String(k + 1).padStart(2, '0')} · ${esc(m[0])}</li>` + inDay(d).filter((n) => modAt(d, n) === k).map((n) => row(slideStep(n), ({ practice: '✍️ ', quiz: '✅ ' }[slides[n - 1][0]] || '') + n)).join('')).join('') + '<li class="mod">Wrap-Up</li>' + row(stepOf('done', i), '🏁');
        if (!map.open) map.showModal();
    }
    document.addEventListener('click', (ev) => {
        const t = (s) => ev.target.closest(s), g = t('[data-go]'), k = t('[data-step]'), m = t('[data-map]'), r = t('[data-retake]');
        if (g || k) { if (map.open) map.close(); if (g) show(+g.dataset.go); else go(+k.dataset.step); }
        else if (r) { const q = inDay(days[+r.dataset.retake], 'quiz'); q.forEach((n) => { delete rec.ans[quizId(n)]; }); save(); show(q[0]); }
        else if (m) openMap(+m.dataset.map);
        else if (ev.target === map || t('#tk-map-x')) map.close();
    });
    $('tk-dash').onclick = home;
    $('tk-prev').onclick = () => cur > 0 ? go(cur - 1) : home();
    $('tk-next').onclick = next;
    root.addEventListener('click', (ev) => { const o = ev.target.closest('.opt'); if (o && slides[at - 1][0] === 'quiz' && hidden()) pick(o); else if (!hidden()) next(); });
    root.addEventListener('keydown', (ev) => { const o = ev.target.closest('.opt'); if (o && (ev.key === 'Enter' || ev.key === ' ') && slides[at - 1][0] === 'quiz') { ev.preventDefault(); pick(o); } });
    $('tk-map-b').onclick = () => openMap(steps[cur].i);
    $('tk-full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : $('tk-player').requestFullscreen();
    document.addEventListener('keydown', (ev) => {
        if (cur < 0 || map.open || ev.altKey || ev.ctrlKey || ev.metaKey) return;
        if (ev.key === 'ArrowRight' || ev.key === 'PageDown') { ev.preventDefault(); next(); }
        else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') { ev.preventDefault(); if (cur > 0) go(cur - 1); }
        else if (at && slides[at - 1][0] === 'quiz' && /^[a-d1-4]$/i.test(ev.key)) { const o = stage.querySelectorAll('.opt')['abcd1234'.indexOf(ev.key.toLowerCase()) % 4]; if (o) pick(o); }
    });
    window.addEventListener('hashchange', () => { const h = location.hash.slice(1), k = fromHash(h); if (k >= 0 && k !== cur) go(k); else if (!h && cur >= 0) home(); });
    const k0 = fromHash(location.hash.slice(1)); if (k0 >= 0) go(k0); else home();
})();
