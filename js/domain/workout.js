/**
 * Workout service: the rolling cycle, session plans (deload, re-entry, sticky swaps),
 * duration estimates, the runner's state, logging, summaries and training statistics.
 * Ported from the Home Workout app's WorkoutService / PlanBuilder / DurationEstimator.
 */
import { CONFIG, PROGRAMS, WARMUP } from '../data/program.js';
import {
    alternativesFor, exercise, grid, isRecovery, MUSCLES, muscleLabel, programTemplates, startLoad, template,
} from '../data/ref.js';
import { data, mutate, nextId } from '../store.js';
import { addDays, daysBetween, dayLabel, durationLabel, localDateOf, today, weekStart } from '../lib/time.js';
import { comparePr, epley, perf, rirUpper, setVolume, suggest } from './progression.js';

const D = CONFIG.duration;
const kgText = (v) => Number(v ?? 0).toFixed(1);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// ------------------------------------------------------------------ basics

export const profile = () => data().profile;
export const program = () => profile()?.program ?? 'full';
export const programLabel = (p) => PROGRAMS[p]?.long ?? p;
export const sessionTitle = (t) => `Session ${t.session_no} · ${t.name}`;

export const inProgress = () => data().sessions.find((s) => s.status === 'in_progress') ?? null;
export const session = (id) => data().sessions.find((s) => s.id === Number(id)) ?? null;

/** Ended sessions, newest first. */
export const ended = () => data().sessions.filter((s) => s.ended_at).sort((a, b) => b.ended_at.localeCompare(a.ended_at) || b.id - a.id);

export const setsOf = (sessionId) => data().sets.filter((s) => s.session_id === sessionId);
const workingOf = (sessionId) => setsOf(sessionId).filter((s) => !s.is_warmup);
const plannedOf = (s) => s.items.reduce((sum, i) => sum + i.planned_sets, 0);

// ------------------------------------------------------------------ rotation

/**
 * Rolling five-session cycle: the session after the last COMPLETED one (either program, so a
 * program switch keeps the place). A strength session abandoned with < 50 % of its sets is
 * suggested again.
 */
export function next(prog = program()) {
    const list = ended();
    const lastCompleted = list.find((s) => s.status === 'completed');
    let number = 1;
    let reason = `Start of ${programLabel(prog)} at Session 1.`;
    if (lastCompleted) {
        const t = template(lastCompleted.code);
        number = (t.session_no % CONFIG.cycleLength) + 1;
        reason = `Next after ${sessionTitle(t)}.`;
    }
    let repeat = false;
    const lastEnded = list[0];
    if (lastEnded && lastEnded.status === 'abandoned') {
        const planned = plannedOf(lastEnded);
        const logged = workingOf(lastEnded.id).length;
        if (planned > 0 && logged / planned < CONFIG.abandonRepeatThreshold) {
            const t = template(lastEnded.code);
            number = t.session_no;
            repeat = true;
            reason = `${sessionTitle(t)} was cut short (${logged} of ${planned} sets) — repeat it.`;
        }
    }
    const t = programTemplates(prog).find((x) => x.session_no === number);
    return { template: t, program: prog, reason, repeat, warning: recentWarning(), lastCompleted };
}

/** Soft warning when a session with working sets ended less than 24 h ago. */
export function recentWarning() {
    const since = Date.now() - CONFIG.softWarningHours * 3600000;
    const recent = ended().find((s) => Date.parse(s.ended_at) > since && workingOf(s.id).length > 0);
    if (!recent) return null;
    const hours = Math.max(1, Math.floor((Date.now() - Date.parse(recent.ended_at)) / 3600000));
    return `Your last session ended about ${plural(hours, 'hour')} ago. Back-to-back days are fine — the cycle alternates lower body, upper body and an easy walking day — but if you are still sore or tired, do the walk day or rest.`;
}

// ------------------------------------------------------------------ re-entry & deload

export function reentryStage(week) {
    for (const [stage, cfg] of Object.entries(CONFIG.reentry.stages)) if (week >= cfg.weeks[0] && week <= cfg.weeks[1]) return Number(stage);
    return null;
}

