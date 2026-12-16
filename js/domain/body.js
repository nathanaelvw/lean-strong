/**
 * Body weight, measurements and walks.
 * Weight trend coaching (ported from WeightTrendService): 7-day trailing average; the rate is
 * (MA now − MA 21 days ago) ÷ MA then ÷ 3 weeks. Fat-loss target −0.5 to −1.0 % per week.
 * Waist and hips over the same window tell fat loss from water/muscle changes.
 */
import { CONFIG } from '../data/program.js';
import { data, mutate, nextId } from '../store.js';
import { addDays, daysBetween, today, weekStart } from '../lib/time.js';

const T = { maDays: 7, windowDays: 21, loseMin: 0.5, loseMax: 1.0, loseFlat: 0.1, adjustMin: 150, adjustMax: 200, waistSignal: 1.0, recompBand: 0.25 };

const r2 = (v) => Math.round(v * 100) / 100;
const f2 = (v) => v.toFixed(2);

export const bodyRows = () => data().body;

/** Save today's (or a date's) weigh-in / measurements; empty fields keep their value. */
export function saveBody(date, { weight_kg = null, waist_cm = null, hips_cm = null }) {
    mutate((d) => {
        let row = d.body.find((b) => b.date === date);
        if (!row) {
            row = { date, weight_kg: null, waist_cm: null, hips_cm: null };
            d.body.push(row);
            d.body.sort((a, b) => a.date.localeCompare(b.date));
        }
        if (weight_kg !== null) row.weight_kg = weight_kg;
        if (waist_cm !== null) row.waist_cm = waist_cm;
        if (hips_cm !== null) row.hips_cm = hips_cm;
    });
}

export function deleteBody(date) {
    mutate((d) => {
        d.body = d.body.filter((b) => b.date !== date);
    });
}

const weights = () => bodyRows().filter((b) => b.weight_kg);

export function averageOn(entries, date) {
    const from = addDays(date, -(T.maDays - 1));
    const inWindow = entries.filter((e) => e.date >= from && e.date <= date);
    return inWindow.length ? inWindow.reduce((s, e) => s + e.weight_kg, 0) / inWindow.length : null;
}

export const withAverage = () => {
    const entries = weights();
    return entries.map((e) => ({ date: e.date, weight: e.weight_kg, ma: r2(averageOn(entries, e.date) ?? e.weight_kg) }));
};

export function coaching(goal = data().profile?.goal ?? 'lose') {
    const sorted = weights();
    const losing = goal === 'lose';
    if (!sorted.length) {
        return { status: 'insufficient', message: 'Weigh in 3–4 times a week under the same conditions (after waking, after the toilet, before eating). Trend coaching starts after about 3 weeks.', target: null, rate: null, kgPerWeek: null, waist: null };
    }
    const latest = sorted[sorted.length - 1].date;
    const then = addDays(latest, -T.windowDays);
    const maNow = averageOn(sorted, latest);
    const maThen = averageOn(sorted, then);
    const target = losing
        ? `Target: −${f2(r2((maNow * T.loseMin) / 100))}–${f2(r2((maNow * T.loseMax) / 100))} kg/week (0.5–1 % of body weight).`
        : `Target: weight about steady (within ±${T.recompBand} %/week) while strength goes up and the waist comes down.`;
    if (maThen === null) {
        const left = Math.max(1, T.windowDays - daysBetween(sorted[0].date, latest));
        return { status: 'insufficient', message: `Keep logging — trend coaching needs about 3 weeks of data (${left} more day${left === 1 ? '' : 's'}).`, target, rate: null, kgPerWeek: null, maNow: r2(maNow), waist: waistSignal(latest, then, null, goal) };
    }
    const weeks = T.windowDays / 7;
    const rate = ((maNow - maThen) / maThen) * 100 / weeks;
    const kgPerWeek = (maNow - maThen) / weeks;
    const adjust = `${T.adjustMin}–${T.adjustMax} kcal`;
    let status;
    let message;
    if (losing) {
        if (-rate > T.loseMax) [status, message] = ['too_fast', `You’re losing ${f2(-rate)} %/week — faster than the 0.5–1 % target. Eat about ${adjust} more per day to protect muscle, energy and your cycle.`];
        else if (-rate >= T.loseMin) [status, message] = ['on_track', `You’re losing ${f2(-rate)} %/week — right in the 0.5–1 % target. Keep going.`];
        else if (-rate > T.loseFlat) [status, message] = ['slow', `You’re losing ${f2(-rate)} %/week — a little under the 0.5 % target. Hold steady another week before changing anything (water and the menstrual cycle can mask fat loss).`];
        else [status, message] = ['stalled', `Weight has been about flat (${f2(rate)} %/week) for 3+ weeks. Eat about ${adjust} less per day, or add a daily 20–30 min walk.`];
    } else if (Math.abs(rate) <= T.recompBand) {
        [status, message] = ['on_track', `Weight is steady (${f2(rate)} %/week) — as planned for a recomp. Judge progress by strength and the tape measure.`];
    } else if (rate > 0) {
        [status, message] = ['too_fast', `Weight is rising ${f2(rate)} %/week. If the waist is rising too, eat about ${adjust} less per day.`];
    } else {
        [status, message] = ['slow', `Weight is dropping ${f2(-rate)} %/week. Fine if you want to lose a little; otherwise eat about ${adjust} more per day.`];
    }
    return { status, message, target, rate: r2(rate), kgPerWeek: r2(kgPerWeek), maNow: r2(maNow), maThen: r2(maThen), waist: waistSignal(latest, then, rate, goal) };
}

