/** Progress: weight trend with coaching, measurements, strength, consistency and walking. */
import { fill } from '../lib/dom.js';
import { badge, banner, card, field, h, icon, numberInput, readNumber, trimNum } from '../ui.js';
import { barChart, lineChart, shortDate } from '../charts/svg.js';
import * as B from '../domain/body.js';
import * as W from '../domain/workout.js';
import { data } from '../store.js';
import { relativeDay, today } from '../lib/time.js';
import { confirmAction, toast } from '../lib/ui.js';
import { refresh } from '../app.js';

const toneOf = { on_track: 'ok', slow: 'info', too_fast: 'warn', stalled: 'warn', insufficient: 'info' };

export function render(main) {
    const p = data().profile;
    const rows = B.bodyRows();
    const coach = B.coaching(p.goal);
    const series = B.withAverage();
    const latest = series[series.length - 1];

    fill(main,
        h('header', { class: 'page-head' }, h('div', {}, h('span', { class: 'eyebrow' }, p.goal === 'lose' ? 'Fat loss · strength' : 'Recomp · strength'), h('h1', {}, 'Progress'))),
        h('div', { class: 'stack' },
            logCard(rows),
            weightCard(p, coach, series, latest),
            measureCard(rows),
            strengthCard(),
            consistencyCard(),
            historyCard(rows),
        ),
    );
}

function logCard(rows) {
    const existing = rows.find((r) => r.date === today());
    const weight = numberInput('weight_kg', existing?.weight_kg ?? null, { step: 0.1, min: 30, max: 250, unit: 'kg' });
    const waist = numberInput('waist_cm', existing?.waist_cm ?? null, { step: 0.5, min: 40, max: 200, unit: 'cm', placeholder: 'Weekly' });
    const hips = numberInput('hips_cm', existing?.hips_cm ?? null, { step: 0.5, min: 50, max: 200, unit: 'cm', placeholder: 'Weekly' });
    return h('form', { class: 'card stack', novalidate: true, onSubmit: (e) => {
        e.preventDefault();
        const values = { weight_kg: readNumber(weight.input), waist_cm: readNumber(waist.input), hips_cm: readNumber(hips.input) };
        if (values.weight_kg === null && values.waist_cm === null && values.hips_cm === null) {
            toast('Enter a weight or a measurement.', { type: 'warn' });
            return;
        }
        if (values.weight_kg !== null && (values.weight_kg < 30 || values.weight_kg > 250)) {
            toast('Weight should be between 30 and 250 kg.', { type: 'warn' });
            return;
        }
        B.saveBody(today(), values);
        toast('Saved.');
        refresh();
    } },
        h('div', { class: 'card__head' }, h('h2', { class: 'card__title' }, 'Log today'), existing ? badge('ok', icon('check'), 'Logged') : null),
        h('div', { class: 'field-row' }, field('Weight', weight)),
        h('div', { class: 'field-row' }, field('Waist (at navel)', waist), field('Hips (widest)', hips)),
        h('p', { class: 'tiny faint' }, 'Weigh in 3–4× a week after waking. Measure waist and hips once a week, relaxed, same time of day. Weight bounces day to day (water, salt, your cycle) — the 7-day average is what counts.'),
        h('button', { type: 'submit', class: 'btn btn--primary btn--block' }, icon('check'), 'Save'),
    );
}

function weightCard(p, coach, series, latest) {
    const chart = h('div', { class: 'mt' });
    lineChart(chart, {
        series: [
            { points: series.map((s) => ({ date: s.date, value: s.weight })), line: false, dots: true, dotClass: 'dot dot--muted' },
            { points: series.map((s) => ({ date: s.date, value: s.ma })), className: 'line' },
        ],
        label: 'Body weight and 7-day average',
        format: (v) => trimNum(v),
        emptyMessage: 'Log your weight to see the trend.',
    });
    const toGo = p.goal_weight_kg && latest ? latest.ma - p.goal_weight_kg : null;
    return card({ title: 'Weight trend', head: coach.status !== 'insufficient' ? badge(toneOf[coach.status], coach.status.replace('_', ' ')) : null },
        latest ? h('p', { class: 'mt num' }, h('span', { class: 'display' }, trimNum(latest.ma)), ' ', h('span', { class: 'muted' }, 'kg · 7-day average'),
            coach.kgPerWeek !== null ? h('span', { class: 'small muted' }, ` · ${coach.kgPerWeek > 0 ? '+' : ''}${coach.kgPerWeek} kg/week`) : null) : null,
        chart,
        h('div', { class: 'chart-legend' }, h('span', {}, h('i', { class: 'dot' }), 'Weigh-ins'), h('span', {}, h('i'), '7-day average')),
        coach.message ? banner(toneOf[coach.status] ?? 'info', coach.status === 'on_track' ? 'check' : 'info', null, h('span', { class: 'small' }, coach.message)) : null,
        coach.waist ? h('p', { class: 'small mt' }, icon('ruler', 'i', 'inline-icon'), ' ', coach.waist.message) : null,
        coach.target ? h('p', { class: 'tiny faint mt' }, coach.target) : null,
        toGo !== null ? h('p', { class: 'tiny mt num' }, toGo <= 0 ? `Goal weight of ${p.goal_weight_kg.toFixed(1)} kg reached — consider switching to "Tone up at maintenance" in Me.` : `${toGo.toFixed(1)} kg to go to your goal of ${p.goal_weight_kg.toFixed(1)} kg.`) : null,
    );
}

