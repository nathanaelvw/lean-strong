/** Today: next session in the cycle, daily movement, food so far, weekly training volume. */
import { fill } from '../lib/dom.js';
import { badge, banner, card, chip, empty, h, icon, int, meter, muscleBars, progressBar, stat, trimNum } from '../ui.js';
import { CONFIG, PROGRAMS } from '../data/program.js';
import { template } from '../data/ref.js';
import * as W from '../domain/workout.js';
import * as B from '../domain/body.js';
import * as F from '../domain/nutrition.js';
import { data } from '../store.js';
import { longDayLabel, today } from '../lib/time.js';
import { initCountUp, toast } from '../lib/ui.js';
import { go, refresh } from '../app.js';
import { walkSheet } from './walk-sheet.js';

export function startSession(code, deload = false) {
    const { session, resumed } = W.start(code, deload);
    if (resumed) toast('Finish or abandon the session in progress first — reopening it.', { type: 'warn' });
    go(`${session.items.length ? 'workout' : 'recovery'}/${session.id}`);
}

export const openSession = (s) => go(`${s.items.length ? 'workout' : 'recovery'}/${s.id}`);

export function render(main) {
    const p = data().profile;
    const resume = W.inProgress();
    const next = W.next();
    const t = next.template;
    const re = W.reentryStatus();
    const plan = W.preview(t, false, re && !re.done ? re.stage : null);
    const deload = W.deloadCheck();
    const recapSession = W.ended().find((s) => s.status === 'completed');
    const hello = p.name ? `Hi ${p.name}` : 'Today';

    fill(main,
        h('header', { class: 'page-head' }, h('div', {}, h('span', { class: 'eyebrow' }, longDayLabel(today())), h('h1', {}, hello))),
        h('div', { class: 'stack' },
            resume ? h('a', { class: 'banner banner--accent', href: `#/${resume.items.length ? 'workout' : 'recovery'}/${resume.id}` },
                icon('play'),
                h('span', { class: 'banner__body' },
                    h('span', { class: 'banner__title' }, `Resume ${W.sessionTitle(template(resume.code))}`),
                    h('span', { class: 'muted small' }, resume.items.length ? `${W.setsOf(resume.id).filter((x) => !x.is_warmup).length} of ${resume.items.reduce((s, i) => s + i.planned_sets, 0)} sets logged` : 'Walk & mobility in progress')),
                icon('chevron-right')) : null,
            next.warning && !resume ? banner('warn', 'warning', 'Recent session', h('span', { class: 'small' }, next.warning)) : null,
            deload.suggested && !resume ? banner('info', 'refresh', 'Optional deload',
                h('span', { class: 'small' }, deload.message),
                h('span', { class: 'tiny muted' }, deload.exercises.join(' · ')),
                !plan.is_recovery ? h('button', { type: 'button', class: 'btn btn--sm btn--ghost mt', onClick: () => startSession(t.code, true) }, `Start ${W.sessionTitle(t)} as deload`) : null) : null,
            heroCard(next, plan, re, resume),
            moveCard(p),
            recapCard(recapSession),
            fuelCard(),
            card({ title: 'Hard sets · last 7 days', head: badge('ok', `Target ${CONFIG.volume.min}–${CONFIG.volume.max}`) },
                muscleBars(W.hardSetsByMuscle().filter((r) => r.sets > 0 || ['glutes', 'quads', 'hamstrings', 'back', 'shoulders', 'chest'].includes(r.muscle)), CONFIG.volume.min, CONFIG.volume.max),
                h('p', { class: 'tiny faint mt' }, 'Working sets for the primary muscle, rolling 7 days. Glutes also get plenty of indirect work from squats, lunges and deadlifts.')),
        ),
    );
    initCountUp(main);
}