function waistSignal(latest, then, rate) {
    const withWaist = bodyRows().filter((b) => b.waist_cm);
    const now = [...withWaist].reverse().find((b) => b.date >= addDays(latest, -7));
    const start = withWaist.filter((b) => Math.abs(daysBetween(then, b.date)) <= 7)
        .sort((a, b) => Math.abs(daysBetween(then, a.date)) - Math.abs(daysBetween(then, b.date)))[0];
    if (!now || !start || now.date === start.date) {
        return { status: 'unknown', change: null, message: 'Measure your waist weekly (at the navel, relaxed, same time of day) — it shows fat loss even when the scale is stuck.' };
    }
    const change = Math.round((now.waist_cm - start.waist_cm) * 10) / 10;
    const sign = change > 0 ? '+' : '';
    if (change <= -T.waistSignal) return { status: 'lean_signal', change, message: `Waist ${change} cm over the same period — that is fat coming off.` };
    if (rate !== null && Math.abs(rate) <= T.loseFlat && change < 0) return { status: 'lean_signal', change, message: `Waist ${change} cm while weight holds — classic recomposition: losing fat, keeping or building muscle.` };
    if (rate !== null && rate < -T.loseFlat && change < 0.5) return { status: 'neutral', change, message: `Waist about steady (${sign}${change} cm) while weight drops — keep protein high and keep lifting so the loss is fat, not muscle.` };
    return { status: 'neutral', change, message: `Waist changed ${sign}${change} cm over the same period.` };
}

// ------------------------------------------------------------------ walks & activity

export function logWalk(date, minutes, steps = null, source = 'manual') {
    mutate((d) => {
        d.walks.push({ id: nextId('walk'), date, minutes: Math.round(minutes), steps: steps ? Math.round(steps) : null, source });
    });
}

export function deleteWalk(id) {
    mutate((d) => {
        d.walks = d.walks.filter((w) => w.id !== id);
    });
}

export const walksOn = (date) => data().walks.filter((w) => w.date === date);

export function walkMinutesWeek(date = today()) {
    const start = weekStart(date);
    const end = addDays(start, 6);
    return data().walks.filter((w) => w.date >= start && w.date <= end).reduce((s, w) => s + w.minutes, 0);
}

/** Steps of a day: the highest total entered that day (entries are running daily totals). */
export function stepsOn(date = today()) {
    return walksOn(date).reduce((s, w) => Math.max(s, w.steps || 0), 0);
}

/** Walking minutes per week (Monday start), oldest first. */
export function walkWeeks(weeks = 12) {
    const start = addDays(weekStart(), -7 * (weeks - 1));
    return Array.from({ length: weeks }, (_, i) => {
        const w = addDays(start, i * 7);
        return { week: w, minutes: walkMinutesWeek(w) };
    });
}

export const WALK_GOAL = CONFIG.walkWeeklyMinutes;