export function reentryStatus() {
    const from = profile()?.reentry_from;
    if (!from) return null;
    const first = data().sessions
        .filter((s) => s.status === 'completed' && s.ended_at && localDateOf(s.ended_at) >= from)
        .sort((a, b) => a.ended_at.localeCompare(b.ended_at))[0];
    const startDay = first ? localDateOf(first.ended_at) : today();
    const week = Math.floor(Math.max(0, daysBetween(startDay, today())) / 7) + 1;
    const stage = reentryStage(week);
    const cfg = stage ? CONFIG.reentry.stages[stage] : null;
    return {
        from,
        started_on: first ? startDay : null,
        week,
        stage,
        done: stage === null,
        label: stage === null
            ? 'Re-entry finished — full program.'
            : `Re-entry week ${week} of 4 · ${stage === 1 ? 'about half' : 'about three quarters'} of the sets at ${cfg.rir.replace('-', '–')} RIR`,
    };
}

function reentrySets(listed, stage) {
    const cfg = stage ? CONFIG.reentry.stages[stage] : null;
    if (!cfg) return listed;
    const raw = listed * cfg.factor;
    return Math.max(1, cfg.roundDown ? Math.floor(raw + 1e-9) : Math.round(raw));
}

function reentryRir(listed, stage) {
    const band = stage ? CONFIG.reentry.stages[stage]?.rir : null;
    if (!band) return listed;
    return listed && (rirUpper(listed) ?? 0) >= (rirUpper(band) ?? 0) ? listed : band;
}

// ------------------------------------------------------------------ plans

/** Sticky swaps from the most recent completed session of this template. */
export function stickySwaps(t) {
    const last = ended().find((s) => s.code === t.code && s.status === 'completed');
    const map = new Map();
    if (!last) return map;
    for (const it of last.items) if (it.exercise_slug !== it.original_slug) map.set(it.template_item_id, { slug: it.exercise_slug, original: it.original_slug });
    return map;
}

export function buildPlan(t, deload, stage, sticky = new Map()) {
    if (isRecovery(t)) return [];
    const rows = [];
    for (const b of t.blocks) {
        for (const item of b.items) {
            let sets = reentrySets(item.sets, stage);
            if (deload) sets = Math.min(sets, Math.ceil(item.sets / 2));
            const swap = sticky.get(item.id);
            rows.push({
                template_item_id: item.id,
                block_no: b.block_no,
                position: item.position,
                block_type: b.block_type,
                is_finisher: b.is_finisher,
                exercise_slug: swap && swap.original === item.exercise_slug ? swap.slug : item.exercise_slug,
                original_slug: item.exercise_slug,
                planned_sets: sets,
                listed_sets: item.sets,
                rep_min: item.rep_min,
                rep_max: item.rep_max,
                rest_sec: item.rest_sec,
                rir_target: deload ? CONFIG.reentry.deloadRir : reentryRir(item.rir_target, stage),
            });
        }
    }
    return rows;
}

const rampApplies = (row) => !row.is_finisher && row.position === 'X1' && row.block_no === 1;

export function setSeconds(unilateral) {
    return unilateral ? 2 * D.unilateralSideSeconds + D.unilateralSwitchSeconds : D.setSeconds;
}

/** warm-up + ramp sets + Σ blocks (transition + rounds × (set time + rest)). */
export function estimate(blocks, mode) {
    let warmup = D.warmup[mode];
    const transition = D.transition[mode];
    let total = 0;
    const out = blocks.map((b) => {
        let rounds = 0;
        let roundSeconds = 0;
        for (const it of b.items) {
            const st = setSeconds(it.unilateral);
            roundSeconds += st + it.rest;
            rounds = Math.max(rounds, it.sets);
            warmup += (it.ramp || 0) * st;
        }
        const seconds = transition + rounds * roundSeconds;
        total += seconds;
        return { block_no: b.block_no, rounds, round_seconds: roundSeconds, seconds };
    });
    total += warmup;
    return { total_seconds: total, minutes: Math.round(total / 60), warmup_seconds: warmup, exceeds_cap: total > D.hardCapMinutes * 60, blocks: out };
}

const rampCount = (mode) => CONFIG.ramp[mode].length;