function measureCard(rows) {
    const waist = rows.filter((r) => r.waist_cm).map((r) => ({ date: r.date, value: r.waist_cm }));
    const hips = rows.filter((r) => r.hips_cm).map((r) => ({ date: r.date, value: r.hips_cm }));
    const chart = h('div', { class: 'mt' });
    lineChart(chart, {
        series: [{ points: waist, className: 'line', dots: true }, { points: hips, className: 'line line--2', dots: true, dotClass: 'dot dot--muted' }],
        label: 'Waist and hips in cm', format: (v) => trimNum(v), emptyMessage: 'Measure your waist and hips weekly to see them here.',
    });
    const change = (list) => (list.length > 1 ? Math.round((list[list.length - 1].value - list[0].value) * 10) / 10 : null);
    const w = change(waist);
    const hp = change(hips);
    return card({ title: 'Measurements' },
        chart,
        h('div', { class: 'chart-legend' }, h('span', {}, h('i'), 'Waist'), h('span', {}, h('i', { class: 'l2' }), 'Hips')),
        w !== null || hp !== null ? h('p', { class: 'small mt num' }, [w !== null ? `Waist ${w > 0 ? '+' : ''}${w} cm` : null, hp !== null ? `hips ${hp > 0 ? '+' : ''}${hp} cm` : null].filter(Boolean).join(' · '), ' since you started measuring.') : null,
        h('p', { class: 'tiny faint mt' }, 'A shrinking waist with steady or rising strength is the best sign the weight you lose is fat.'));
}

function strengthCard() {
    const list = W.e1rmSeries(4).filter((s) => s.points.length > 0);
    if (!list.length) return card({ title: 'Strength' }, h('p', { class: 'small muted mt' }, 'Estimated strength for your main lifts appears here after a couple of sessions. Getting stronger while losing weight means you are keeping (or building) muscle.'));
    return card({ title: 'Strength · estimated 1-rep max' },
        ...list.map((s) => {
            const chart = h('div');
            lineChart(chart, { series: [{ points: s.points, className: 'line', dots: true }], height: 150, label: `${s.name} estimated one-rep max in kg`, format: (v) => trimNum(v) });
            const first = s.points[0].value;
            const last = s.points[s.points.length - 1].value;
            const pct = first > 0 ? Math.round(((last - first) / first) * 100) : 0;
            return h('div', { class: 'mt' }, h('div', { class: 'row row--between' }, h('strong', { class: 'small' }, s.name),
                s.points.length > 1 ? badge(pct >= 0 ? 'ok' : 'neutral', `${pct >= 0 ? '+' : ''}${pct} %`) : null), chart);
        }),
        h('p', { class: 'tiny faint mt' }, 'Estimated from your best set each session (Epley formula, sets of up to 12 reps). Per dumbbell.'));
}

function consistencyCard() {
    const sessions = W.sessionsPerWeek(10);
    const walks = B.walkWeeks(10);
    const c1 = h('div', { class: 'mt' });
    const c2 = h('div', { class: 'mt' });
    barChart(c1, { bars: sessions.map((r) => ({ label: shortDate(r.week), value: r.count })), label: 'Completed sessions per week', band: { min: 3, max: 5 }, height: 160 });
    barChart(c2, { bars: walks.map((r) => ({ label: shortDate(r.week), value: r.minutes })), label: 'Walking minutes per week', band: { min: B.WALK_GOAL, max: B.WALK_GOAL * 1.5 }, height: 160 });
    return card({ title: 'Consistency' },
        h('h3', { class: 'small mt' }, 'Sessions per week'), c1, h('p', { class: 'tiny faint' }, 'Band: 3–5 sessions (including the walking day).'),
        h('h3', { class: 'small mt' }, 'Walking minutes per week'), c2, h('p', { class: 'tiny faint' }, `Band from ${B.WALK_GOAL} min — the WHO weekly minimum of moderate activity.`));
}

function historyCard(rows) {
    const recent = rows.slice().reverse().slice(0, 14);
    if (!recent.length) return null;
    return h('section', { class: 'card card--flush' },
        h('h2', { class: 'card__title list-row' }, 'Recent entries'),
        ...recent.map((r) => h('div', { class: 'list-row' },
            h('div', { class: 'list-row__main' },
                h('div', { class: 'list-row__title num' }, [r.weight_kg ? `${r.weight_kg.toFixed(1)} kg` : null, r.waist_cm ? `waist ${r.waist_cm} cm` : null, r.hips_cm ? `hips ${r.hips_cm} cm` : null].filter(Boolean).join(' · ')),
                h('div', { class: 'list-row__meta' }, relativeDay(r.date))),
            h('button', { type: 'button', class: 'icon-btn icon-btn--quiet', 'aria-label': `Delete entry of ${r.date}`, onClick: async () => {
                if (!(await confirmAction(`Delete the entry of ${relativeDay(r.date)}?`, { confirmLabel: 'Delete' }))) return;
                B.deleteBody(r.date);
                refresh();
            } }, icon('trash')))));
}
