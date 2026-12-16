/** Train: program choice, re-entry phase, every session of the program, history. */
import { fill } from '../lib/dom.js';
import { badge, card, chip, empty, h, icon, seg, toggle } from '../ui.js';
import { PROGRAMS } from '../data/program.js';
import { programTemplates } from '../data/ref.js';
import * as W from '../domain/workout.js';
import { mutate } from '../store.js';
import { today } from '../lib/time.js';
import { toast } from '../lib/ui.js';
import { illustrate } from '../illustrations/render.js';
import { refresh } from '../app.js';
import { openSession, startSession } from './today.js';

export function render(main) {
    const prog = W.program();
    const next = W.next(prog);
    const re = W.reentryStatus();
    const stage = re && !re.done ? re.stage : null;
    const running = W.inProgress();

    const programSeg = seg('program', Object.entries(PROGRAMS).map(([k, v]) => [k, `${v.letter} · ${v.label}`]), prog, 'Program');
    programSeg.addEventListener('change', () => {
        const value = programSeg.querySelector('input:checked').value;
        mutate((d) => { d.profile.program = value; });
        toast(`Switched to ${PROGRAMS[value].long}. You keep your place in the cycle.`);
        refresh();
    });
    const reentry = toggle('reentry', Boolean(re), 'Re-entry phase ', h('span', { class: 'muted small' }, '(after a break: 4 weeks of fewer sets and easier effort)'));
    reentry.querySelector('input').addEventListener('change', (e) => {
        mutate((d) => { d.profile.reentry_from = e.target.checked ? today() : null; });
        refresh();
    });

    fill(main,
        h('header', { class: 'page-head' }, h('div', {}, h('span', { class: 'eyebrow' }, PROGRAMS[prog].long), h('h1', {}, 'Train'))),
        running ? h('a', { class: 'banner banner--accent', href: `#/${running.items.length ? 'workout' : 'recovery'}/${running.id}` }, icon('play'),
            h('span', { class: 'banner__body' }, h('span', { class: 'banner__title' }, 'A session is in progress'), h('span', { class: 'small muted' }, 'Tap to resume')), icon('chevron-right')) : null,
        card({ title: 'Program', cls: 'mt', head: re && !re.done ? badge('info', `Re-entry week ${re.week}`) : null },
            h('p', { class: 'small muted' }, 'Follow the five sessions in order — 1 → 5, then back to 1. It isn’t tied to weekdays: a missed day just resumes with the next session. Aim for 3–5 sessions a week; back-to-back days are fine because the cycle alternates lower body, upper body and an easy walking day.'),
            h('div', { class: 'stack mt' },
                programSeg,
                h('p', { class: 'tiny faint' }, 'A · Full: ≈45-minute sessions, the most volume. B · Express: ≈25–30 minutes, same structure with fewer sets — perfect for busy days. Switching keeps your place in the cycle.'),
                reentry,
                re ? h('p', { class: 'tiny muted' }, re.label, re.started_on ? '' : ' Week 1 starts with your next finished session.') : null,
                h('p', { class: 'tiny faint' }, 'Weeks 1–2: about half the sets at 3–4 reps in reserve. Weeks 3–4: about three quarters at 2–3 RIR. Week 5 on: the full program.'),
            ),
        ),
        h('div', { class: 'stack mt' }, ...programTemplates(prog).map((t) => templateCard(t, stage, next.template.code === t.code))),
        h('h2', { class: 'section-title' }, 'History'),
        historyList(),
    );
}