/** Preview for Today / Train. */
export function preview(t, deload = false, stage = null) {
    if (isRecovery(t)) {
        const seconds = t.activities.reduce((s, a) => s + a.seconds + (a.rest_sec || 0), 0);
        return { template: t, minutes: Math.round(seconds / 60), sets: 0, muscles: ['abs'], activities: t.activities, blocks: [], exceeds_cap: false, is_recovery: true };
    }
    const rows = buildPlan(t, deload, stage, stickySwaps(t));
    const muscles = new Set();
    const blocks = t.blocks.map((b) => {
        const items = rows.filter((r) => r.block_no === b.block_no).map((r) => {
            const e = exercise(r.exercise_slug);
            muscles.add(e.primary_muscle);
            return {
                name: e.name,
                slug: e.slug,
                muscle: e.primary_muscle,
                position: r.position,
                sets: r.planned_sets,
                listed_sets: r.listed_sets,
                reps: r.rep_min === r.rep_max ? `${r.rep_min}` : `${r.rep_min}–${r.rep_max}`,
                rir: r.rir_target,
                per_side: e.is_unilateral,
                rest_sec: r.rest_sec,
                ramp: rampApplies(r) && !e.is_bodyweight ? rampCount(t.program) : 0,
            };
        });
        return { block_no: b.block_no, label: b.label, is_finisher: b.is_finisher, is_superset: b.items.length > 1, items };
    });
    const est = estimate(blocks.map((b) => ({ block_no: b.block_no, items: b.items.map((i) => ({ unilateral: i.per_side, sets: i.sets, rest: i.rest_sec, ramp: i.ramp })) })), t.program);
    return {
        template: t,
        minutes: est.minutes,
        exceeds_cap: est.exceeds_cap,
        sets: rows.reduce((s, r) => s + r.planned_sets, 0),
        muscles: MUSCLES.filter((m) => muscles.has(m)),
        activities: [],
        blocks,
        is_recovery: false,
    };
}

// ------------------------------------------------------------------ lifecycle

export function start(code, deload = false) {
    const current = inProgress();
    if (current) return { session: current, resumed: true };
    const t = template(code);
    const re = reentryStatus();
    const stage = re && !re.done ? re.stage : null;
    const rows = buildPlan(t, deload, stage, stickySwaps(t));
    const s = mutate((d) => {
        const created = {
            id: nextId('session'),
            code: t.code,
            program: t.program,
            is_deload: Boolean(deload) && !isRecovery(t),
            reentry_week: stage ? re.week : null,
            status: 'in_progress',
            started_at: new Date().toISOString(),
            ended_at: null,
            activities_done: null,
            items: rows.map((r) => ({ id: nextId('item'), ...r })),
        };
        d.sessions.push(created);
        return created;
    });
    return { session: s, resumed: false };
}

export function finish(sessionId, activitiesDone = null) {
    return mutate((d) => {
        const s = d.sessions.find((x) => x.id === sessionId);
        if (!s || s.status !== 'in_progress') return s;
        s.status = 'completed';
        s.ended_at = endTime(s);
        if (activitiesDone !== null) s.activities_done = activitiesDone;
        return s;
    });
}

export function abandon(sessionId) {
    return mutate((d) => {
        const s = d.sessions.find((x) => x.id === sessionId);
        if (!s || s.status !== 'in_progress') return s;
        s.status = 'abandoned';
        s.ended_at = endTime(s);
        return s;
    });
}

/** A session left open for hours ends at its last set (+ a minute), not hours later. */
function endTime(s) {
    const now = Date.now();
    const sets = setsOf(s.id);
    if (sets.length) {
        const last = Math.max(...sets.map((x) => Date.parse(x.logged_at)));
        if (now - last > 90 * 60000) return new Date(last + 60000).toISOString();
    } else if (now - Date.parse(s.started_at) > 3 * 3600000) {
        return new Date(Date.parse(s.started_at) + 30 * 60000).toISOString();
    }
    return new Date(now).toISOString();
}

export function deleteSession(sessionId) {
    mutate((d) => {
        d.sessions = d.sessions.filter((s) => s.id !== sessionId);
        d.sets = d.sets.filter((s) => s.session_id !== sessionId);
    });
}

// ------------------------------------------------------------------ history per exercise

/** Working-set performances of an exercise in ended sessions, newest first. */
export function performances(slug, limit = 3) {
    const out = [];
    for (const s of ended()) {
        const sets = data().sets.filter((x) => x.session_id === s.id && x.exercise_slug === slug && !x.is_warmup)
            .sort((a, b) => a.logged_at.localeCompare(b.logged_at));
        if (!sets.length) continue;
        out.push({ sessionId: s.id, endedAt: s.ended_at, sets: sets.map((x, i) => ({ set_no: i + 1, load_kg: x.load_kg, reps: x.reps, rir: x.rir })) });
        if (out.length >= limit) break;
    }
    return out;
}

// ------------------------------------------------------------------ runner

