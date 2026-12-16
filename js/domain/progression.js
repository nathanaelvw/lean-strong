/**
 * Coaching rules, ported from the Home Workout app (ProgressionEngine, Performance, PrRules):
 * double progression on the dumbbell grid with the light-load, ceiling, bodyweight and
 * stall rules. Suggestions are shown as a "Beat it" target; the load is never raised
 * automatically. Pure module (no DOM, no storage).
 */
import { CONFIG } from '../data/program.js';
import { grid, startLoad } from '../data/ref.js';

const P = CONFIG.progression;
const kgText = (v) => Number(v ?? 0).toFixed(1);

/** Estimated one-rep max (Epley) for 1–12 reps and a non-zero load. */
export function epley(load, reps, maxReps = CONFIG.deload.epleyMaxReps) {
    if (!(load > 0) || reps < 1 || reps > maxReps) return null;
    return load * (1 + reps / 30);
}

/** One exercise's working sets in one session: { sessionId, endedAt, sets: [{load_kg, reps, rir}] }. */
export const perf = {
    topLoad: (p) => p.sets.reduce((m, s) => Math.max(m, s.load_kg), 0),
    setsAt: (p, load) => p.sets.filter((s) => Math.abs(s.load_kg - load) < 0.01),
    bestRepsAt: (p, load) => perf.setsAt(p, load).reduce((m, s) => Math.max(m, s.reps), 0),
    avgRepsAt(p, load) {
        const r = perf.setsAt(p, load).map((s) => s.reps);
        return r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0;
    },
    bestE1rm(p) {
        const v = p.sets.map((s) => epley(s.load_kg, s.reps)).filter((x) => x !== null);
        return v.length ? Math.max(...v) : null;
    },
    /** True when a beats b in load, then best reps, then average reps at the top load. */
    beats(a, b) {
        const ka = [perf.topLoad(a), perf.bestRepsAt(a, perf.topLoad(a)), Math.round(perf.avgRepsAt(a, perf.topLoad(a)) * 1000) / 1000];
        const kb = [perf.topLoad(b), perf.bestRepsAt(b, perf.topLoad(b)), Math.round(perf.avgRepsAt(b, perf.topLoad(b)) * 1000) / 1000];
        if (ka[0] !== kb[0]) return ka[0] > kb[0];
        if (ka[1] !== kb[1]) return ka[1] > kb[1];
        return ka[2] > kb[2];
    },
};

/** Upper bound of a target RIR string ('1-2' → 2, '2' → 2). */
export function rirUpper(target) {
    if (!target) return null;
    const m = /^([0-5])(?:-([0-5]))?$/.exec(target);
    return m ? Number(m[2] ?? m[1]) : null;
}

export function isStalled(history) {
    const n = P.stallSessions;
    if (history.length < n) return false;
    const window = history.slice(0, n).reverse();
    return !window.slice(1).some((p) => perf.beats(p, window[0]));
}

export function stallReducedLoad(load) {
    if (!(load > 0)) return null;
    let reduced = grid.snap(load * (1 - P.stallReductionPct / 100));
    if (reduced >= load) reduced = grid.previous(load);
    return reduced;
}

function stall(ex, history, alternatives) {
    if (!isStalled(history)) return null;
    const load = perf.topLoad(history[0]);
    const reduced = ex.is_bodyweight ? null : stallReducedLoad(load);
    const options = [];
    if (alternatives.length) options.push(`swap to a variation (${alternatives.map((a) => a.name).join(' or ')})`);
    if (reduced !== null) options.push(`drop 10 % to ${kgText(reduced)} kg and rebuild`);
    return { message: `No progress in load or reps over the last 3 sessions. Options: ${options.join(', or ')}.`, reduced_load_kg: reduced, alternatives };
}

const result = (type, message, load, reps, label, notes = [], stallInfo = null) => ({
    type, message, notes, label, target: { load_kg: load, reps: Math.max(1, reps) }, stall: stallInfo,
});

const allAtLeast = (sets, reps) => sets.length > 0 && sets.every((s) => s.reps >= reps);
const bestReps = (sets) => sets.reduce((m, s) => Math.max(m, s.reps), 0);

/**
 * @param history newest first
 */
