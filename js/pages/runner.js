/**
 * Workout runner (adapted from the Home Workout web app's runner): warm-up checklist with
 * animated demos and a guided timer, ramp-up set, one block at a time (supersets X1 → X2),
 * prefilled loads and reps, "Beat it" targets, RIR picker, undo, PR celebrations, swaps.
 * Every set is saved on the phone immediately. The rest timer counts down to an END TIME,
 * so it stays right when the phone sleeps or the app is in the background.
 */
import { h, icon, qs, qsa } from '../lib/dom.js';
import { storage } from '../lib/storage.js';
import { uuid } from '../lib/uuid.js';
import { clock, kg, minutesLabel } from '../lib/format.js';
import { createGrid } from '../lib/loads.js';
import { closeSheet, confirmAction, openSheet, toast } from '../lib/ui.js';
import * as plan from '../runner/plan.js';
import { RestTimer } from '../runner/rest-timer.js';
import { beepNow, cancelBeep, createWakeLock, scheduleBeep, unlockAudio, vibrate } from '../runner/signals.js';
import { illustrate } from '../illustrations/render.js';
import * as W from '../domain/workout.js';
import { go } from '../app.js';

const RING_CIRCUMFERENCE = 2 * Math.PI * 52;

function buildDom(state) {
    const s = state.session;
    const sheet = (id, title, ...body) => h('dialog', { class: 'sheet', id, 'aria-labelledby': `${id}-title` },
        h('div', { class: 'sheet__grab', 'aria-hidden': 'true' }),
        h('div', { class: 'sheet__head' }, h('h2', { id: `${id}-title` }, title),
            h('button', { type: 'button', class: 'icon-btn icon-btn--quiet', 'data-close-sheet': true, 'aria-label': 'Close' }, icon('x'))),
        h('div', { class: 'sheet__body' }, ...body));
    const stepper = (name, minus, plus, unit) => h('div', { class: 'stepper', 'data-stepper': name },
        h('button', { type: 'button', 'data-step': '-1', 'aria-label': minus }, icon('minus')),
        h('div', { class: 'stepper__value' }, h('output', { class: 'num', 'data-value': true, 'aria-live': 'polite' }, '0'), h('span', { 'data-unit': true }, unit)),
        h('button', { type: 'button', 'data-step': '1', 'aria-label': plus }, icon('plus')));
    const ringSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    ringSvg.setAttribute('viewBox', '0 0 120 120');
    ringSvg.setAttribute('aria-hidden', 'true');
    ringSvg.innerHTML = '<circle class="ring__track" cx="60" cy="60" r="52"/><circle class="ring__progress" cx="60" cy="60" r="52" data-ring/>';
    const sub = `${s.program === 'full' ? 'A · Full' : 'B · Express'}${s.is_deload ? ' · Deload' : ''}${s.reentry_week ? ` · Re-entry wk ${s.reentry_week}` : ''}`;

    return [
        h('header', { class: 'runner-head' },
            h('div', { class: 'runner-head__row' },
                h('a', { class: 'icon-btn icon-btn--quiet', href: '#/today', 'aria-label': 'Back to Today (the session keeps running)' }, icon('chevron-left')),
                h('div', { class: 'runner-head__title' }, h('strong', {}, s.title), h('span', {}, sub)),
                h('div', { class: 'runner-clock', 'aria-live': 'off' }, h('div', { class: 'runner-clock__time num', 'data-elapsed': true }, '0:00'), h('div', { class: 'runner-clock__left', 'data-remaining': true }, 'Estimating…')),
                h('button', { type: 'button', class: 'icon-btn', 'data-open-sheet': 'menu-sheet', 'aria-label': 'Workout menu' }, icon('dots'))),
            h('div', { class: 'bar', role: 'progressbar', 'aria-label': 'Working sets completed', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0, 'data-progress': true },
                h('div', { class: 'bar__fill', 'data-progress-fill': true })),
            h('nav', { class: 'blocks-nav', 'aria-label': 'Blocks', 'data-blocks-nav': true })),
        h('div', { 'data-runner-body': true, 'aria-live': 'polite' }),
        h('section', { class: 'dock', 'data-dock': true, 'aria-label': 'Log set', hidden: true },
            h('div', { class: 'dock__inner' },
                h('div', { class: 'dock__label' }, h('strong', { 'data-dock-name': true }, '—'), h('span', { class: 'num', 'data-dock-set': true }, '—')),
                h('div', { class: 'dock__steppers' }, stepper('load', 'Lighter dumbbell', 'Heavier dumbbell', 'kg / dumbbell'), stepper('reps', 'One rep fewer', 'One rep more', 'reps')),
                h('div', { class: 'rir', 'data-rir': true },
                    h('span', {}, 'RIR', h('br'), h('span', { class: 'faint' }, 'reps left')),
                    h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Reps in reserve' },
                        ...[0, 1, 2, 3, 4].map((r) => h('button', { type: 'button', role: 'radio', 'aria-checked': 'false', 'data-rir-value': r }, `${r}${r === 4 ? '+' : ''}`)))),
                h('div', { class: 'row' },
                    h('button', { type: 'button', class: 'icon-btn', 'data-undo': true, 'aria-label': 'Undo last set', disabled: true }, icon('undo')),
                    h('button', { type: 'button', class: 'btn btn--primary btn--xl grow log-btn', 'data-log': true }, icon('check'), ' ', h('span', { 'data-log-label': true }, 'Log set'))))),
        h('div', { class: 'rest', 'data-rest': true, hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'rest-title' },
            h('div', { class: 'rest__inner' },
                h('h2', { id: 'rest-title', class: 'sr-only' }, 'Rest timer'),
                h('div', { class: 'ring' }, ringSvg,
                    h('div', { class: 'ring__label' }, h('div', { class: 'ring__time num', 'data-rest-time': true, role: 'timer', 'aria-live': 'off' }, '0:00'), h('div', { class: 'ring__sub', 'data-rest-sub': true }, 'Rest'))),
                h('p', { class: 'rest__next', 'data-rest-next': true }),
                h('div', { class: 'rest__illo ex__illo', 'data-rest-illo': true, hidden: true }),
                h('div', { class: 'rest__actions' },
                    h('button', { type: 'button', class: 'btn', 'data-rest-adjust': '-15', 'aria-label': 'Rest 15 seconds less' }, '−15 s'),
                    h('button', { type: 'button', class: 'btn btn--primary', 'data-rest-skip': true }, 'Skip'),
                    h('button', { type: 'button', class: 'btn', 'data-rest-adjust': '15', 'aria-label': 'Rest 15 seconds more' }, '+15 s')),
                h('p', { class: 'tiny faint', 'data-rest-range': true }))),
        sheet('menu-sheet', 'Workout',
            h('button', { type: 'button', class: 'btn btn--primary btn--block', 'data-finish': true }, icon('flag'), 'Finish workout'),
            h('p', { class: 'tiny faint' }, 'Finishing marks the session completed, even if some sets are left — it then counts for the cycle.'),
            h('button', { type: 'button', class: 'btn btn--danger btn--block', 'data-abandon': true }, icon('x'), 'Abandon session'),
            h('p', { class: 'tiny faint' }, 'Abandoning keeps the sets you logged but does not count for the cycle. If fewer than half the sets were logged, Today suggests repeating it.'),
            h('a', { class: 'btn btn--ghost btn--block', href: '#/today' }, 'Leave and resume later')),
        sheet('swap-sheet', 'Swap exercise', h('p', { class: 'small muted', 'data-swap-intro': true }), h('div', { class: 'stack-sm', 'data-swap-options': true })),
        h('div', { class: 'pr-burst', 'data-pr': true, hidden: true, 'aria-hidden': 'true' }),
    ];
}