function itemPayload(s, row, startPct) {
    const e = exercise(row.exercise_slug);
    const original = exercise(row.original_slug);
    const history = performances(e.slug, 3);
    const last = history[0];
    const prefill = Array.from({ length: row.planned_sets }, (_, i) => {
        if (last && last.sets.length) {
            const src = last.sets[i] ?? last.sets[last.sets.length - 1];
            return { load_kg: grid.snapFor(src.load_kg, e.dumbbell_count), reps: src.reps };
        }
        return { load_kg: startLoad(e, startPct), reps: row.rep_min };
    });
    let ramp = [];
    if (rampApplies(row) && !e.is_bodyweight) {
        const work = prefill[0]?.load_kg ?? 0;
        ramp = CONFIG.ramp[s.program]
            .map(([fraction, reps]) => ({ pct: Math.round(fraction * 100), load_kg: grid.snap(work * fraction), reps }))
            .filter((r) => r.load_kg < work);
    }
    const alternatives = alternativesFor(original);
    const swapOptions = alternatives.filter((a) => a.id !== e.id);
    const suggestion = s.is_deload
        ? { type: 'deload', message: 'Deload: about half the sets, leave 4–5 reps in reserve. Keep the load, or drop it 5–15 % if it feels heavy.', notes: [], label: 'Deload', target: prefill[0] ?? { load_kg: 0, reps: row.rep_min }, stall: null }
        : suggest(e, row.rep_min, row.rep_max, history, swapOptions, row.rir_target, startPct);
    return {
        session_exercise_id: row.id,
        block_no: row.block_no,
        position: row.position,
        planned_sets: row.planned_sets,
        rep_min: row.rep_min,
        rep_max: row.rep_max,
        rest_sec: row.rest_sec,
        rir_target: row.rir_target,
        rir_label: row.rir_target ? `${row.rir_target.replace('-', '–')} RIR` : null,
        exercise: e,
        original_exercise: row.exercise_slug !== row.original_slug ? original : null,
        swap_options: swapOptions,
        previous: last ? { date_label: dayLabel(localDateOf(last.endedAt)), sets: last.sets } : null,
        suggestion,
        prefill,
        ramp,
    };
}

/** State in the shape the runner (and plan.js) expect. */
export function runnerState(sessionId) {
    const s = session(sessionId);
    if (!s) return null;
    const t = template(s.code);
    const startPct = profile()?.start_load_pct ?? 100;
    const blockNos = [...new Set(s.items.map((i) => i.block_no))].sort((a, b) => a - b);
    const blocks = blockNos.map((no) => {
        const rows = s.items.filter((i) => i.block_no === no);
        const first = rows[0];
        const tb = t.blocks.find((b) => b.block_no === no);
        const items = rows.map((r) => itemPayload(s, r, startPct));
        return {
            block_no: no,
            label: first.is_finisher ? 'Finisher' : tb?.label ?? `Block ${no}`,
            block_type: first.block_type,
            is_finisher: first.is_finisher,
            is_superset: items.length > 1,
            rounds: Math.max(...items.map((i) => i.planned_sets)),
            rest_range: CONFIG.rest[first.block_type === 'compound' ? 'compound' : 'isolation'],
            items,
        };
    });
    const est = estimate(blocks.map((b) => ({ block_no: b.block_no, items: b.items.map((i) => ({ unilateral: i.exercise.is_unilateral, sets: i.planned_sets, rest: i.rest_sec, ramp: i.ramp.length })) })), s.program);
    return {
        session: { id: s.id, started_at: s.started_at, title: sessionTitle(t), program: s.program, is_deload: s.is_deload, reentry_week: s.reentry_week },
        blocks,
        sets: setsOf(s.id),
        estimate: est,
        warmup: { general_seconds: D.warmup[s.program], checklist: WARMUP[s.program] },
        config: { load: CONFIG.load, reps: CONFIG.reps, rir: CONFIG.rir, set_seconds: D.setSeconds, unilateral_set_seconds: setSeconds(true) },
    };
}

