/** Session summary: totals, PRs, sets per exercise, next session. */
import { fill } from '../lib/dom.js';
import { card, confetti, h, icon, int, stat } from '../ui.js';
import { PROGRAMS } from '../data/program.js';
import * as W from '../domain/workout.js';
import * as F from '../domain/nutrition.js';
import { initCountUp, confirmAction, toast } from '../lib/ui.js';
import { dayLabel, localDateOf } from '../lib/time.js';
import { go } from '../app.js';

export function render(main, [idParam]) {
    const sid = Number(idParam);
    const sum = W.summary(sid);
    if (!sum) return go('today');
    const s = sum.session;
    if (s.status === 'in_progress') return go(`${s.items.length ? 'workout' : 'recovery'}/${sid}`);
    const completed = s.status === 'completed';
    const next = W.next();
    const fresh = completed && Date.now() - Date.parse(s.ended_at) < 10 * 60000;

    const title = completed
        ? (sum.is_recovery ? ['Recovery ', h('span', { class: 'gradient-text' }, 'done')] : ['Workout ', h('span', { class: 'gradient-text' }, 'complete')])
        : ['Session abandoned'];

    fill(main,
        h('header', { class: 'page-head' }, h('div', {},
            h('span', { class: 'eyebrow' }, `${W.sessionTitle(sum.template)} · ${PROGRAMS[s.program].letter}${s.is_deload ? ' · Deload' : ''} · ${dayLabel(localDateOf(s.started_at))}`),
            h('h1', {}, ...title))),
        h('div', { class: 'stack' },
            sum.is_recovery
                ? h('section', { class: 'card card--hero', 'aria-label': 'Session totals' },
                    h('div', { class: 'stats' }, stat(sum.duration_label, 'Duration'), stat(String(sum.activities_done), 'Activities', `/ ${sum.activities_total}`)),
                    h('p', { class: 'tiny faint mt' }, 'Easy days keep the cycle moving and the calories burning without adding fatigue — you should feel the same or better than when you started.'))
                : h('section', { class: 'card card--hero', 'aria-label': 'Session totals' },
                    h('div', { class: 'stats' },
                        stat(sum.duration_label, 'Duration'),
                        stat(h('span', { 'data-countup': sum.hard_sets }, String(sum.hard_sets)), 'Hard sets', `/ ${sum.planned_sets}`),
                        stat(h('span', { 'data-countup': sum.volume_kg }, int(sum.volume_kg)), 'Volume load', 'kg'),
                        stat(h('span', { 'data-countup': sum.prs.length }, String(sum.prs.length)), 'PRs')),
                    sum.warmup_sets ? h('p', { class: 'tiny faint mt' }, `${sum.warmup_sets} warm-up set${sum.warmup_sets === 1 ? '' : 's'} logged separately (not counted as hard sets).`) : null),
            sum.prs.length ? card({ title: 'Personal records' },
                h('ul', { class: 'stack-sm mt' }, ...sum.prs.map((pr) => h('li', { class: 'row' }, h('span', { class: 'badge badge--accent' }, icon('trophy'), 'PR'), h('span', {}, h('strong', {}, pr.exercise), ` — ${pr.text}`))))) : null,
            sum.is_recovery ? null : h('section', { class: 'card card--flush' },
                h('h2', { class: 'card__title list-row' }, 'Exercises'),
                ...(sum.exercises.length ? sum.exercises.map((ex) => h('div', { class: 'list-row' }, h('div', { class: 'list-row__main' },
                    h('div', { class: 'list-row__title' }, ex.name),
                    h('div', { class: 'list-row__meta num' }, ...ex.sets.flatMap((x, i) => [
                        `${ex.is_bodyweight ? '' : `${x.load_kg.toFixed(1)} kg × `}${x.reps}${ex.is_unilateral ? '/side' : ''}${ex.is_bodyweight ? ' reps' : ''} `,
                        h('span', { class: 'faint' }, `(RIR ${x.rir ?? '–'})`),
                        i < ex.sets.length - 1 ? ', ' : '']))))) : [h('div', { class: 'empty' }, h('strong', {}, 'No working sets were logged.'))])),
            completed && !sum.is_recovery ? card({ title: 'Protein after training' },
                h('p', { class: 'small muted mt' }, `A protein-rich meal in the next couple of hours helps you recover and keep muscle while losing fat. Having a shake? Log a serve of whey (${F.N.whey.protein} g protein, ${F.N.whey.kcal} kcal).`),
                h('button', { type: 'button', class: 'btn btn--ghost btn--block mt', onClick: (e) => { F.logWhey(); e.currentTarget.disabled = true; toast('1 serve of whey logged.'); } }, icon('plus'), '1 serve whey')) : null,
            h('section', { class: 'card' },
                h('div', { class: 'kicker' }, 'Next suggested session'),
                h('h2', { class: 'mt' }, W.sessionTitle(next.template)),
                h('p', { class: 'small muted' }, next.reason),
                h('a', { class: 'btn btn--primary btn--block mt', href: '#/today' }, 'Back to Today')),
            h('button', { type: 'button', class: 'btn btn--quiet btn--block small', onClick: async () => {
                if (!(await confirmAction('Delete this session and its sets? This cannot be undone.', { confirmLabel: 'Delete' }))) return;
                W.deleteSession(sid);
                toast('Session deleted.');
                go('train');
            } }, icon('trash'), 'Delete this session'),
        ),
        fresh ? confetti() : null,
    );
    initCountUp(main);
}