export function render(main, [idParam]) {
    const sid = Number(idParam);
    const state = W.runnerState(sid);
    const session = W.session(sid);
    if (!state || !session) {
        go('today');
        return null;
    }
    if (session.status !== 'in_progress') {
        go(`summary/${sid}`);
        return null;
    }
    main.append(...buildDom(state));

    const grid = createGrid(state.config.load);
    const model = plan.buildModel(state);
    const keys = { rest: `ls.rest.${sid}`, ui: `ls.ui.${sid}` };
    const startedAt = Date.parse(state.session.started_at);
    const disposers = [];
    const listen = (target, type, fn, opts) => {
        target.addEventListener(type, fn, opts);
        disposers.push(() => target.removeEventListener(type, fn, opts));
    };

    let sets = W.setsOf(sid);
    const saved = storage.get(keys.ui, {}) || {};
    const skippedRamps = new Set(saved.skippedRamps || []);
    let focusBlock = saved.focusBlock ?? null;
    let warmupDone = Boolean(saved.warmupDone) || sets.length > 0;
    const warmupChecked = new Set(saved.warmupChecked || []);
    let restWarmupIndex = null;
    const lastEntered = new Map(Object.entries(saved.lastEntered || {}).map(([k, v]) => [Number(k), v]));
    const dock = { key: null, load: 0, reps: 1, rir: state.config.rir.default };
    const timer = new RestTimer({ storage, key: keys.rest });
    let restInterval = null;
    let lastActiveId = null;
    let justLogged = null;
    let celebrated = Boolean(saved.celebrated);

    const el = {
        body: qs('[data-runner-body]', main),
        nav: qs('[data-blocks-nav]', main),
        elapsed: qs('[data-elapsed]', main),
        remaining: qs('[data-remaining]', main),
        progress: qs('[data-progress]', main),
        progressFill: qs('[data-progress-fill]', main),
        dock: qs('[data-dock]', main),
        dockName: qs('[data-dock-name]', main),
        dockSet: qs('[data-dock-set]', main),
        load: qs('[data-stepper="load"]', main),
        reps: qs('[data-stepper="reps"]', main),
        rir: qs('[data-rir]', main),
        logBtn: qs('[data-log]', main),
        logLabel: qs('[data-log-label]', main),
        undo: qs('[data-undo]', main),
        rest: qs('[data-rest]', main),
        restIllo: qs('[data-rest-illo]', main),
        restTime: qs('[data-rest-time]', main),
        restSub: qs('[data-rest-sub]', main),
        restNext: qs('[data-rest-next]', main),
        restRange: qs('[data-rest-range]', main),
        ring: qs('[data-ring]', main),
        pr: qs('[data-pr]', main),
        swapIntro: qs('[data-swap-intro]', main),
        swapOptions: qs('[data-swap-options]', main),
    };

    const allSets = () => sets;

    function persistUi() {
        storage.set(keys.ui, {
            skippedRamps: [...skippedRamps],
            focusBlock,
            warmupDone,
            warmupChecked: [...warmupChecked],
            celebrated,
            lastEntered: Object.fromEntries(lastEntered),
        });
    }

    // ---------------------------------------------------------------- rendering

    function render() {
        const current = allSets();
        const step = plan.nextStep(model, current, focusBlock, skippedRamps);
        renderProgress(current);
        renderNav(current, step);

        el.body.replaceChildren();
        if (!warmupDone && current.length === 0) {
            el.body.append(renderWarmup());
            el.dock.hidden = true;
        } else if (step.kind === 'done') {
            el.body.append(renderDone(current));
            el.dock.hidden = true;
        } else {
            el.body.append(renderBlock(step.block, step, current));
            configureDock(step, current);
            el.dock.hidden = false;
        }
        el.undo.disabled = current.length === 0;
        document.documentElement.style.setProperty('--dock-h', el.dock.hidden ? '0px' : `${el.dock.offsetHeight}px`);
        lastActiveId = step.item?.session_exercise_id ?? null;
        justLogged = null;
        renderClock();
    }

    function renderProgress(current) {
        const p = plan.progress(model, current);
        el.progressFill.style.transform = `scaleX(${p.ratio})`;
        el.progress.setAttribute('aria-valuenow', String(Math.round(p.ratio * 100)));
        el.progress.setAttribute('aria-valuetext', `${p.done} of ${p.planned} working sets`);
    }

    function renderNav(current, step) {
        el.nav.replaceChildren(...model.blocks.map((block) => {
            const done = plan.blockComplete(block, current);
            const label = block.is_finisher ? 'Finisher' : block.label ?? `Block ${block.block_no}`;
            return h('button', {
                type: 'button',
                'aria-current': step.block?.block_no === block.block_no ? 'step' : null,
                'aria-label': `${label}${done ? ', complete' : ''}`,
                onClick: () => {
                    focusBlock = block.block_no;
                    persistUi();
                    render();
                },
            }, done ? icon('check') : null, block.is_finisher ? 'Fin' : `B${block.block_no}`);
        }));
    }

    function renderWarmup() {
        const items = state.warmup.checklist;
        const illo = h('div', { class: 'ex__illo ex__illo--warmup' });
        let shownIndex = null;
        let picked = null;
        const rows = items.map((item, i) => {
            const input = h('input', { type: 'checkbox', id: `wu-${i}`, checked: warmupChecked.has(i), 'aria-label': `Done: ${item.text}` });
            input.addEventListener('change', () => {
                if (input.checked) warmupChecked.add(i);
                else warmupChecked.delete(i);
                if (input.checked && picked === i) picked = null;
                persistUi();
                refresh();
            });
            const show = h('button', { type: 'button', class: 'checklist__show', 'aria-pressed': 'false', 'aria-describedby': 'wu-demo-hint' },
                h('span', { class: 'grow', text: item.text }),
                h('span', { class: 'checklist__now' }, icon('play'), 'Showing'));
            show.addEventListener('click', () => {
                picked = i;
                refresh();
            });
            return h('div', { class: 'checklist__row' }, h('label', { class: 'checklist__tick', for: `wu-${i}` }, input), show);
        });
        function refresh() {
            const next = items.findIndex((_, i) => !warmupChecked.has(i));
            const showIndex = picked ?? (next === -1 ? items.length - 1 : next);
            rows.forEach((row, i) => {
                row.classList.toggle('is-current', i === showIndex);
                row.querySelector('.checklist__show').setAttribute('aria-pressed', String(i === showIndex));
            });
            if (showIndex !== shownIndex) {
                shownIndex = showIndex;
                illustrate(illo, items[showIndex].illustration, { label: `Warm-up ${showIndex + 1} of ${items.length}: ${items[showIndex].text}` });
            }
        }
        refresh();
        const minutes = clock(state.warmup.general_seconds);
        return h('section', { class: 'ex is-active', 'aria-labelledby': 'wu-title' },
            illo,
            h('div', { class: 'kicker' }, `Warm-up · ${Math.round(state.warmup.general_seconds / 60)} minutes`),
            h('h2', { id: 'wu-title', class: 'ex__name' }, 'General warm-up'),
            h('p', { class: 'muted small', id: 'wu-demo-hint' }, `Tap an item to see how it’s done; tick the box when finished. Or start the ${minutes} guided timer. A light ramp-up set for the first exercise follows (it doesn’t count as a hard set).`),
            h('div', { class: 'checklist' }, ...rows),
            h('div', { class: 'row' },
                h('button', { type: 'button', class: 'btn btn--ghost grow', onClick: () => { unlockAudio(); startRest(state.warmup.general_seconds, 'Warm-up', 'Then start Block 1', null, null, { warmup: true }); } }, icon('timer'), `${minutes} guided`),
                h('button', { type: 'button', class: 'btn btn--primary grow', onClick: () => { unlockAudio(); warmupDone = true; persistUi(); render(); } }, 'I’m warm')),
        );
    }

    function warmupSegment() {
        const items = state.warmup.checklist;
        const total = timer.state.total;
        const planned = items.reduce((sum, item) => sum + item.seconds, 0) || 1;
        const elapsed = total - timer.remaining();
        let end = 0;
        for (let i = 0; i < items.length; i++) {
            end += (items[i].seconds / planned) * total;
            if (elapsed < end) return i;
        }
        return items.length - 1;
    }

    function showWarmupSegment() {
        const items = state.warmup.checklist;
        const index = warmupSegment();
        if (index === restWarmupIndex) return;
        restWarmupIndex = index;
        let changed = false;
        for (let i = 0; i < index; i++) {
            if (!warmupChecked.has(i)) {
                warmupChecked.add(i);
                changed = true;
            }
        }
        if (changed) persistUi();
        const item = items[index];
        el.restNext.replaceChildren(h('span', {}, `Now · ${index + 1} of ${items.length}`), h('strong', { text: item.text }));
        illustrate(el.restIllo, item.illustration, { label: `Warm-up ${index + 1} of ${items.length}: ${item.text}` });
        el.restIllo.hidden = false;
    }

    function renderDone(current) {
        const p = plan.progress(model, current);
        const confetti = celebrated ? null : h('div', { class: 'confetti', 'aria-hidden': 'true' }, ...Array.from({ length: 18 }, () => h('i')));
        if (!celebrated) {
            celebrated = true;
            persistUi();
            vibrate([60, 40, 60, 40, 160]);
        }
        return h('section', { class: 'card card--hero stack' },
            confetti,
            h('div', { class: 'kicker' }, 'All planned sets logged'),
            h('h2', { class: 'display' }, icon('trophy', 'i', 'inline-icon trophy-bounce'), ' Great work'),
            h('p', { class: 'muted' }, `${p.done} of ${p.planned} working sets done. Finish to see your summary and PRs.`),
            h('button', { type: 'button', class: 'btn btn--primary btn--xl btn--block', onClick: finish }, icon('flag'), 'Finish workout'),
        );
    }

    function renderBlock(block, step, current) {
        const rounds = plan.completedRounds(block, current);
        const currentRound = Math.min(block.rounds, rounds + 1);
        const restSec = block.items[block.items.length - 1].rest_sec;
        const kind = block.is_superset ? 'X1 → X2, then rest' : 'Straight sets';
        return h('div', {},
            h('div', { class: 'block-head' },
                h('h2', {}, `${block.is_finisher ? 'Finisher' : block.label ?? `Block ${block.block_no}`} · ${kind}`),
                h('span', { class: 'small muted num' }, `Round ${currentRound} of ${block.rounds} · rest ${restSec}s`)),
            block.is_finisher && currentRound === 1 && rounds === 0 ? h('p', { class: 'tiny muted' }, 'Finisher: lighter and faster — keep moving, short rest. This is the calorie burner.') : null,
            ...block.items.map((item) => renderItem(item, step, current)),
        );
    }

    const repRange = (item) => (item.rep_min === item.rep_max ? String(item.rep_min) : `${item.rep_min}–${item.rep_max}`);

    function setsLabel(item, set) {
        const side = item.exercise.is_unilateral ? '/side' : '';
        return item.exercise.is_bodyweight ? `${set.reps}${side}` : `${kg(set.load_kg)}×${set.reps}${side}`;
    }

    function renderItem(item, step, current) {
        const working = plan.workingSets(current, item.session_exercise_id);
        const warmups = plan.warmupSets(current, item.session_exercise_id);
        const active = step.item?.session_exercise_id === item.session_exercise_id;
        const done = working.length >= item.planned_sets;
        const perSide = item.exercise.is_unilateral ? ' per side' : '';
        const s = item.suggestion;

        const dots = h('div', { class: 'set-dots', 'aria-label': `${working.length} of ${item.planned_sets} sets logged` },
            ...warmups.map((w, i) => h('span', { class: 'set-dot is-warmup', title: 'Warm-up set' }, `W${i + 1}`)),
            ...Array.from({ length: item.planned_sets }, (_, i) => {
                const set = working[i];
                const isNext = active && step.kind === 'working' && step.setNo === i + 1;
                const pop = set && justLogged?.client_uuid === set.client_uuid;
                return h('span', { class: `set-dot${set ? ' is-done' : ''}${isNext ? ' is-next' : ''}${pop ? ' is-pop' : ''}` }, set ? String(set.reps) : String(i + 1));
            }));

        const previous = item.previous
            ? h('p', { class: 'ghost' }, `Last (${item.previous.date_label}): `, h('b', { class: 'num' }, item.previous.sets.map((p) => setsLabel(item, p)).join(' · ')))
            : h('p', { class: 'ghost' }, 'Last: no history yet for this exercise.');

        const target = s.target;
        const targetText = item.exercise.is_bodyweight ? `${target.reps}${perSide ? '/side' : ''} reps` : `${kg(target.load_kg)} kg × ${target.reps}${perSide ? '/side' : ''}`;
        const beat = h('button', {
            type: 'button',
            class: 'beat',
            'aria-label': `${s.label}: ${targetText}. Tap to use as the next set.`,
            onClick: () => applyTarget(item),
        }, icon('target'), h('span', {}, h('span', { class: 'beat__label' }, s.label), h('span', { class: 'beat__text num', text: ` ${targetText}` })));

        const coachItems = [...(s.notes || []), ...(s.stall ? [s.stall.message] : [])];
        const coach = h('div', { class: 'coach' },
            h('p', { text: s.message }),
            coachItems.length ? h('ul', {}, ...coachItems.map((n) => h('li', { text: n }))) : null);

        const details = h('details', { class: 'disclosure' },
            h('summary', {}, h('span', { class: 'row' }, icon('book'), 'Form cues & setup'), icon('chevron-down')),
            h('div', { class: 'ex__details' },
                h('ul', {}, ...item.exercise.cues.map((c) => h('li', {}, icon('check'), h('span', { text: c })))),
                h('p', {}, h('b', {}, 'Bench: '), item.exercise.bench_setup ?? '—'),
                h('p', { class: 'muted', text: item.exercise.instructions }),
                h('a', { href: item.exercise.video_url, target: '_blank', rel: 'noopener noreferrer', class: 'small' }, icon('video', 'i', 'inline-icon'), ' Watch form (YouTube — online only)')));

        let ramp = null;
        if (active && step.kind === 'ramp') {
            const r = item.ramp[step.rampIndex];
            ramp = h('div', { class: 'ramp' },
                h('div', { class: 'ramp__title' }, `Ramp-up ${step.setNo} of ${item.ramp.length}`),
                h('p', { class: 'num' }, `≈${r.pct}% · ${kg(r.load_kg)} kg × ${r.reps}${perSide ? '/side' : ''} — easy, not counted as a hard set.`),
                h('button', { type: 'button', class: 'btn btn--sm btn--ghost', onClick: () => { skippedRamps.add(item.session_exercise_id); persistUi(); render(); } }, 'Skip warm-up set'));
        }

        const canSwap = item.swap_options.length > 0 && working.length === 0;
        const illo = h('div', { class: 'ex__illo' });
        illustrate(illo, item.exercise.slug, {
            muscle: item.exercise.primary_muscle,
            animate: !done,
            label: item.exercise.name,
            offset: active ? 0 : 1200,
        });
        if (item.exercise.is_unilateral) illo.append(h('span', { class: 'ex__illo-tag' }, 'one side at a time'));
        const entering = active && lastActiveId !== null && lastActiveId !== item.session_exercise_id;

        return h('article', { class: `ex${active ? ' is-active' : ''}${done ? ' is-done' : ''}${entering ? ' is-entering' : ''}`, 'aria-current': active ? 'step' : null },
            illo.firstChild ? illo : null,
            h('div', { class: 'row row--between' },
                h('div', { class: 'row' },
                    h('span', { class: 'ex__pos' }, item.position),
                    h('span', { class: 'chip' }, icon(item.exercise.primary_muscle, 'm'), item.exercise.primary_muscle_label),
                    done ? h('span', { class: 'badge badge--ok' }, icon('check'), 'Done') : null),
                canSwap ? h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Swap ${item.exercise.name}`, onClick: () => openSwap(item) }, icon('swap')) : null),
            h('h3', { class: 'ex__name' }, item.exercise.name),
            item.original_exercise ? h('p', { class: 'ex__swapped' }, `Swapped from ${item.original_exercise.name}`) : null,
            h('p', { class: 'small muted num' }, `${item.planned_sets} sets × ${repRange(item)} reps${perSide}${item.rir_label ? ` · ${item.rir_label}` : ''}${item.exercise.is_bodyweight ? ' · bodyweight' : ' · kg per dumbbell'}`),
            dots, ramp, previous, beat, coach, details,
        );
    }

    // ---------------------------------------------------------------- dock

    function configureDock(step, current) {
        const item = step.item;
        const key = `${item.session_exercise_id}:${step.kind}:${step.setNo}`;
        const bodyweight = item.exercise.is_bodyweight;
        if (dock.key !== key) {
            dock.key = key;
            if (step.kind === 'ramp') {
                const r = item.ramp[step.rampIndex];
                dock.load = r.load_kg;
                dock.reps = r.reps;
            } else {
                const pre = plan.prefillFor(item, current, step.setNo);
                const entered = lastEntered.get(item.session_exercise_id);
                dock.load = entered ? entered.load : pre.load_kg;
                dock.reps = pre.reps;
            }
            dock.rir = state.config.rir.default;
            if (bodyweight) dock.load = 0;
            dock.load = grid.snapFor(dock.load, item.exercise.dumbbell_count);
        }
        const side = item.exercise.is_unilateral ? ' per side' : '';
        el.dockName.textContent = item.exercise.name;
        el.dockSet.textContent = step.kind === 'ramp'
            ? `Warm-up ${step.setNo}/${item.ramp.length}`
            : `Set ${step.setNo} of ${item.planned_sets} · ${repRange(item)}${side}${item.rir_target ? ` @ ${item.rir_label}` : ''}`;
        qs('[data-value]', el.load).textContent = bodyweight ? 'BW' : kg(dock.load);
        qs('[data-unit]', el.load).textContent = bodyweight ? 'bodyweight' : 'kg / dumbbell';
        qsa('button', el.load).forEach((b) => (b.disabled = bodyweight));
        qs('[data-value]', el.reps).textContent = String(dock.reps);
        qs('[data-unit]', el.reps).textContent = item.exercise.is_unilateral ? 'reps / side' : 'reps';
        el.rir.hidden = step.kind === 'ramp';
        qsa('[data-rir-value]', el.rir).forEach((b) => b.setAttribute('aria-checked', String(Number(b.dataset.rirValue) === dock.rir)));
        el.logLabel.textContent = step.kind === 'ramp' ? 'Log warm-up' : 'Log set';
        document.documentElement.style.setProperty('--dock-h', `${el.dock.offsetHeight}px`);
    }

    function applyTarget(item) {
        const step = plan.nextStep(model, allSets(), focusBlock, skippedRamps);
        if (step.item?.session_exercise_id !== item.session_exercise_id) {
            focusBlock = item.blockNo;
            persistUi();
            render();
        }
        dock.load = grid.snapFor(item.suggestion.target.load_kg, item.exercise.dumbbell_count);
        dock.reps = item.suggestion.target.reps;
        lastEntered.set(item.session_exercise_id, { load: dock.load });
        persistUi();
        render();
        toast(`Target set: ${item.exercise.is_bodyweight ? '' : `${kg(dock.load)} kg × `}${dock.reps}`, { timeout: 1800 });
    }

    function bump(node) {
        node.classList.remove('is-bump');
        void node.offsetWidth;
        node.classList.add('is-bump');
    }

    el.load.addEventListener('click', (event) => {
        const btn = event.target.closest('[data-step]');
        if (!btn) return;
        unlockAudio();
        const next = Number(btn.dataset.step) > 0 ? grid.next(dock.load) : grid.previous(dock.load);
        if (next !== null) dock.load = next;
        qs('[data-value]', el.load).textContent = kg(dock.load);
        bump(qs('[data-value]', el.load));
    });

    el.reps.addEventListener('click', (event) => {
        const btn = event.target.closest('[data-step]');
        if (!btn) return;
        unlockAudio();
        const { min, max } = state.config.reps;
        dock.reps = Math.min(max, Math.max(min, dock.reps + Number(btn.dataset.step)));
        qs('[data-value]', el.reps).textContent = String(dock.reps);
        bump(qs('[data-value]', el.reps));
    });

    el.rir.addEventListener('click', (event) => {
        const btn = event.target.closest('[data-rir-value]');
        if (!btn) return;
        dock.rir = Number(btn.dataset.rirValue);
        qsa('[data-rir-value]', el.rir).forEach((b) => b.setAttribute('aria-checked', String(b === btn)));
    });

    el.logBtn.addEventListener('click', () => {
        unlockAudio();
        logCurrent();
    });
    el.undo.addEventListener('click', undoLast);

    function logCurrent() {
        const before = allSets();
        const step = plan.nextStep(model, before, focusBlock, skippedRamps);
        if (step.kind !== 'ramp' && step.kind !== 'working') return;
        const item = step.item;
        const isWarmup = step.kind === 'ramp';
        const payload = {
            client_uuid: uuid(),
            session_exercise_id: item.session_exercise_id,
            is_warmup: isWarmup,
            load_kg: grid.snapFor(dock.load, item.exercise.dumbbell_count),
            reps: dock.reps,
            rir: isWarmup ? null : dock.rir,
            logged_at: new Date().toISOString(),
        };
        let result;
        try {
            result = W.logSet(sid, payload);
        } catch (error) {
            toast(error.message, { type: 'bad', timeout: 6000 });
            return;
        }
        if (!isWarmup) lastEntered.set(item.session_exercise_id, { load: payload.load_kg });
        warmupDone = true;
        persistUi();
        sets = W.setsOf(sid);

        el.logBtn.classList.remove('is-logged');
        void el.logBtn.offsetWidth;
        el.logBtn.classList.add('is-logged');
        vibrate(30);

        const after = allSets();
        dock.key = null;
        justLogged = payload;
        render();
        if (result.pr?.any) celebrate(result.pr, payload);

        if (!isWarmup) {
            if (plan.allComplete(model, after)) {
                toast('All planned sets logged — finish when you’re ready.', { timeout: 4000 });
                return;
            }
            const rest = plan.restAfter(item, model, after);
            if (rest > 0) {
                const next = plan.nextStep(model, after, focusBlock, skippedRamps);
                const nextText = next.item ? `${next.item.exercise.name} · ${next.kind === 'ramp' ? 'warm-up' : `set ${next.setNo} of ${next.item.planned_sets}`}` : '';
                const block = model.blocks.find((b) => b.block_no === item.blockNo);
                startRest(rest, 'Rest', nextText, block?.rest_range, next.item);
            }
        }
    }

    function undoLast() {
        const current = allSets();
        if (!current.length) return;
        const last = current.reduce((a, b) => (Date.parse(b.logged_at) >= Date.parse(a.logged_at) ? b : a));
        W.deleteSet(last.client_uuid);
        sets = W.setsOf(sid);
        if (timer.isActive()) skipRest();
        dock.key = null;
        render();
        toast('Last set removed.', { timeout: 2200 });
    }

    // ---------------------------------------------------------------- rest timer

    function startRest(seconds, label, nextText, range = null, nextItem = null, extra = {}) {
        timer.start(seconds, { label, next: nextText, range, nextSlug: nextItem?.exercise.slug ?? null, nextMuscle: nextItem?.exercise.primary_muscle ?? null, ...extra });
        scheduleBeep(timer.state.endsAt);
        showRest();
    }

    function showRest() {
        el.rest.hidden = false;
        el.rest.classList.remove('is-done', 'is-ending');
        const meta = timer.state.meta || {};
        el.restSub.textContent = meta.label || 'Rest';
        restWarmupIndex = null;
        if (meta.warmup) {
            showWarmupSegment();
        } else {
            el.restNext.replaceChildren(...(meta.next ? [h('span', {}, 'Next'), h('strong', { text: meta.next })] : []));
            if (meta.nextSlug) illustrate(el.restIllo, meta.nextSlug, { muscle: meta.nextMuscle, label: `Next exercise: ${meta.next}` });
            else el.restIllo.replaceChildren();
            el.restIllo.hidden = !el.restIllo.firstChild;
        }
        el.restRange.textContent = meta.range ? `Recommended ${meta.range[0]}–${meta.range[1]} s between rounds` : '';
        el.ring.style.strokeDasharray = String(RING_CIRCUMFERENCE);
        tickRest();
        clearInterval(restInterval);
        restInterval = setInterval(tickRest, 250);
        qs('[data-rest-skip]', el.rest).focus();
    }

    function tickRest() {
        if (!timer.isActive()) return;
        const remaining = timer.remaining();
        el.restTime.textContent = clock(remaining);
        if (timer.state.meta?.warmup && remaining > 0) showWarmupSegment();
        el.ring.style.strokeDashoffset = String(RING_CIRCUMFERENCE * timer.fraction());
        el.rest.classList.toggle('is-ending', remaining > 0 && remaining <= 5);
        if (remaining === 0 && !timer.state.signalled) {
            timer.markSignalled();
            if (timer.state.meta?.warmup) {
                state.warmup.checklist.forEach((_, i) => warmupChecked.add(i));
                persistUi();
                el.restNext.replaceChildren(h('span', {}, 'Warm-up done'), h('strong', { text: timer.state.meta.next || '' }));
            }
            vibrate([220, 120, 220]);
            el.rest.classList.add('is-done');
            el.restTime.textContent = 'Go!';
            setTimeout(() => {
                if (timer.isDone()) skipRest();
            }, 1600);
        }
    }

    function skipRest() {
        const wasWarmup = Boolean(timer.state?.meta?.warmup);
        timer.skip();
        cancelBeep();
        clearInterval(restInterval);
        el.rest.hidden = true;
        el.restIllo.replaceChildren();
        if (wasWarmup && !warmupDone) render();
        else renderClock();
    }

    qsa('[data-rest-adjust]', el.rest).forEach((btn) => btn.addEventListener('click', () => {
        timer.adjust(Number(btn.dataset.restAdjust));
        scheduleBeep(timer.state.endsAt);
        el.rest.classList.remove('is-done');
        tickRest();
    }));
    qs('[data-rest-skip]', el.rest).addEventListener('click', skipRest);

    // ---------------------------------------------------------------- clock

    function renderClock() {
        el.elapsed.textContent = clock((Date.now() - startedAt) / 1000);
        const current = allSets();
        const left = plan.remainingSeconds(state, model, current, skippedRamps) + (timer.isActive() ? timer.remaining() : 0);
        el.remaining.textContent = plan.allComplete(model, current) ? 'All sets done' : minutesLabel(left);
    }

    // ---------------------------------------------------------------- swap

    function openSwap(item) {
        el.swapIntro.textContent = `Swap ${item.exercise.name} for one of these options (same equipment):`;
        el.swapOptions.replaceChildren(...item.swap_options.map((opt, i) => {
            const thumb = h('span', { class: 'illo-thumb illo-thumb--lg', 'aria-hidden': 'true' });
            illustrate(thumb, opt.slug, { muscle: opt.primary_muscle, offset: i * 700 });
            return h('button', { type: 'button', class: 'swap-option', onClick: () => doSwap(item, opt) },
                thumb,
                h('span', { class: 'swap-option__text' },
                    h('strong', { text: opt.name }),
                    h('span', { class: 'row row--wrap' },
                        h('span', { class: 'badge badge--neutral' }, opt.is_original ? 'Original' : opt.primary_muscle_label),
                        opt.is_bodyweight ? h('span', { class: 'badge badge--info' }, 'Bodyweight') : null)),
                icon('swap'));
        }));
        openSheet('swap-sheet');
    }

    function doSwap(item, opt) {
        closeSheet(document.getElementById('swap-sheet'));
        let updated;
        try {
            updated = { ...W.swap(sid, item.session_exercise_id, opt.id), blockNo: item.blockNo };
        } catch (error) {
            toast(error.message, { type: 'bad' });
            return;
        }
        sets = W.setsOf(sid);
        const block = model.blocks.find((b) => b.block_no === item.blockNo);
        block.items = block.items.map((i) => (i.session_exercise_id === updated.session_exercise_id ? updated : i));
        model.items.set(updated.session_exercise_id, updated);
        lastEntered.delete(updated.session_exercise_id);
        skippedRamps.delete(updated.session_exercise_id);
        persistUi();
        dock.key = null;
        render();
        toast(`Swapped to ${updated.exercise.name}.`);
    }

    // ---------------------------------------------------------------- PRs

    function celebrate(pr, payload) {
        const item = model.items.get(payload.session_exercise_id);
        const detail = pr.e1rm ? `Best est. 1RM ${kg(pr.e1rm_value)} kg` : `${payload.reps} reps at ${item?.exercise.is_bodyweight ? 'bodyweight' : `${kg(payload.load_kg)} kg`}`;
        el.pr.replaceChildren(h('div', { class: 'pr-burst__card', role: 'status' }, icon('trophy'), h('strong', {}, 'New PR!'), h('span', { text: `${item?.exercise.name ?? ''} — ${detail}` })));
        el.pr.hidden = false;
        vibrate([40, 40, 40, 40, 120]);
        toast(`PR: ${item?.exercise.name ?? ''} — ${detail}`, { timeout: 4500 });
        setTimeout(() => (el.pr.hidden = true), 1700);
    }

    // ---------------------------------------------------------------- finish / abandon

    const clearLocal = () => {
        storage.remove(keys.rest);
        storage.remove(keys.ui);
    };

    async function finish() {
        closeSheet(document.getElementById('menu-sheet'));
        const p = plan.progress(model, allSets());
        if (p.done < p.planned && !(await confirmAction(`You’ve logged ${p.done} of ${p.planned} sets. Finish now? The session will count as completed.`, { confirmLabel: 'Finish' }))) return;
        W.finish(sid);
        clearLocal();
        go(`summary/${sid}`);
    }

    async function abandon() {
        closeSheet(document.getElementById('menu-sheet'));
        if (!(await confirmAction('Abandon this session? Logged sets are kept, but it will not count for the cycle.', { confirmLabel: 'Abandon' }))) return;
        W.abandon(sid);
        clearLocal();
        go(`summary/${sid}`);
    }

    qs('[data-finish]', main).addEventListener('click', finish);
    qs('[data-abandon]', main).addEventListener('click', abandon);

    // ---------------------------------------------------------------- lifecycle

    const wakeLock = createWakeLock({
        onUnavailable: () => {
            if (storage.get('ls.wakeHintShown', false)) return;
            storage.set('ls.wakeHintShown', true);
            toast('Tip: set Auto-Lock to 5 minutes or Never (Settings → Display & Brightness) while you train, so the screen stays on.', { type: 'warn', timeout: 9000 });
        },
    });
    wakeLock.enable();

    listen(document, 'visibilitychange', () => {
        if (document.visibilityState !== 'visible') return;
        renderClock();
        if (timer.isActive()) {
            if (timer.isDone() && !timer.state.signalled) {
                timer.markSignalled();
                vibrate([220, 120, 220]);
                beepNow();
            }
            tickRest();
        }
    });
    listen(document, 'pointerdown', unlockAudio, { once: true });

    if (timer.restore()) {
        if (timer.isDone()) skipRest();
        else {
            showRest();
            listen(document, 'pointerdown', () => scheduleBeep(timer.state?.endsAt ?? Date.now()), { once: true });
        }
    }

    const clockInterval = setInterval(renderClock, 1000);
    render();

    return () => {
        clearInterval(clockInterval);
        clearInterval(restInterval);
        cancelBeep();
        wakeLock.disable();
        disposers.forEach((d) => d());
        document.documentElement.style.setProperty('--dock-h', '0px');
    };
}