export function suggest(ex, repMin, repMax, history, alternatives = [], rirTarget = null, startPct = 100) {
    const last = history[0];
    const topRir = rirUpper(rirTarget) ?? P.topRirMax;
    const rirLabel = rirTarget ? rirTarget.replace('-', '–') : '1–3';

    if (!last || last.sets.length === 0) {
        const start = startLoad(ex, startPct);
        const what = ex.is_bodyweight
            ? `First time: do ${repMin}–${repMax} reps with good form, stopping ${rirLabel} reps short of failure.`
            : `First time: start light and find a weight you can lift for ${repMin}–${repMax} reps, stopping ${rirLabel} reps short of failure. If it feels too easy, go up a step next set.`;
        return result('first_time', what, start, repMin, 'Start here');
    }

    const load = perf.topLoad(last);
    const sets = last.sets;
    const allAtTop = allAtLeast(sets, repMax);
    const allRirOk = sets.every((s) => s.rir !== null && s.rir !== undefined && s.rir <= topRir);

    if (allAtTop && allRirOk) {
        if (ex.is_bodyweight) {
            return result('bodyweight_top', `Every set reached ${repMax}. Bodyweight progression:`, 0, bestReps(sets) + 1, 'Add a rep', [
                'Slower tempo: 3 s down, 1 s pause, 1 s up (3-1-1)',
                'Paused reps at the hardest point',
                'Extra reps beyond the range',
                'Harder variation via Swap',
            ]);
        }
        if (load >= grid.max) {
            return result('ceiling', `You are at the heaviest dumbbell (${kgText(load)} kg) and at the top of the range. Keep progressing with:`, load, bestReps(sets) + 1, 'Add a rep',
                ['Slower tempo (3-1-1)', 'Paused reps', 'Extra reps beyond the range', 'Single-arm / single-leg variation']);
        }
        const next = grid.next(load);
        const jump = next !== null && load > 0 ? ((next - load) / load) * 100 : null;
        if (jump !== null && jump > P.lightLoadJumpPct) {
            const extendedTop = repMax + P.lightLoadExtraReps;
            const pct = Math.round(jump);
            if (allAtLeast(sets, extendedTop)) {
                return result('light_load_ready', `You built every set to ${extendedTop} reps. Move up to ${kgText(next)} kg (+${pct} %) when it feels right.`, next ?? load, repMin, 'Ready to move up',
                    [`Expect fewer reps at the new load — aim for ${repMin}+`]);
            }
            return result('light_load_reps', `The next dumbbell (${kgText(next)} kg) is a +${pct} % jump. Stay at ${kgText(load)} kg and build reps first:`, load, Math.min(bestReps(sets) + 1, extendedTop), 'Add a rep',
                [`Increase reps up to ${extendedTop} (top of range + 2)`, 'Slower lowering: 3 seconds down', 'Paused reps'], stall(ex, history, alternatives));
        }
        return result('increase_load', `Every set hit ${repMax} reps at RIR ≤ ${topRir}. Move up to ${kgText(next)} kg and aim for ${repMin}+ reps.`, next ?? load, repMin, 'Move up');
    }

    if (allAtTop) {
        return result('top_high_rir',
            `Every set reached ${repMax}, but with more than ${topRir} reps in reserve. Take each set to ${rirTarget ? rirLabel : '1–2'} RIR; the load steps up once every set hits ${repMax} at RIR ≤ ${topRir}.`,
            load, repMax, 'Push closer to failure', [], stall(ex, history, alternatives));
    }

    const atLoad = perf.setsAt(last, load);
    const target = atLoad.find((s) => s.reps < repMax) ?? atLoad[0];
    return result('beat_last', 'Beat last session by +1 rep on at least one set.', load, Math.min(target.reps + 1, repMax), 'Beat it', [], stall(ex, history, alternatives));
}

/** Personal records against earlier working sets of the same exercise (needs prior history). */
export function comparePr(load, reps, prior) {
    const e1rm = epley(load, reps);
    const priorE = prior.map((p) => epley(p.load_kg, p.reps)).filter((v) => v !== null);
    const previousE1rm = priorE.length ? Math.max(...priorE) : null;
    const isE1rm = e1rm !== null && previousE1rm !== null && e1rm > previousE1rm + 1e-9;
    const atLoad = prior.filter((p) => Math.abs(p.load_kg - load) < 0.01).map((p) => p.reps);
    const previousReps = atLoad.length ? Math.max(...atLoad) : null;
    const isReps = previousReps !== null && reps > previousReps;
    return {
        any: isE1rm || isReps,
        e1rm: isE1rm,
        e1rm_value: e1rm !== null ? Math.round(e1rm * 10) / 10 : null,
        previous_e1rm: previousE1rm !== null ? Math.round(previousE1rm * 10) / 10 : null,
        reps_at_load: isReps,
        previous_reps: previousReps,
    };
}

/** Volume load of one set (load per dumbbell × reps × dumbbells × sides). */
export const setVolume = (load, reps, dumbbellCount, unilateral) => load * reps * dumbbellCount * (unilateral ? 2 : 1);
