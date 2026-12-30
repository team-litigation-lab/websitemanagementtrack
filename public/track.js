/* The course page: the dashboard of day cards, and the lesson player (one slide at a time, sized to fill the window). The days and
   slides come from slides.js (window.LSH_TRACK). A slide sits in a shadow root with deck.css + slide.css, so the deck's styles and
   the page's never mix. A day runs as on the Closing Specialist track, in three pages linked in order: the Lesson
   (Objectives, Training Agenda, the slides), the Practice Lab (the day's activities), the Knowledge Check (its start page, the questions, Day Complete). A trainee
   picks an answer in a Knowledge Check and gets a score (pass mark 80); a trainer can also just show it. Their record (last step, answers,
   best scores) is saved to their account by worker.js, with a copy in this browser; a trainer's own clicks are not saved to anyone. #12 opens slide
   12, #day2 a day's Objectives, #lab the Practice Lab, #lab2 and #check2 a day's own, #scorecard the Scorecard; nothing is the dashboard.
   🧑‍💼 In the staff edition (/api/me says staff) nobody marks anything: a practice is a page to write on and hand in, and a day is complete when
   its Knowledge Check is passed and its practices are handed in. staff-edition.js has its words. */
(function () {
    const $ = (id) => document.getElementById(id), nav = $('tk-nav'), PORTAL = 'https://cm-training-activity.pages.dev';
    $('tk-year').textContent = new Date().getFullYear();
    let trainer = false, staff = false, cur = -1, marks = {};

    const { days, slides } = window.LSH_TRACK, N = slides.length, KEY = 'LSH_TRACK_' + document.body.dataset.track, PASS = 80;
    const KIND = { lesson: 'Lesson', practice: 'Practice Lab', mark: 'Practice Lab', quiz: 'Knowledge Check' };
    const ROUTE = [['📖', 'Lesson'], ['🧪', 'Practice Lab'], ['✍️', 'Knowledge Check']], PART = { lesson: 0, practice: 1, mark: 1, quiz: 2 };   // a day's three pages
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const valid = (v) => { const n = parseInt(v, 10); return n >= 1 && n <= N ? n : 0; };
    days.forEach((d, i) => { d.end = i + 1 < days.length ? days[i + 1].at - 1 : N; d.name = 'Day ' + d.n; });
    const dayOf = (n) => days.findIndex((d) => n >= d.at && n <= d.end);
    const inDay = (d, kind) => { const out = []; for (let n = d.at; n <= d.end; n++) if (!kind || slides[n - 1][0] === kind) out.push(n); return out; };
    const label = (n) => { const [k, topic, title] = slides[n - 1]; return k === 'quiz' ? topic : title; };
    let at = 0;   // the slide on screen (0: none)

    // the steps, in order. p: the page of the day a step is on (slides.js keeps a day's slides in the same order)
    const steps = days.flatMap((d, i) => { const s = [0, 1, 2].map((p) => inDay(d).filter((n) => PART[slides[n - 1][0]] === p).map((n) => ({ t: 'slide', i, n, p })));
        return [{ t: 'obj', i, p: 0 }, { t: 'agenda', i, p: 0 }, ...s[0], ...s[1], { t: 'check', i, p: 2 }, ...s[2], { t: 'done', i, p: 2 }]; });
    const partStep = (i, p) => steps.findIndex((s) => s.i === i && s.p === p);
    const stepOf = (t, i) => steps.findIndex((s) => s.t === t && s.i === i), slideStep = (n) => steps.findIndex((s) => s.n === n);
    const PAGE = { obj: 'Objectives', agenda: 'Training Agenda', check: 'Knowledge Check', done: 'Day Complete' };
    const name = (s) => s.t === 'slide' ? label(s.n) : PAGE[s.t];
    const modAt = (d, n) => d.modules.reduce((m, x, k) => x[1] <= n ? k : m, 0);
    const TAG = (m) => ['Lesson', /^Capstone/.test(m[0]) ? 'Capstone' : 'Practice Lab', 'Assessment'][PART[slides[m[1] - 1][0]]];

    /* ---------- the trainee's own record: on their account, with a copy in this browser ---------- */
    const NEW = () => ({ step: '', ans: {}, best: {}, tries: {}, at: 0, work: {} });
    let rec = NEW(), KEYR = '', timer = 0, dirty = false;
    const local = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
    const keep = () => { try { localStorage.setItem(KEYR, JSON.stringify({ ...rec, dirty })); } catch (e) { /* no copy here */ } };
    const say = (t) => { $('tk-saved').hidden = !t; $('tk-saved').textContent = t || ''; };
    // an answer is saved within seconds; only a change of page can wait (the storage is shared with the Portal's sign-in, so few writes)
    let due = Infinity, late = false; const wrote = new Set();
    function save(wait = 3000) { dirty = !trainer; keep(); if (trainer) return; due = Math.min(due, Date.now() + wait); clearTimeout(timer); timer = setTimeout(send, due - Date.now()); }
    async function send(last) {
        if (!dirty || trainer) return;
        clearTimeout(timer); due = Infinity; const ws = [...wrote], sent = JSON.stringify({ ...rec, work: Object.fromEntries(ws.map((id) => [id, rec.work[id]])) }); dirty = false; wrote.clear();   // (only the practices written in since the last save)
        try {
            const r = await fetch('/api/record', { method: 'PUT', body: sent, headers: { 'Content-Type': 'application/json' }, keepalive: last === true });
            if (r.status === 401) { dirty = true; ws.forEach((id) => wrote.add(id)); keep(); say('You’ve been signed out. Open the course from the Portal again and your answers will be saved.'); return; }
            if (!r.ok) throw 0;
            rec.at = (await r.json()).at; keep(); say(''); if (late) { late = false; workNote(); } return true;
        } catch (e) { dirty = true; ws.forEach((id) => wrote.add(id)); keep(); say('Your progress isn’t saved yet. Trying again…'); timer = setTimeout(send, 8000); }
    }
    addEventListener('pagehide', () => send(true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) send(true); });
    const hashOf = (s) => s.t === 'slide' ? String(s.n) : (s.t === 'obj' ? 'day' : s.t) + days[s.i].n;
    const fromHash = (h) => { const l = h.match(/^lab(\d)$/); return l ? partStep(days.findIndex((d) => d.n === +l[1]), 1) : steps.findIndex((s) => hashOf(s) === h); };
    const quizId = (n) => slides[n - 1][3].match(/id="([^"]+)"/)[1], right = (n) => slides[n - 1][3].match(/Answer: ([A-D])/)[1];
    function score(d) {
        const q = inDay(d, 'quiz'), a = q.filter((n) => rec.ans[quizId(n)]), ok = a.filter((n) => rec.ans[quizId(n)] === right(n));
        return { of: q.length, answered: a.length, ok: ok.length, all: a.length === q.length, pct: Math.round(ok.length / q.length * 100) };
    }
    const handed = (id) => (rec.work[id] || {}).sent, owed = (d) => staff ? practices(d).filter((p) => !handed(p.id)) : [];   // (a staff day's practices still to hand in)
    const checked = (d) => (rec.best[d.n] ?? -1) >= PASS, passed = (d) => checked(d) && !owed(d).length;

    /* ---------- the Scorecard's arithmetic: r is a trainee's record, m what the trainers gave them ---------- */
    const practices = (d) => inDay(d, 'practice').map((n) => ({ id: quizId(n), topic: slides[n - 1][1].split(' · ')[0], title: slides[n - 1][2] }));
    const avg = (a) => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null;
    function dayCard(d, r, m) {
        if (staff) return staffCard(d);
        const kc = r.best[d.n] ?? null, ps = practices(d).map((p) => ({ ...p, score: (m.scores || {})[p.id] ?? null })), begun = kc !== null || inDay(d, 'quiz').some((n) => r.ans[quizId(n)]) || ps.some((p) => p.score !== null);
        const total = avg([kc, ...ps.map((p) => p.score)].filter((x) => x !== null));   // (a piece not marked yet is left out, not counted as 0)
        const result = !begun ? 'Not Started' : kc === null ? 'In Progress' : kc >= PASS && ps.every((p) => p.score === null || p.score >= PASS) ? 'Passed' : 'Needs Work';
        const todo = []; if (kc === null) todo.push('Take the Knowledge Check.'); else if (kc < PASS) todo.push('Take the Knowledge Check again.');
        ps.forEach((p) => { if (p.score === null) todo.push(`${p.topic} is not marked yet.`); else if (p.score < PASS) todo.push(`Redo ${p.topic}.`); });
        return { d, kc, ps, total, result, todo };
    }
    function staffCard(d) {
        const kc = rec.best[d.n] ?? null, left = owed(d), ps = practices(d).map((p) => ({ ...p, score: null })), begun = kc !== null || inDay(d, 'quiz').some((n) => rec.ans[quizId(n)]) || ps.some((p) => rec.work[p.id]);
        return { d, kc, ps, total: kc, result: !begun ? 'Not Started' : passed(d) ? 'Passed' : kc !== null && kc < PASS ? 'Needs Work' : 'In Progress', todo: [kc === null ? 'Take the Knowledge Check.' : kc < PASS ? 'Take the Knowledge Check again.' : '', ...left.map((p) => `Hand in ${p.title}.`)].filter(Boolean) };
    }
    function card(r, m) {
        const ds = days.map((d) => dayCard(d, r, m)), left = staff ? 0 : ds.flatMap((x) => x.ps).filter((p) => p.score === null).length, all = ds.every((x) => x.result === 'Passed');
        return { ds, left, total: avg(ds.map((x) => x.total).filter((x) => x !== null)), result: all ? (staff ? 'Completed' : left ? 'Practices To Mark' : 'Ready For Certification') : ds.every((x) => x.result === 'Not Started') ? 'Not Started' : ds.some((x) => x.result === 'Needs Work') ? 'Needs Work' : 'In Progress' };
    }

    /* ---------- the dashboard ---------- */
    const count = (k) => slides.filter((s) => s[0] === k).length;
    $('tk-stats').innerHTML = [[days.length, 'Training days'], [days.reduce((t, d) => t + d.modules.length, 0), 'Modules'], [count('practice'), 'Practices'], [PASS + '%', 'Pass mark']].map(([n, t]) => `<div><b>${n}</b><span>${t}</span></div>`).join('');
    document.body.style.setProperty('--cols', days.length);
    function cards() {
        $('tk-days').innerHTML = days.map((d, i) => {
            const p = inDay(d, 'practice'), c = dayCard(d, rec, marks);
            const st = staff && c.kc >= PASS && !passed(d) ? `Check passed · ${c.kc}` : c.kc >= PASS ? `✓ Completed · ${c.kc}` : c.kc !== null ? `Score ${c.kc}` : '';
            // the day they are in: straight back to their place
            const k = fromHash(rec.step), on = k >= 0 && steps[k].i === i && k > stepOf('obj', i) && steps[k].t !== 'done';
            return `<article class="tk-day"><div class="hd"><small>${d.name}${st ? ` · <b>${st}</b>` : ''}</small><h2>${esc(d.title)}</h2></div><div class="bd"><i aria-hidden="true">${d.icon}</i><p>${esc(d.theme)}</p></div>
            <div class="ac"><button type="button" data-step="${on ? k : stepOf('obj', i)}" aria-label="${on ? `Continue ${esc(d.name)}: ${esc(name(steps[k]))}` : `${passed(d) ? 'Review' : 'Start'} ${esc(d.name)}`}">${on ? 'Continue' : passed(d) ? 'Review' : 'Start'}</button><button type="button" data-map="${i}">☰ Topics · ${d.modules.length}</button></div>
            <div class="ft"><button type="button" data-step="${partStep(i, 1)}">🧪 Practice Lab · ${p.length}</button><button type="button" data-step="${partStep(i, 2)}">✍️ Knowledge Check</button></div></article>`;
        }).join('');
    }
    const view = (id) => ['tk-home', 'tk-player', 'tk-lab', 'tk-score'].forEach((x) => { $(x).hidden = x !== id; });
    function home() {
        at = 0; cur = -1;
        if (document.fullscreenElement) document.exitFullscreen();
        view('tk-home'); cards();
        history.replaceState(null, '', location.pathname + location.search);
    }

    /* ---------- a day's own pages ---------- */
    const page = $('tk-page'), li = (a) => a.map((x) => `<li>${esc(x)}</li>`).join('');
    const draw = {
        obj: (d) => `<div class="pg-card pg-obj"><h2>🎯 By The End Of Today You’ll Be Able To</h2><ul>${li(d.objectives)}</ul></div>`,
        agenda: (d) => `<div class="pg-ag"><section class="pg-seq"><h3>Activity &amp; Task Sequence</h3>${d.modules.map((m, k) => `<button type="button" data-go="${m[1]}"><span>${String(k + 1).padStart(2, '0')}</span><b>${esc(m[0])}</b><small class="${TAG(m) === 'Assessment' ? 'a' : ''}">${TAG(m)}</small></button>`).join('')}</section>
            <section class="pg-card pg-focus"><h3>Today’s Focus</h3><p class="f">${esc(d.focus)}</p><h4>🎯 Objective</h4><p>${esc(d.objectives[0])}.</p><h4>Key Takeaways</h4><ul>${li(d.takeaways)}</ul></section></div>`,
        check(d, i) {
            const s = score(d), best = rec.best[d.n], q = inDay(d, 'quiz'), nx = q.find((n) => !rec.ans[quizId(n)]);
            return `<div class="pg-kc"><header><small>LSH ${esc(document.title)}</small><h2>✍️ ${d.name} · ${esc(d.title)}</h2><p>Pick an answer to every question. Each one is graded as you go. You need ${PASS} or more to complete the day.</p></header>
                <section><div class="st"><b>${s.answered} of ${s.of} answered</b><span class="sc-pill ${best >= PASS ? 'ok' : best !== undefined ? 'bad' : ''}">${best !== undefined ? `${best >= PASS ? 'Passed' : 'Best Score'} · ${best}` : s.answered ? 'In Progress' : 'Not Started'}</span></div>
                <p>${s.of} questions · graded automatically, out of 100</p>
                ${s.all ? `<button type="button" class="tk-gold" data-retake="${i}">Take It Again →</button>` : `<button type="button" class="tk-gold" data-go="${nx}">${s.answered ? 'Continue' : 'Start'} The Knowledge Check →</button>`}
                <p class="k">⌨️ Keys: press an answer’s number (1 to 4) to pick it, and the right arrow to go on.</p></section></div>`;
        },
        done(d, i) {
            if (checked(d) && owed(d).length) { const left = owed(d), at = inDay(d, 'practice').find((n) => quizId(n) === left[0].id);
                return `<div class="pg-card pg-done"><h4>🏁 ${d.name} · ${esc(d.title)}</h4><h2>Almost There</h2><p class="n"><b class="ok">${rec.best[d.n]}</b><span>Knowledge Check passed</span></p><p>To complete the day, hand in ${left.length > 1 ? 'these practices' : 'this practice'}: ${left.map((p) => esc(p.title)).join('; ')}.</p><button type="button" class="tk-gold" data-go="${at}">Go To The Practice →</button></div>`; }
            const s = score(d), ok = passed(d), left = s.of - s.answered, best = rec.best[d.n];
            return `<div class="pg-card pg-done"><h4>🏁 ${d.name} · ${esc(d.title)}</h4><h2>${ok ? `${d.name} Complete` : s.all || checked(d) ? 'Almost There' : 'Finish The Knowledge Check First'}</h2>
                <p class="n"><b class="${ok ? 'ok' : ''}">${ok ? best : s.all ? s.pct : `${s.answered}/${s.of}`}</b><span>${ok ? `Your best score · Pass mark ${PASS}` : s.all ? `${s.ok} of ${s.of} correct · Pass mark ${PASS}` : `${left} question${left > 1 ? 's' : ''} left to answer`}</span></p>
                <p>${ok ? (days[i + 1] ? `When it’s time for ${days[i + 1].name}, open its card on the Dashboard.` : 'That was the last day of the training. Well done.') : s.all ? 'Look again at the lessons you missed, then take the Knowledge Check again.' : staff ? 'A day is complete when its practices are handed in and its Knowledge Check is passed.' : 'A day is complete when its Knowledge Check is passed.'}</p>
                ${ok ? `<ul>${li(d.takeaways)}</ul>` : `<button type="button" class="tk-gold" data-${s.all ? 'retake' : 'go'}="${s.all ? i : inDay(d, 'quiz').find((n) => !rec.ans[quizId(n)])}">${s.all ? 'Take It Again' : 'Go To The Knowledge Check'} →</button>`}</div>`;
        }
    };
    /* 🧑‍💼 a staff practice: what you are given, a box for each step, then hand it in and check it yourself */
    const MOST = 6000;   // a box's room (staff.js keeps the same)
    function workHtml(n) {
        const id = quizId(n), w = rec.work[id] || { a: [] }, t = document.createElement('template'); t.innerHTML = slides[n - 1][3];
        const given = t.content.querySelector('.panel'), tag = given.querySelector('.tag'), steps = [...t.content.querySelectorAll('.step-body')]; if (tag) tag.remove();
        return `<div class="pg-work" data-work="${id}"><section class="w-given"><h3>📂 ${esc(tag ? tag.textContent : 'The Scenario')}</h3><small>${esc(slides[n - 1][1])}</small>${given.innerHTML}<p class="w-src">Fictional scenario. Never put client information here.</p></section>
            <section class="w-todo"><h3>✍️ Your Work</h3>${steps.map((s, i) => `<label><span><i>${i + 1}</i><b>${s.querySelector('h3').innerHTML}</b> ${s.querySelector('p').innerHTML}</span><textarea data-box="${i}" rows="3" maxlength="${MOST}" placeholder="Write your answer here">${esc(w.a[i] || '')}</textarea></label>`).join('')}
            <div class="w-end"><p id="w-note" role="status"></p><button type="button" class="tk-gold" id="w-hand">📤 Hand In</button></div>
            <div class="w-check" id="w-check" hidden><h3>🔎 Now Check It Yourself</h3><ul>${window.LSH_STAFF.check(id).map((c) => `<li>${c}</li>`).join('')}</ul><p>Found something? Change it above: it saves by itself.</p></div></section></div>`;
    }
    const boxes = () => [...page.querySelectorAll('[data-box]')], when0 = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    function workNote(t, bad) {
        const box = page.querySelector('[data-work]'); if (!box) return;
        const sent = handed(box.dataset.work), k = boxes().filter((b) => b.value.trim()).length, gone = sent && boxes().find((b) => !b.value.trim()), full = boxes().find((b) => b.value.length >= MOST);
        if (!t && !trainer && (gone || full)) { bad = true; t = gone ? `Step ${+gone.dataset.box + 1} is empty. Your last answer stays until you write a new one.` : `Step ${+full.dataset.box + 1} is full: a box holds ${MOST.toLocaleString('en-US')} characters. Check that the end of your answer is there.`; }
        $('w-note').className = bad ? 'bad' : sent ? 'ok' : ''; $('w-note').textContent = t || (trainer ? 'Staff write here and hand it in. Nothing you type is saved.' : sent ? `✓ Handed in ${when0(sent)}. Changes save by themselves.` : `${k} of ${boxes().length} steps written${k ? ' · saved as you write' : ''}`);
        $('w-hand').hidden = !!sent || trainer; $('w-check').hidden = !sent;
    }
    page.addEventListener('input', (ev) => {
        const b = ev.target.closest('[data-box]'); if (!b || trainer) return; const id = page.querySelector('[data-work]').dataset.work;
        rec.work[id] = { ...rec.work[id], a: boxes().map((x) => x.value), at: new Date().toISOString() }; wrote.add(id); save(); workNote();
    });
    page.addEventListener('click', async (ev) => {
        if (!ev.target.closest('#w-hand')) return;
        const empty = boxes().find((b) => !b.value.trim()); if (empty) { empty.focus(); return workNote(`Write an answer for step ${+empty.dataset.box + 1} first.`, true); }
        const id = page.querySelector('[data-work]').dataset.work, now = new Date().toISOString();
        rec.work[id] = { a: boxes().map((x) => x.value), at: now, sent: now }; wrote.add(id); dirty = true; workNote('Handing it in…');
        const ok = await send(); late = !ok; acts(days[steps[cur].i]); workNote(ok ? '' : 'Not saved yet. It will be handed in when your connection is back.', !ok); $('w-check').scrollIntoView({ block: 'nearest' });
    });
    // the page's words shrink until it fits the stage (on a phone the page scrolls instead)
    function fitPage() { const c = page.firstElementChild; if (page.hidden || !c || c.classList.contains('pg-work')) return; let z = 1; c.style.zoom = 1; if (innerWidth <= 1000) return; while (z > .5 && (page.scrollHeight > page.clientHeight + 1 || [...c.querySelectorAll('.pg-seq,.pg-card')].some((x) => x.scrollHeight > x.clientHeight + 1))) { z -= .03; c.style.zoom = z; } }
    new ResizeObserver(fitPage).observe(page);

    /* ---------- the player ---------- */
    const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const ICON = { lesson: svg('<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>'), practice: svg('<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M13 20h7"/>'),
        quiz: svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.7.3-.9.8-.9 1.7M12 17h.01"/>') };
    ICON.mark = ICON.practice;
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
        const part = inDay(day).filter((x) => PART[slides[x - 1][0]] === PART[kind]), near = [];
        for (const i of part.slice(Math.max(0, Math.min(part.indexOf(n) - 1, part.length - 4))).slice(0, 4)) near.push(`<p class="${i === n ? 'on' : ''}">${esc(label(i))}</p>`);
        sec.insertAdjacentHTML('beforeend', `<div class="side" aria-hidden="true"><div class="lg"><img src="/lsh-logo-dark.svg" alt=""></div><div class="paper"><span class="ic">${day.icon}</span><h4>${KIND[kind]}</h4>${near.join('')}</div><div class="cap"><p>${esc(day.title)}</p></div></div>${STRIPE}`);
    }
    // 1080 tall, as wide as the stage: the slide fills it edge to edge; then the words grow (or shrink) until they fill the slide
    function fit() {
        const w = box.clientWidth, h = box.clientHeight, sec = stage.firstElementChild; if (!w || !h || !sec) return;
        const W = Math.max(1920, Math.min(3700, 1080 * w / h)), k = Math.min(w / W, h / 1080), panel = W >= 2150 && PART[slides[at - 1][0]] !== 1 ? Math.min(560, W * .2) : 0;
        stage.style.width = W + 'px'; stage.style.setProperty('--w', W + 'px'); stage.style.setProperty('--p', panel + 'px'); stage.style.setProperty('--r', Math.min(200, W * .075) + 'px');
        sec.classList.toggle('nopanel', !panel);
        stage.style.transform = `translate(${(w - W * k) / 2}px, ${(h - 1080 * k) / 2}px) scale(${k})`;
        const main = sec.querySelector('.main'); if (!main) return;
        const f = main.firstChild, ok = () => f.getBoundingClientRect().height <= main.getBoundingClientRect().height + 1 && f.scrollWidth <= f.clientWidth + 1;
        let z = 1.45; f.style.zoom = z; while (z > .5 && !ok()) { z -= .03; f.style.zoom = z; }
    }
    new ResizeObserver(fit).observe(box);
    root.querySelectorAll('link').forEach((l) => l.addEventListener('load', fit));
    if (document.fonts) { const both = () => { fit(); fitPage(); }; document.fonts.ready.then(both); document.fonts.addEventListener('loadingdone', both); }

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
        rec.ans[quizId(at)] = l;
        const d = days[dayOf(at)], s = score(d); if (s.all) { rec.best[d.n] = Math.max(s.pct, rec.best[d.n] ?? 0); rec.tries[d.n] = (rec.tries[d.n] || 0) + 1; }
        save(); mark(); buttons();
        $('tk-live').textContent = l === right(at) ? 'Correct.' : `Not quite. The answer is ${right(at)}.`;
    }
    function buttons() {
        const end = cur === steps.length - 1, ask = !!hidden(), up = steps[cur + 1], s = steps[cur], turn = up && up.i === s.i && up.p !== s.p;   // (turn: the next page of the day)
        $('tk-next').disabled = ask && !trainer;
        $('tk-next').textContent = ask ? (trainer ? 'Show Answer' : 'Pick An Answer') : s.t === 'obj' ? `Start ${days[s.i].name} →` : s.t === 'done' ? (end ? '🏁 Finish' : '🏁 END Of Day') : s.t === 'check' ? (score(days[s.i]).all ? 'Review Answers →' : 'Start →') : turn ? `${ROUTE[up.p].join(' ')} →` : 'Next →';
        $('tk-up').hidden = s.t === 'done'; if (s.t !== 'done') $('tk-up-t').textContent = (turn && up.p === 1 ? 'Practice Lab: ' : '') + name(up);
    }
    function go(k) {
        cur = Math.min(steps.length - 1, Math.max(0, k));
        const s = steps[cur], i = s.i, d = days[i], first = partStep(i, s.p), len = steps.filter((x) => x.i === i && x.p === s.p).length, pos = cur - first + 1, m = s.t === 'slide' ? modAt(d, s.n) : -1;
        at = s.n || 0;
        const write = staff && !!at && slides[at - 1][0] === 'practice';
        view('tk-player'); box.hidden = !at || write; page.hidden = !!at && !write; acts(s.p === 1 ? d : null);
        $('tk-route').innerHTML = ROUTE.map(([ic, t], p) => `<button type="button" data-step="${partStep(i, p)}"${p === s.p ? ' aria-current="page"' : ''}><b>${p + 1}</b>${ic} ${t}${p === 2 && passed(d) ? ' ✓' : ''}</button>`).join('<i aria-hidden="true">→</i>');
        if (write) { stage.innerHTML = ''; page.innerHTML = workHtml(at); page.scrollTop = 0; workNote(); }
        else if (at) { dress(at); fit(); if (slides[at - 1][0] === 'quiz') mark(); }
        else { page.innerHTML = draw[s.t](d, i); page.scrollTop = 0; fitPage(); }
        $('tk-chip').textContent = `${d.name} · ${at ? KIND[slides[at - 1][0]] : PAGE[s.t]}`;
        $('tk-title').textContent = at && s.p === 0 ? d.modules[m][0] : d.title;
        const mEnd = at ? (d.modules[m + 1] ? d.modules[m + 1][1] : d.end + 1) - d.modules[m][1] : 0;
        const pr = inDay(d, 'practice'), nth = pr.filter((n) => n <= at).length;
        $('tk-badge').hidden = !at; if (at) $('tk-badge').textContent = s.p === 1 ? `Activity ${nth} of ${pr.length}` : s.p === 2 ? `Question ${at - d.modules[m][1] + 1} of ${mEnd}` : `${at - d.modules[m][1] + 1} of ${mEnd}`;
        $('tk-prog').style.width = (pos / len * 100) + '%';
        $('tk-step').textContent = `Step ${pos} of ${len}`;
        $('tk-live').textContent = at ? `Slide ${at}: ${slides[at - 1][2]}` : `${d.name}: ${PAGE[s.t]}`;
        // a dot per lesson module, activity or question: this page's only
        const dots = s.p === 2 ? inDay(d, 'quiz').map((n) => [label(n), n]) : d.modules.filter((x) => PART[slides[x[1] - 1][0]] === s.p), here = s.t === 'done' ? N + 1 : at, on = dots.filter((x) => x[1] <= here).length - 1;
        $('tk-dots').innerHTML = dots.map((x, j) => `<button type="button" data-go="${x[1]}" class="${j < on || s.t === 'done' ? 'past' : j === on ? 'on' : ''}" title="${esc(x[0])}" aria-label="${esc(x[0])}"></button>`).join('');
        rec.step = hashOf(s); save(120000); history.replaceState(null, '', '#' + rec.step);
        buttons();
    }
    const show = (n) => go(slideStep(n));

    /* ---------- 🧪 the Practice Lab: a day's activities beside the one open, and every day's on one page ---------- */
    const status = (p) => { if (staff && !trainer) return handed(p.id) ? ['ok', '✓ Handed in'] : ['', rec.work[p.id] ? 'Started' : 'Not started']; const v = (marks.scores || {})[p.id] ?? null; return trainer ? ['', staff ? 'Staff write this and hand it in' : 'Trainees work this at their desk'] : v === null ? ['', 'Not marked yet'] : v >= PASS ? ['ok', `✓ Passed · ${v}`] : ['bad', `Do it again · ${v}`]; };
    function acts(d) {
        $('tk-acts').hidden = !d; document.querySelector('.tk-stage').classList.toggle('lab', !!d); if (!d) return;
        const pr = inDay(d, 'practice'), here = pr.filter((n) => n <= at).pop();
        $('tk-acts').innerHTML = `<h2>${d.name}’s Activities</h2><ol>${practices(d).map((p, j) => { const [c, t] = status(p); return `<li><button type="button" data-go="${pr[j]}"${pr[j] === here ? ' aria-current="step"' : ''}><b>${j + 1}</b><span>${esc(p.title)}<small class="${c}">${t}</small></span></button></li>`; }).join('')}</ol><a class="tk-btn" href="#lab">🧪 Every Activity</a>`;
    }
    function lab() {
        at = 0; cur = -1; if (document.fullscreenElement) document.exitFullscreen();
        view('tk-lab'); history.replaceState(null, '', '#lab');
        $('tk-lab').innerHTML = `<div class="sc-head"><h1>🧪 Practice Lab</h1><button type="button" class="tk-btn" data-home>← Dashboard</button></div>` + days.map((d) => { const pr = inDay(d, 'practice'); return `<section class="lab-day"><h2>${d.icon} ${d.name} · ${esc(d.title)}</h2><div>${practices(d).map((p, j) => { const [c, t] = status(p); return `<article><small>${esc(slides[pr[j] - 1][1])}</small><h3>${esc(p.title)}</h3><div class="go">${trainer ? '' : `<span class="sc-pill ${c}">${t}</span>`}<button type="button" class="tk-gold" data-go="${pr[j]}" aria-label="Open ${esc(p.title)}">Open →</button></div></article>`; }).join('')}</div></section>`; }).join('');
        $('tk-lab').scrollTop = 0;
    }
    $('tk-lab').addEventListener('click', (ev) => { if (ev.target.closest('[data-home]')) home(); });
    function next() {
        const f = hidden();
        if (f) { if (trainer) { f.classList.add('shown'); buttons(); } return; }
        if (steps[cur].t !== 'done') go(cur + 1); else home();   // a day ends at the day cards: trainees open the next day from its card
    }
    const prev = () => steps[cur].t === 'obj' ? home() : go(cur - 1);

    /* ---------- 🏅 the Scorecard: a trainee's own, or everyone's for a trainer ---------- */
    const sc = $('tk-score'), CLS = { 'Passed': 'ok', 'Ready For Certification': 'ok', 'Completed': 'ok', 'Practices To Mark': 'mid', 'Needs Work': 'bad' };
    const pill = (t) => `<span class="sc-pill ${CLS[t] || ''}">${t}</span>`, num = (v) => v === null ? '–' : v;
    const bkey = (b) => String(b || '').trim(), when = (t) => t ? new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Not yet';
    let list = [], batch = '', who = '', open = '', poll = 0;
    // one trainee: every day, every graded piece and why. edit: the trainer's boxes
    function cardHtml(x, edit) {
        const c = card(x.rec, x.marks), miss = (d) => inDay(d, 'quiz').some((n) => !x.rec.ans[quizId(n)]) ? [] : inDay(d, 'quiz').filter((n) => x.rec.ans[quizId(n)] && x.rec.ans[quizId(n)] !== right(n));
        const opt = (n, l) => { const t = document.createElement('div'); t.innerHTML = slides[n - 1][3]; const o = [...t.querySelectorAll('.opt')].find((e) => e.querySelector('.ltr').textContent.trim() === l); return o ? o.lastElementChild.textContent : l; };
        const row = (name, kind, score, why) => `<tr><td>${name}<small>${kind}</small></td><td class="n">${score}</td><td>${why}</td></tr>`;
        return `<div class="sc-sum"><div><b>${num(c.total)}</b><span>Overall</span></div><div><b>${c.ds.filter((y) => y.result === 'Passed').length}/${days.length}</b><span>Days Passed</span></div><div><b>${PASS}</b><span>Pass Mark</span></div><div>${pill(c.result)}<span>Result</span></div></div>
            ${c.ds.map((y) => `<section class="sc-day"><header><h3>${y.d.name} · ${esc(y.d.title)}</h3><b>${num(y.total)}</b>${pill(y.result)}</header><table><thead><tr><th>Activity</th><th>Score</th><th>Why This Score</th></tr></thead><tbody>
            ${row('Knowledge Check', `${inDay(y.d, 'quiz').length} Questions`, num(y.kc), y.kc === null ? 'Not taken yet.' : `Best of ${x.rec.tries[y.d.n] || 1} ${x.rec.tries[y.d.n] > 1 ? 'tries' : 'try'}.` + (miss(y.d).length ? ` Missed on the last try:<ul>${miss(y.d).map((n) => `<li>${esc(slides[n - 1][2])}<br><i>Answered:</i> ${esc(opt(n, x.rec.ans[quizId(n)]))}<br><i>Correct:</i> ${esc(opt(n, right(n)))}</li>`).join('')}</ul>` : ''))}
            ${y.ps.map((p) => row(esc(p.title), esc(p.topic), edit ? `<input type="number" min="0" max="100" step="1" inputmode="numeric" data-p="${p.id}" value="${p.score ?? ''}" aria-label="Score for ${esc(p.topic)}, 0 to 100">` : staff ? (handed(p.id) ? '✓' : '–') : num(p.score), staff ? (handed(p.id) ? `Handed in ${when0(handed(p.id))}.` : 'Not handed in yet.') : p.score === null ? 'Not marked yet.' : p.score >= PASS ? 'Marked by your trainer. Passed.'.replace('your trainer', edit ? 'a trainer' : 'your trainer') : `Marked by ${edit ? 'a' : 'your'} trainer. Below ${PASS}: do it again.`)).join('')}
            </tbody></table>${y.todo.length ? `<p class="sc-todo"><b>Next:</b> ${esc(y.todo.join(' '))}</p>` : ''}</section>`).join('')}
            ${staff ? '' : `<section class="sc-day"><header><h3>Trainer’s Remark</h3></header>${edit ? `<textarea id="sc-note" maxlength="500" rows="3" aria-label="Trainer’s remark" placeholder="What went well, and what to work on. The trainee sees this.">${esc(x.marks.note || '')}</textarea>` : `<p class="sc-todo">${esc(x.marks.note || 'No remark yet.')}</p>`}</section>`}`;
    }
    function drawScore() {
        const keepTop = sc.scrollTop, one = trainer && open ? list.find((x) => x.id === open) : null;
        if (!trainer) sc.innerHTML = `<div class="sc-head"><h1>🏅 My Scorecard</h1><button type="button" class="tk-btn" data-home>← Dashboard</button></div>` + cardHtml({ rec, marks }, false);
        else if (one) sc.innerHTML = `<div class="sc-head"><h1>🏅 ${esc(one.rec.name)}</h1><span>${esc(bkey(one.rec.batch) || 'No batch')} · Last active ${when(one.rec.at)}</span><button type="button" class="tk-btn" data-all>← All Scorecards</button><button type="button" class="tk-gold" id="sc-save">Save Marks</button></div><p id="sc-msg" role="status"></p>` + cardHtml(one, true);
        else {
            const batches = [...new Set(list.map((x) => bkey(x.rec.batch)))].sort(), rows = shown();
            sc.innerHTML = `<div class="sc-head"><h1>🏅 Scorecards</h1><select id="sc-batch" aria-label="Batch"><option value="">All Batches</option>${batches.map((b) => `<option value="${esc(b)}"${b === batch ? ' selected' : ''}>${esc(b || 'No batch')}</option>`).join('')}</select><input id="sc-who" type="search" placeholder="Find a trainee" aria-label="Find a trainee" value="${esc(who)}"><button type="button" class="tk-btn" data-home>← Dashboard</button><button type="button" class="tk-btn" id="sc-re">↻ Refresh</button><button type="button" class="tk-gold" id="sc-csv"${rows.length ? '' : ' disabled'}>⬇ Download</button></div><p id="sc-msg" role="status"></p>
                <section class="sc-day sc-all"><table><thead><tr><th>Trainee</th><th>Batch</th>${days.map((d) => `<th>${d.name}</th>`).join('')}<th>Overall</th><th>Result</th><th>Last Active</th><th></th></tr></thead><tbody>${rows.map((x) => { const c = card(x.rec, x.marks); return `<tr><td>${esc(x.rec.name)}</td><td>${esc(bkey(x.rec.batch))}</td>${c.ds.map((y) => `<td class="n ${CLS[y.result] || ''}">${num(y.total)}</td>`).join('')}<td class="n"><b>${num(c.total)}</b></td><td>${pill(c.result)}</td><td>${when(x.rec.at)}</td><td><button type="button" class="tk-btn" data-open="${esc(x.id)}">Open</button></td></tr>`; }).join('') || `<tr><td colspan="${days.length + 6}">${list.length ? 'No trainee matches.' : 'No trainee has opened this course yet. They appear here the first time they do.'}</td></tr>`}</tbody></table></section>
                <p class="sc-key">A day’s score is the average of its Knowledge Check (best try) and the practices a trainer has marked. A day is passed when each of these is ${PASS} or more. New work can take a minute to appear.</p>`;
        }
        sc.scrollTop = keepTop;
    }
    const shown = () => list.filter((x) => (!batch || bkey(x.rec.batch) === batch) && String(x.rec.name).toLowerCase().includes(who.trim().toLowerCase())).sort((a, b) => bkey(a.rec.batch).localeCompare(bkey(b.rec.batch)) || String(a.rec.name).localeCompare(String(b.rec.name)));
    const msg = (t) => { if ($('sc-msg')) $('sc-msg').textContent = t; };
    async function loadScores(quiet) {
        try {
            const r = await fetch(trainer ? '/api/records' : '/api/record'); if (!r.ok) throw 0; const o = await r.json();
            // (the storage can show an old copy for a minute: marks just saved here stay)
            if (trainer) list = o.map((x) => { const b = list.find((y) => y.id === x.id); return b && (b.marks.at || 0) > (x.marks.at || 0) ? { ...x, marks: b.marks } : x; }); else if ((o.marks.at || 0) >= (marks.at || 0)) marks = o.marks;
            if (!sc.hidden && !(trainer && open && quiet) && document.activeElement !== $('sc-who')) drawScore();
        } catch (e) { if (!sc.hidden) msg('The scores couldn’t be loaded. Press Refresh to try again.'); }
    }
    function scorecard() {
        at = 0; cur = -1; open = '';
        if (document.fullscreenElement) document.exitFullscreen();
        view('tk-score'); sc.scrollTop = 0;
        history.replaceState(null, '', '#scorecard'); drawScore(); if (trainer && !list.length) msg('Loading…'); loadScores();
        clearInterval(poll); poll = setInterval(() => { if (sc.hidden) clearInterval(poll); else if (!document.hidden) loadScores(true); }, 300000);
    }
    async function saveMarks() {
        const x = list.find((y) => y.id === open), scores = {}; let bad = null;
        sc.querySelectorAll('[data-p]').forEach((i) => { const v = i.value.trim(); if (i.validity.badInput || (v && !(/^\d+$/.test(v) && +v <= 100))) bad = bad || i; else if (v) scores[i.dataset.p] = +v; });
        if (bad) { msg('Scores are whole numbers from 0 to 100.'); bad.focus(); return; }
        $('sc-save').disabled = true; msg('Saving…');
        try {
            const r = await fetch('/api/marks', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: x.id, scores, note: $('sc-note').value }) }); if (!r.ok) throw 0;
            x.marks = await r.json(); drawScore(); msg('Saved.');
        } catch (e) { $('sc-save').disabled = false; msg('Not saved. Check your connection and press Save Marks again.'); }
    }
    function download() {
        const q = (v) => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
        const rows = [['Trainee', 'Batch', ...days.map((d) => d.name), 'Overall', 'Result', 'Last Active']].concat(shown().map((x) => { const c = card(x.rec, x.marks); return [x.rec.name, x.rec.batch, ...c.ds.map((y) => y.total), c.total, c.result, x.rec.at ? new Date(x.rec.at).toISOString().slice(0, 10) : '']; }));
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = `${document.title} Scorecards${batch ? ' ' + batch : ''}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
    sc.addEventListener('click', (ev) => {
        const t = (s) => ev.target.closest(s), o = t('[data-open]');
        if (o) { open = o.dataset.open; sc.scrollTop = 0; drawScore(); } else if (t('[data-all]')) { open = ''; drawScore(); loadScores(); } else if (t('[data-home]')) home();
        else if (t('#sc-re')) { msg('Refreshing…'); loadScores(); } else if (t('#sc-csv')) download(); else if (t('#sc-save')) saveMarks();
    });
    sc.addEventListener('change', (ev) => { if (ev.target.id === 'sc-batch') { batch = ev.target.value; drawScore(); } });
    sc.addEventListener('input', (ev) => { if (ev.target.id === 'sc-who') { who = ev.target.value; const p = ev.target.selectionStart; drawScore(); $('sc-who').focus(); $('sc-who').setSelectionRange(p, p); } });

    /* ---------- ☰ Topics and the 🗺 Slide Map ---------- */
    const map = $('tk-map');
    function openMap(i) {
        $('tk-map-t').textContent = `🗺 ${days[i].name} · ${days[i].title}`;
        $('tk-map-d').innerHTML = days.map((d, j) => `<button type="button" data-map="${j}" aria-pressed="${j === i}">${d.name}</button>`).join('');
        const d = days[i], row = (k, s) => `<li><button type="button" data-step="${k}" class="${k === cur ? 'on' : ''}"><small>${s}</small><span>${esc(name(steps[k]))}</span></button></li>`;
        $('tk-map-l').innerHTML = row(stepOf('obj', i), '🎯') + row(stepOf('agenda', i), '📅') + d.modules.map((m, k) => `<li class="mod">${String(k + 1).padStart(2, '0')} · ${esc(m[0])}</li>` + inDay(d).filter((n) => modAt(d, n) === k).map((n) => row(slideStep(n), ({ practice: '🧪 ', mark: '🧪 ', quiz: '✍️ ' }[slides[n - 1][0]] || '') + n)).join('')).join('') + '<li class="mod">Day Complete</li>' + row(stepOf('done', i), '🏁');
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
    $('tk-prev').onclick = prev;
    $('tk-next').onclick = next;
    root.addEventListener('click', (ev) => { const o = ev.target.closest('.opt'); if (o && slides[at - 1][0] === 'quiz' && hidden()) pick(o); else if (!hidden() && steps[cur].p === 0) next(); });
    root.addEventListener('keydown', (ev) => { const o = ev.target.closest('.opt'); if (o && (ev.key === 'Enter' || ev.key === ' ') && slides[at - 1][0] === 'quiz') { ev.preventDefault(); pick(o); } });
    $('tk-map-b').onclick = () => openMap(steps[cur].i);
    $('tk-full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : $('tk-player').requestFullscreen();
    document.addEventListener('keydown', (ev) => {
        if (cur < 0 || map.open || /^(TEXTAREA|INPUT|SELECT)$/.test(ev.target.tagName) || ev.altKey || ev.ctrlKey || ev.metaKey) return;
        if (ev.key === 'ArrowRight' || ev.key === 'PageDown') { ev.preventDefault(); next(); }
        else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') { ev.preventDefault(); if (steps[cur].t !== 'obj') prev(); }
        else if (at && slides[at - 1][0] === 'quiz' && /^[a-d1-4]$/i.test(ev.key)) { const o = stage.querySelectorAll('.opt')['abcd1234'.indexOf(ev.key.toLowerCase()) % 4]; if (o) pick(o); }
    });
    window.addEventListener('hashchange', () => { const h = location.hash.slice(1), k = fromHash(h); if (h === 'scorecard' && !(staff && trainer)) { if (sc.hidden) scorecard(); return; } if (h === 'lab') { lab(); return; } if (k >= 0 && k !== cur) go(k); else if (!h && $('tk-home').hidden) home(); });
    function dressStaff() {
        window.LSH_STAFF.apply(); document.body.classList.add('staff');
        const t = document.querySelector('.sim-title'); t.textContent += ' · Staff CLE';
        document.querySelector('.tk-hero p').textContent = document.querySelector('.tk-hero p').textContent.replace('hands-on', 'at your own pace');
    }
    // who is signed in, and their record, then the page. A trainee gets the watermark and the copy and print guards, a trainer doesn't
    (async () => {
        let me = null;
        try { const r = await fetch('/api/me'); if (r.status === 401) { location.reload(); return; } me = await r.json(); } catch (e) { /* no connection: the lessons still open */ }
        trainer = !!me && me.role === 'trainer'; staff = !!me && !!me.staff; if (staff) dressStaff(); if (me && window.lshNoCopy) lshNoCopy.setUser(me);
        KEYR = `${KEY}_REC_${staff ? 'staff_' : ''}${me ? me.id || 'trainer' : 'offline'}`;
        try { localStorage.removeItem(KEY + '_REC'); } catch (e) { /* (the record from before it was kept by person) */ }
        const mine = local(KEYR); if (mine) { dirty = !!mine.dirty && !trainer; delete mine.dirty; rec = Object.assign(NEW(), mine); }
        if (me && !trainer) try {
            const got = await fetch('/api/record'); if (got.status === 403) { document.querySelector('main').innerHTML = '<h1 style="padding:60px;text-align:center">Your access to this course has been closed. Please ask your administrator if you believe this is a mistake.</h1>'; return; }
            const o = await got.json(); marks = o.marks;
            // the newer copy, and the best scores of both
            const top = (a, b) => { const r = { ...a }; for (const k in b) r[k] = Math.max(b[k], r[k] ?? 0); return r; };
            const best = top(o.rec.best, rec.best), tries = top(o.rec.tries, rec.tries), theirs = o.rec.at > rec.at;
            const work = { ...o.rec.work }; for (const id in rec.work) if (!work[id] || (work[id].at || '') < (rec.work[id].at || '')) { work[id] = rec.work[id]; wrote.add(id); dirty = true; }   // (each practice's newest writing)
            if (theirs) rec = { step: o.rec.step, ans: o.rec.ans, at: o.rec.at }; Object.assign(rec, { best, tries, work });
            if (dirty) save(); else keep();
        } catch (e) { say('Your saved progress couldn’t be loaded. Refresh the page to try again.'); }
        nav.innerHTML = `${me ? `<a class="tk-link" href="#lab">🧪 Practice Lab</a> ${staff && trainer ? '' : `<a class="tk-link" href="#scorecard">🏅 ${trainer ? 'Scorecards' : 'My Scorecard'}</a> `}` : ''}<a class="tk-link" href="${PORTAL}/programs.html${staff ? '?index=staff' : ''}">← ${staff ? 'Staff CLE' : 'LSH Academy'} Index</a>`;
        const h = location.hash.slice(1), k0 = fromHash(h); if (h === 'scorecard' && me && !(staff && trainer)) scorecard(); else if (h === 'lab') lab(); else if (k0 >= 0) go(k0); else home();
    })();
})();