function heroCard(next, plan, re, resume) {
    const t = next.template;
    return h('section', { class: 'card card--hero', 'aria-labelledby': 'next-title' },
        h('div', { class: 'kicker' }, `${next.repeat ? 'Repeat' : 'Next up'} · ${PROGRAMS[next.program].long}`),
        h('h2', { id: 'next-title', class: 'display mt' }, W.sessionTitle(t)),
        h('p', { class: 'muted mt' }, t.focus),
        h('p', { class: 'tiny faint' }, next.reason),
        h('div', { class: 'row row--wrap mt' },
            chip('timer', '≈', h('span', { class: 'num' }, String(plan.minutes)), ' min'),
            plan.is_recovery ? chip('walk', 'Easy · ', h('span', { class: 'num' }, String(plan.activities.length)), ' activities')
                : chip('dumbbell', h('span', { class: 'num' }, String(plan.sets)), ' sets')),
        re && !re.done ? h('p', { class: 'tiny muted mt' }, icon('info', 'i', 'inline-icon inline-icon--sm'), ` ${re.label}`) : null,
        h('div', { class: 'mt' },
            plan.is_recovery
                ? h('span', { class: 'tiny faint' }, 'A brisk walk plus mobility and core — easy effort, nothing to log. Counts toward your weekly walking minutes.')
                : [h('span', { class: 'tiny faint' }, 'Muscles trained'),
                    h('ul', { class: 'chips mt' }, ...plan.muscles.map((m) => h('li', { class: 'chip' }, icon(m, 'm'), m.charAt(0).toUpperCase() + m.slice(1))))]),
        h('div', { class: 'stack mt-lg' },
            h('button', { type: 'button', class: 'btn btn--primary btn--xl btn--block btn--cta', onClick: () => (resume ? go(`${resume.items.length ? 'workout' : 'recovery'}/${resume.id}`) : startSession(t.code)) },
                icon('play'), resume ? 'Resume' : 'Start')),
        h('p', { class: 'tiny faint mt' }, 'Want a different session or a shorter program? ', h('a', { href: '#/train' }, 'Go to Train'), '.'),
    );
}

function moveCard(p) {
    const minutes = B.walkMinutesWeek();
    const steps = B.stepsOn(today());
    const goal = p.steps_goal ?? CONFIG.stepsGoal;
    return card({ title: 'Move today', head: h('button', { type: 'button', class: 'btn btn--sm btn--ghost', onClick: () => walkSheet(refresh) }, icon('plus'), 'Log walk') },
        h('div', { class: 'stats mt' },
            stat(int(steps), `Steps today · goal ${int(goal)}`),
            stat(String(minutes), `Walking min this week · goal ${B.WALK_GOAL}`)),
        h('div', { class: 'stack-sm mt' },
            progressBar(steps, goal, 'Steps today'),
            progressBar(minutes, B.WALK_GOAL, 'Walking minutes this week')),
        h('p', { class: 'tiny faint mt' }, 'Daily steps burn more calories over a week than most workouts — and they are easy to recover from. Copy the number from the iPhone Health app.'),
    );
}

function recapCard(s) {
    if (!s) return card({ title: 'Last session' }, empty('dumbbell', 'No completed sessions yet', 'Your first workout’s recap will appear here.'));
    const sum = W.summary(s.id);
    return card({ title: 'Last session', head: h('a', { class: 'small', href: `#/summary/${s.id}` }, 'Details') },
        h('p', { class: 'muted small' }, `${W.sessionTitle(sum.template)} · ${PROGRAMS[s.program].letter} · ${W.history(50).find((r) => r.session.id === s.id)?.date ?? ''}`),
        sum.is_recovery
            ? h('div', { class: 'stats mt' }, stat(sum.duration_label, 'Duration'), stat(`${sum.activities_done}`, 'Activities'))
            : h('div', { class: 'stats mt' },
                stat(sum.duration_label, 'Duration'),
                stat(h('span', { 'data-countup': sum.hard_sets }, String(sum.hard_sets)), 'Hard sets'),
                stat(h('span', { 'data-countup': sum.volume_kg }, int(sum.volume_kg)), 'Volume', 'kg'),
                stat(h('span', { 'data-countup': sum.prs.length }, String(sum.prs.length)), 'PRs')),
    );
}

function fuelCard() {
    const t = F.targets();
    const entries = F.entriesOn(today());
    const tot = F.totals(entries);
    const proteinLeft = Math.max(0, t.protein - tot.protein);
    return card({ title: 'Fuel today', head: h('a', { class: 'btn btn--sm btn--ghost', href: '#/fuel' }, icon('bowl'), 'Log food') },
        h('p', { class: 'mt num' }, h('strong', {}, int(tot.kcal)), ' ', h('span', { class: 'muted' }, `/ ${int(t.kcal)} kcal`), ' · ', h('strong', {}, `${trimNum(proteinLeft)} g protein left`)),
        h('div', { class: 'fuel-meters mt', 'aria-hidden': 'true' }, meter((tot.kcal / t.kcal) * 100, 'fuel-meter__kcal'), meter((tot.protein / t.protein) * 100, 'fuel-meter__protein')),
        h('p', { class: 'tiny faint mt' }, `${entries.length ? `${entries.length} item${entries.length === 1 ? '' : 's'} logged today` : 'Nothing logged yet today'} · protein ${trimNum(tot.protein)} / ${t.protein} g`),
    );
}