/** Save a set; returns PR info for working sets. */
export function logSet(sessionId, payload) {
    const s = session(sessionId);
    if (!s || s.status !== 'in_progress') throw new Error('This session is no longer in progress.');
    const row = s.items.find((i) => i.id === payload.session_exercise_id);
    if (!row) throw new Error('Unknown exercise for this session.');
    const e = exercise(row.exercise_slug);
    const set = {
        client_uuid: payload.client_uuid,
        session_id: sessionId,
        session_exercise_id: row.id,
        exercise_slug: e.slug,
        is_warmup: Boolean(payload.is_warmup),
        load_kg: e.is_bodyweight ? 0 : grid.snap(payload.load_kg),
        reps: Math.min(CONFIG.reps.max, Math.max(CONFIG.reps.min, Math.round(payload.reps))),
        rir: payload.is_warmup ? null : payload.rir,
        logged_at: payload.logged_at ?? new Date().toISOString(),
    };
    let pr = { any: false };
    if (!set.is_warmup) {
        const prior = data().sets.filter((x) => x.exercise_slug === e.slug && !x.is_warmup && x.logged_at < set.logged_at);
        pr = comparePr(set.load_kg, set.reps, prior);
    }
    mutate((d) => {
        if (!d.sets.some((x) => x.client_uuid === set.client_uuid)) d.sets.push(set);
    });
    return { set, pr };
}

export function deleteSet(clientUuid) {
    mutate((d) => {
        d.sets = d.sets.filter((x) => x.client_uuid !== clientUuid);
    });
}

/** Swap a slot's exercise (only before its first working set). Returns the new item payload. */
export function swap(sessionId, seId, exerciseId) {
    const s = session(sessionId);
    const row = s?.items.find((i) => i.id === seId);
    if (!row) throw new Error('Unknown exercise for this session.');
    if (workingOf(sessionId).some((x) => x.session_exercise_id === seId)) throw new Error('Sets are already logged for this exercise.');
    const original = exercise(row.original_slug);
    const option = alternativesFor(original).find((a) => a.id === exerciseId);
    if (!option) throw new Error('That exercise is not an option for this slot.');
    mutate((d) => {
        const r = d.sessions.find((x) => x.id === sessionId).items.find((i) => i.id === seId);
        r.exercise_slug = option.slug;
        d.sets = d.sets.filter((x) => !(x.session_exercise_id === seId && x.is_warmup));
    });
    return itemPayload(session(sessionId), session(sessionId).items.find((i) => i.id === seId), profile()?.start_load_pct ?? 100);
}

// ------------------------------------------------------------------ summary & history

/** Per exercise, the best record set in a session against everything before it. */
export function sessionRecords(s) {
    const records = new Map();
    const sets = workingOf(s.id).sort((a, b) => a.logged_at.localeCompare(b.logged_at));
    for (const set of sets) {
        const prior = data().sets.filter((x) => x.exercise_slug === set.exercise_slug && !x.is_warmup && x.logged_at < set.logged_at);
        const pr = comparePr(set.load_kg, set.reps, prior);
        if (!pr.any) continue;
        const e = exercise(set.exercise_slug);
        const text = pr.e1rm
            ? `Best est. 1RM ${kgText(pr.e1rm_value)} kg (was ${kgText(pr.previous_e1rm)})`
            : `${set.reps} reps at ${e.is_bodyweight ? 'bodyweight' : `${kgText(set.load_kg)} kg`} (was ${pr.previous_reps})`;
        const current = records.get(e.slug);
        if (!current || (pr.e1rm && (!current.e1rm || pr.e1rm_value > current.value)) || (!pr.e1rm && !current.e1rm)) {
            records.set(e.slug, { exercise: e.name, text, e1rm: pr.e1rm, value: pr.e1rm_value });
        }
    }
    return [...records.values()];
}

export function summary(sessionId) {
    const s = session(sessionId);
    if (!s) return null;
    const t = template(s.code);
    const sets = setsOf(s.id);
    const working = sets.filter((x) => !x.is_warmup);
    let volume = 0;
    const byItem = s.items.map((it) => {
        const e = exercise(it.exercise_slug);
        const itemSets = working.filter((x) => x.session_exercise_id === it.id).sort((a, b) => a.logged_at.localeCompare(b.logged_at));
        for (const x of itemSets) volume += setVolume(x.load_kg, x.reps, e.dumbbell_count, e.is_unilateral);
        return { name: e.name, is_unilateral: e.is_unilateral, is_bodyweight: e.is_bodyweight, sets: itemSets };
    }).filter((x) => x.sets.length);
    const seconds = s.ended_at ? (Date.parse(s.ended_at) - Date.parse(s.started_at)) / 1000 : null;
    return {
        session: s,
        template: t,
        is_recovery: isRecovery(t),
        duration_label: durationLabel(seconds) ?? '—',
        hard_sets: working.length,
        planned_sets: plannedOf(s),
        warmup_sets: sets.length - working.length,
        volume_kg: Math.round(volume),
        prs: sessionRecords(s),
        exercises: byItem,
        activities_done: s.activities_done ?? 0,
        activities_total: t.activities?.length ?? 0,
    };
}

