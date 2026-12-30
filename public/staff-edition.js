/* 🧑‍💼 The staff edition's words. Staff take this course on their own, so a practice that needs a trainer, a partner or a practice site is
   written here so one person can do it. track.js puts these in place of the trainee wording when /api/me says staff; everything else is the
   same slides (slides.js). This repository is public: no answers here. */
(function () {
    const SWAP = [['Fictional scenario. Your trainer has the answer key.', 'Fictional scenario.'], ['How The Capstone Is Marked', 'Check Your Capstone Against This'], ['>Presentation<', '>Clarity<'], ['<b>Pass:</b> 80 of 100', '<b>Aim for</b> 80 of 100'], ['Pass: 80 of 100', 'Aim for 80 of 100'], ['writing the ticket', 'writing the incident note'], ['3 points for each of the 12, with the page and evidence', '3 points for each, up to 12, with the page and evidence']];
    const TEXT = {
        p1: { steps: { 1: ['Find The Problems', 'Take 10 minutes. There are at least eight.'], 4: ['Offer A Version You Could Publish', 'Use only facts about the firm from the lesson.'] } },
        'p-host': { check: { 0: 'Every step has an answer, and each fact about a host comes from that host’s own page, with the date you read it.' } },
        p5: {
            brief: '<p><b>Redfern &amp; Okafor, October to November.</b> Search impressions 18,000 to 21,600. Search clicks 540 to 432. Sessions 1,250 to 1,200. Engaged sessions 750 to 660. Forms sent 25 to 12. Phone taps 40 to 42.</p><p>You also learn:</p><p>· The page “Work injuries” got 6,200 impressions and 31 clicks. Its title is “Services 2”.</p><p>· The old address /our-team.html still gets 40 visits a month and shows “not found”.</p><p>· The Business Profile lists hours of “Open 24 hours”. The office closes at 5 p.m.</p>'
        },
        pdesign: {
            brief: '<p>Dana wants a new practice page. Her notes:</p><p><b>“Say we help injured workers in Fairmont. Mention warehouse and construction jobs. Put my name on it. People should call or use the form. They always ask what to do first, and whether they can be fired. Add something about us being here for them.”</b></p><p>Sketch on paper, then describe each sketch in words. Boxes and real headings only: no colors, no code.</p>',
            steps: { 2: ['Sketch The Phone Version First', 'List the boxes from top to bottom, in the order a worried person needs them.'], 3: ['Sketch The Desktop Version', 'Same content, rearranged. Say what moves, and where.'], 4: ['Run The Five-Second Test', 'Look at your phone sketch for five seconds, then look away. What do you remember? What would you change?'] }
        },
        'p-direction': { steps: { 1: ['Two Questions For Dana', 'What is behind “make it pop”? Write the two questions, and the answers you will plan for.'], 3: ['Describe Two Boards', 'For each: the palette in 60-30-10, two type styles, three image notes.'], 4: ['Sketch The Top Of The Page', 'One phone and one desktop sketch for each, on paper. Then list what is in each, from top to bottom.'], 5: ['Write The Pitch', 'What you would say to Dana in three minutes. Link each choice to the visitor. Explain the gavel kindly.'] } },
        p2: {
            brief: '<p>The paralegal messages you at 4:40 p.m.: <b>“Luis is off the site from Friday. Also the office is moving that day, to 410 Mill Street, Suite 4. Can you sort it?”</b></p><p>You ask, and the paralegal answers: <b>“He has left the firm. Dana has his cases. The phone number stays the same.”</b> Dana is in court until noon tomorrow.</p><p><b>A search of the site finds:</b> Luis’s bio page; his photo on the homepage; “Our attorneys” in the menu; two articles he wrote; the contact form, which emails him; and the old address in the footer, on the contact page, on the map and in one image.</p>',
            steps: { 1: ['Clarify', 'List what you still need to know before touching the site, and who you would ask.'], 2: ['Find Every Place Affected', 'Go through the search results. For each: change, redirect, or ask.'], 3: ['Draft And Get Approval', 'Write the message to Dana that goes with the preview link.'], 4: ['Publish, Verify And Log', 'List your checks on phone and desktop, then write the change-log row.'] }
        },
        p4: {
            title: 'The Site Is Down', was: 'The Site Is Down: Live Simulation',
            brief: '<p>Read one update at a time. Decide what you would do before you read the next.</p><p><b>8:05</b> A client calls: “Your website shows a warning.”</p><p><b>8:10</b> You see “Your connection is not private”.</p><p><b>8:15</b> The host’s status page is all green.</p><p><b>8:20</b> Dana: “Did we get hacked? Should I tell clients?”</p><p><b>8:25</b> Host: “The certificate expired at midnight. Auto-renew failed.”</p>',
            steps: { 2: ['Work The Chain', 'Write what you rule out at each step, and how.'] }
        },
        capstone: {
            title: 'Audit A Site And Brief The Attorney',
            brief: '<p>You are auditing the practice site below. You may look and draft; you may not change it. Allow <b>90 minutes</b>.</p><p><b>Homepage.</b> Headline: “Fairmont’s best injury lawyers. We win.” The “Free case review” button opens a page that is not found. The top photo is 4.8 MB. A quote reads: “They got me $310,000 for my back. Tom R.”</p><p><b>Other pages.</b> Luis Redfern’s bio is still up; he left in October. The footer has the address and phone, and nothing else. The contact form’s last test email came back undelivered.</p><p><b>Dashboard.</b> Three administrators, one named “olddesigner”. A security release for the form plugin has waited three weeks. The certificate ends in nine days, with auto-renew off.</p><p><b>Search.</b> The work injuries page is titled “Services 2”. The Business Profile says “Open 24 hours”; the office closes at 5 p.m.</p>',
            steps: { 1: ['Content And Compliance', 'Every fault in claims, names, disclaimers and people, with the page and what you saw.'], 2: ['Health', 'Every fault in the certificate, updates, users and forms.'], 3: ['Experience And Search', 'Every fault in speed, links, titles and the Business Profile.'], 4: ['Brief Dana', 'What to fix first and why, who does it, by when, and the one decision you need. Then answer her question: “Are we in trouble with the state bar?”'] }
        }
    };
    const { slides, days } = window.LSH_TRACK, set = (t, sel, html) => { const e = t.querySelector(sel); if (e) e.innerHTML = html; };
    window.LSH_STAFF = {
        CHECK: ['Every step has an answer, and each fact in it comes from the scenario or the lesson.', 'Nothing in it promises a result, gives legal advice or shows who a client is.', 'The attorney could act on it without asking you what you meant.', 'Whatever is the attorney’s decision is asked, not decided.'],
        check: (id) => window.LSH_STAFF.CHECK.map((c, i) => ((TEXT[id] || {}).check || {})[i] || c),
        apply() {
            slides.forEach((s) => {
                const t = document.createElement('template'); t.innerHTML = s[3];
                const sec = t.content.firstElementChild, w = TEXT[sec.id];
                if (w) {
                    if (w.title) { set(sec, 'h2', w.title); s[2] = w.title; }
                    if (w.brief) sec.querySelector('.panel').innerHTML = `<p class="tag">${sec.querySelector('.panel .tag').textContent}</p>${w.brief}`;
                    Object.entries(w.steps || {}).forEach(([i, [h, p]]) => { const b = sec.querySelectorAll('.step-body')[i - 1]; set(b, 'h3', h); set(b, 'p', p); });
                }
                s[3] = SWAP.reduce((h, [a, b]) => h.split(a).join(b), sec.outerHTML);
                s[2] = SWAP.reduce((h, [a, b]) => h.split(a).join(b), s[2]);
            });
            days.forEach((d) => ['theme', 'focus', 'objectives', 'takeaways'].forEach((k) => { d[k] = JSON.parse(SWAP.reduce((h, [a, b]) => h.split(a).join(b), JSON.stringify(d[k]))); }));
            days.forEach((d) => d.modules.forEach((m) => { const s = slides[m[1] - 1], id = (/id="([^"]+)"/.exec(s[3]) || [])[1]; if (TEXT[id] && TEXT[id].title) m[0] = m[0].replace(TEXT[id].was, TEXT[id].title); }));
        }
    };
})();