function templateCard(t, stage, suggested) {
    const p = W.preview(t, false, stage);
    const details = h('details', { class: 'disclosure mt' },
        h('summary', {}, h('span', {}, p.is_recovery ? 'Activities' : 'Exercises'), icon('chevron-down')),
        t.setup ? h('ul', { class: 'tpl-setup tiny muted' }, ...t.setup.split('\n').map((l) => h('li', {}, l))) : null,
        p.is_recovery
            ? h('ol', { class: 'stack-sm' }, ...t.activities.map((a) => h('li', { class: 'row small tpl-item' },
                thumb(a.illustration, 'abs'), h('span', { class: 'grow' }, a.name),
                h('span', { class: 'num muted tpl-sets' }, a.dose, a.rest_sec ? ` · rest ${a.rest_sec} s` : ''))))
            : h('ol', { class: 'stack-sm' }, ...p.blocks.map((b) => h('li', { class: 'tpl-block' },
                h('div', { class: 'tiny faint' }, `${b.label} · ${b.is_superset ? 'X1 → X2, then rest' : 'Straight sets'}`),
                ...b.items.map((i) => h('div', { class: 'row small tpl-item' },
                    thumb(i.slug, i.muscle),
                    b.is_superset ? badge('neutral', i.position) : null,
                    h('span', { class: 'grow' }, i.name),
                    h('span', { class: 'num muted tpl-sets' },
                        `${i.sets} × ${i.reps}${i.per_side ? ' /side' : ''}`,
                        i.sets !== i.listed_sets ? h('span', { class: 'faint' }, ` (of ${i.listed_sets})`) : null,
                        h('span', { class: 'tpl-meta' }, `${i.rir ? `${i.rir.replace('-', '–')} RIR` : ''}${i.rest_sec ? ` · ${i.rest_sec} s` : ''}`))))))),
    );
    // Thumbnails are drawn when the list is opened (keeps the page light).
    details.addEventListener('toggle', () => {
        if (!details.open) return;
        details.querySelectorAll('[data-illo]:not([data-ready])').forEach((n, i) => {
            n.dataset.ready = '1';
            illustrate(n, n.dataset.illo, { muscle: n.dataset.muscle, offset: i * 600 });
        });
    }, { once: false });

    const deload = p.is_recovery ? null : toggle('deload', false, 'Deload ', h('span', { class: 'muted small' }, '(about half the sets at 4–5 RIR)'));
    return h('section', { class: 'card tpl' },
        h('div', { class: 'card__head' },
            h('div', {}, h('h2', { class: 'card__title' }, W.sessionTitle(t), ' ', badge('neutral', t.code)), h('p', { class: 'small muted' }, t.focus)),
            suggested ? badge('accent', icon('bolt'), 'Next') : null),
        h('div', { class: 'row row--wrap' },
            chip('timer', '≈', h('span', { class: 'num' }, String(p.minutes)), ' min'),
            p.is_recovery ? chip('walk', 'Easy · ', h('span', { class: 'num' }, String(p.activities.length)), ' activities') : chip('dumbbell', h('span', { class: 'num' }, String(p.sets)), ' sets')),
        details,
        h('div', { class: 'stack mt' },
            deload,
            h('button', { type: 'button', class: 'btn btn--primary btn--block', onClick: () => startSession(t.code, deload?.querySelector('input').checked ?? false) }, icon('play'), `Start Session ${t.session_no}`)),
    );
}

const thumb = (slug, muscle) => h('span', { class: 'illo-thumb', 'data-illo': slug, 'data-muscle': muscle, 'aria-hidden': 'true' });

function historyList() {
    const rows = W.history(30);
    if (!rows.length) return h('section', { class: 'card card--flush' }, empty('calendar', 'No sessions yet', 'Start any session above — it will show up here.'));
    return h('section', { class: 'card card--flush' }, ...rows.map((r) => {
        const s = r.session;
        const tone = s.status === 'completed' ? 'ok' : s.status === 'abandoned' ? 'warn' : 'info';
        const label = s.status === 'completed' ? 'Completed' : s.status === 'abandoned' ? 'Abandoned' : 'In progress';
        return h('a', { class: 'list-row', href: s.status === 'in_progress' ? `#/${s.items.length ? 'workout' : 'recovery'}/${s.id}` : `#/summary/${s.id}`, onClick: s.status === 'in_progress' ? (e) => { e.preventDefault(); openSession(s); } : null },
            h('div', { class: 'list-row__main' },
                h('div', { class: 'list-row__title' }, `${W.sessionTitle(r.template)} · ${PROGRAMS[s.program].letter}${s.is_deload ? ' · Deload' : ''}`),
                h('div', { class: 'list-row__meta' }, `${r.date} · ${s.items.length ? `${r.working_sets} sets` : `${s.activities_done ?? 0} activities`}${r.duration ? ` · ${r.duration}` : ''}`)),
            badge(tone, label));
    }));
}