export function history(limit = 20) {
    return data().sessions.slice().sort((a, b) => b.started_at.localeCompare(a.started_at)).slice(0, limit).map((s) => {
        const t = template(s.code);
        const seconds = s.ended_at ? (Date.parse(s.ended_at) - Date.parse(s.started_at)) / 1000 : null;
        return { session: s, template: t, working_sets: workingOf(s.id).length, duration: durationLabel(seconds), date: dayLabel(localDateOf(s.started_at)) };
    });
}

/**
 * Optional deload: estimated 1RM fell two sessions in a row on ≥ 3 exercises trained in the
 * last 28 days. Not repeated once a deload session was completed after the evidence.
 */
export function deloadCheck() {
    const cfg = CONFIG.deload;
    const since = new Date(Date.now() - cfg.recentDays * 86400000).toISOString();
    const qualifying = new Set(ended().filter((s) => s.status === 'completed' && !s.is_deload && s.ended_at >= since).map((s) => s.id));
    const slugs = [...new Set(data().sets.filter((x) => !x.is_warmup && qualifying.has(x.session_id)).map((x) => x.exercise_slug))];
    const needed = cfg.consecutiveDecreases + 1;
    const declining = [];
    let latest = null;
    for (const slug of slugs) {
        const ps = performances(slug, needed);
        if (ps.length < needed || ps[0].endedAt < since) continue;
        const values = ps.map((p) => perf.bestE1rm(p));
        if (values.some((v) => v === null)) continue;
        let decreasing = true;
        for (let i = 0; i < needed - 1; i++) if (!(values[i] < values[i + 1])) decreasing = false;
        if (decreasing) {
            declining.push(slug);
            if (!latest || ps[0].endedAt > latest) latest = ps[0].endedAt;
        }
    }
    if (latest && ended().some((s) => s.status === 'completed' && s.is_deload && s.ended_at >= latest)) declining.length = 0;
    const suggested = declining.length >= cfg.minExercises;
    const names = suggested ? declining.map((s) => exercise(s).name).sort() : [];
    return {
        suggested,
        exercises: names,
        message: suggested ? `Estimated strength has dipped two sessions in a row on ${names.length} exercises. That is common in a calorie deficit — an optional deload session (same exercises, half the sets, same load) helps you recover. Check sleep and protein too.` : null,
    };
}

// ------------------------------------------------------------------ statistics

/** Working sets per primary muscle in the last `days` days (warm-ups never count). */
export function hardSetsByMuscle(days = CONFIG.volume.rollingDays) {
    const since = new Date(Date.now() - days * 86400000).toISOString();
    const counts = new Map();
    for (const x of data().sets) {
        if (x.is_warmup || x.logged_at < since) continue;
        const m = exercise(x.exercise_slug)?.primary_muscle;
        if (m) counts.set(m, (counts.get(m) || 0) + 1);
    }
    return MUSCLES.map((m) => ({ muscle: m, label: muscleLabel(m), sets: counts.get(m) || 0 }));
}

/** Best estimated 1RM per session for the exercises that were trained the most. */
export function e1rmSeries(maxSeries = 6) {
    const bySlug = new Map();
    for (const s of ended().slice().reverse()) {
        const sets = workingOf(s.id);
        const best = new Map();
        for (const x of sets) {
            const v = epley(x.load_kg, x.reps);
            if (v === null) continue;
            best.set(x.exercise_slug, Math.max(best.get(x.exercise_slug) ?? 0, v));
        }
        for (const [slug, v] of best) {
            if (!bySlug.has(slug)) bySlug.set(slug, []);
            bySlug.get(slug).push({ date: localDateOf(s.ended_at), value: Math.round(v * 10) / 10 });
        }
    }
    return [...bySlug.entries()]
        .map(([slug, points]) => ({ slug, name: exercise(slug)?.name ?? slug, points }))
        .sort((a, b) => b.points.length - a.points.length)
        .slice(0, maxSeries);
}

/** Completed sessions per week (Monday start), oldest first. */
export function sessionsPerWeek(weeks = 12) {
    const start = addDays(weekStart(), -7 * (weeks - 1));
    const rows = Array.from({ length: weeks }, (_, i) => ({ week: addDays(start, i * 7), count: 0 }));
    for (const s of data().sessions) {
        if (s.status !== 'completed') continue;
        const w = weekStart(localDateOf(s.ended_at));
        const row = rows.find((r) => r.week === w);
        if (row) row.count++;
    }
    return rows;
}
