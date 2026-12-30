# Website Management for Law Firms

A 3-day training deck (108 slides) by Legal Support Help for staff who support US law firms.

## Open the course

Sign in to the LSH Training Portal and open **Website Management Track** from LSH Academy Index. The course opens at https://websitemanagementtrack.legalsupporthelp.workers.dev/ and only for people signed in on the Portal. `worker.js` checks this.

- Next slide or show a knowledge check answer: right arrow, Page Down or click
- Back: left arrow or Page Up

## How a day runs

As on the Closing Specialist track, a day is three separate pages, linked in order: **📖 Lesson** (Objectives, Training Agenda, the slides) → **🧪 Practice Lab** (the day's activities; `#lab` shows every day's) → **✍️ Knowledge Check** (pass mark 80), which ends in Day Complete. Answers and best scores are saved to the trainee's account (`LSH_KV`, by Portal account id).

**🏅 Scorecard:** a trainee sees their own; a trainer sees everyone who has opened the course, by batch, marks the practices and the capstone (0 to 100), leaves a remark and downloads a CSV. A day's score is the average of its Knowledge Check (best try) and the practices marked so far; it is passed when each of them is 80 or more. Ready For Certification needs every day passed and every practice marked.

## Contents

| Day | Topic |
| --- | --- |
| 1 | Design it, edit it safely (includes website design basics and creative graphic design) |
| 2 | Keep it healthy: access, hosting, backups, updates, speed, forms and outages |
| 3 | Get it found, prove it works: search, local listings, analytics and capstone |

- `public/slides.js`: every slide and the list of days. Edit the lessons here.
- `public/track.js`, `track.css`, `slide.css`, `deck.css`: how the page and the slides look
- `public/styles.css`, `sim.css`, `theme.css`, `lsh-no-copy.js`: copies of the Portal's shared files
- `worker.js`, `wrangler.json`: the Portal sign-in and the Cloudflare settings

A change on `main` goes live by itself (Cloudflare). This repository is public: don't add trainer notes or practice answer keys.

## Before teaching

Practice firms, people and figures are fictional. The last slides list sources and mark facts not confirmed at the original source. State rules vary, and the supervising attorney decides. This is training, not legal advice.
