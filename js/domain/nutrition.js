/**
 * Nutrition: calorie and macro targets (Mifflin-St Jeor), the food log, and the three
 * Indonesian sample days scaled to the target. Ported from the Home Workout app.
 *
 *   BMR    = 10·kg + 6.25·cm − 5·age + (5 male | −161 female)
 *   TDEE   = BMR × activity factor
 *   Target = TDEE − deficit (fat loss) or TDEE (recomp), never below 1,200 kcal (female floor)
 *   Protein = g/kg × kg; Fat = 25 % of target; Carbs = the rest
 */
import { foodById, MEAL_SLOTS, mealPlans, nutrientsFor } from '../data/ref.js';
import { data, mutate } from '../store.js';
import { hhmm, today } from '../lib/time.js';
import { uuid } from '../lib/uuid.js';

export const N = {
    activityFactors: [
        [1.2, 'Mostly sitting (1.2)'],
        [1.375, 'Lightly active (1.375)'],
        [1.55, 'Moderately active (1.55)'],
        [1.725, 'Very active (1.725)'],
    ],
    defaultActivity: 1.375,
    defaultDeficit: 400,
    deficitMin: 200,
    deficitMax: 600,
    proteinPerKg: 1.8,
    proteinMin: 1.6,
    proteinMax: 2.2,
    fatPct: 0.25,
    floor: { female: 1200, male: 1500 },
    fibreMin: 25,
    mealsPerDay: 4,
    satFatPct: 0.1,
    addedSugarPct: 0.1,
    whey: { name: 'Whey protein', kcal: 120, protein: 24, carbs: 3, fat: 1.5 },
};

export const GOALS = {
    lose: { label: 'Lose fat', short: 'Fat loss' },
    recomp: { label: 'Tone up at maintenance', short: 'Recomp' },
};

/** The weight the targets use: the latest weigh-in, else the profile weight. */
export function currentWeight() {
    const body = data().body.filter((b) => b.weight_kg);
    return body.length ? body[body.length - 1].weight_kg : data().profile?.weight_kg ?? 60;
}

export function targets(p = data().profile) {
    const weight = currentWeight();
    const sex = p.sex === 'male' ? 'male' : 'female';
    const bmr = 10 * weight + 6.25 * p.height_cm - 5 * p.age + (sex === 'male' ? 5 : -161);
    const tdee = bmr * p.activity_factor;
    const deficit = p.goal === 'lose' ? p.deficit_kcal ?? N.defaultDeficit : 0;
    const floor = N.floor[sex];
    let target = tdee - deficit;
    const floorApplied = target < floor;
    target = Math.max(target, floor);
    const perKg = p.protein_per_kg ?? N.proteinPerKg;
    const protein = perKg * weight;
    const fat = (N.fatPct * target) / 9;
    const carbs = Math.max(0, (target - protein * 4 - fat * 9) / 4);
    return {
        weight, sex, bmr, tdee, deficit, floor, floor_applied: floorApplied,
        kcal: Math.round(target),
        protein: Math.round(protein),
        fat: Math.round(fat),
        carbs: Math.round(carbs),
        protein_per_kg: perKg,
        protein_range: [Math.round(N.proteinMin * weight), Math.round(N.proteinMax * weight)],
        sat_fat_max: Math.round((N.satFatPct * target) / 9),
        fibre_min: N.fibreMin,
        added_sugar_max: Math.round((N.addedSugarPct * target) / 4),
        protein_per_meal: Math.round(protein / N.mealsPerDay),
    };
}

// ------------------------------------------------------------------ food log

export const slotLabel = (slot) => MEAL_SLOTS.find((s) => s.value === slot)?.label ?? slot;

/** Default meal for the time of day. */
export function slotForNow() {
    const now = hhmm();
    let slot = 'snack';
    for (const s of MEAL_SLOTS) if (now >= s.start) slot = s.value;
    return slot;
}

export const entriesOn = (date) => data().food.filter((f) => f.date === date).sort((a, b) => a.logged_at.localeCompare(b.logged_at));

export function totals(entries) {
    const t = { kcal: 0, protein: 0, carbs: 0, fat: 0, sat_fat: 0, fibre: 0 };
    for (const e of entries) for (const k of Object.keys(t)) t[k] += e[k] || 0;
    return t;
}

const round1 = (v) => Math.round(v * 10) / 10;

export function logFood(f, grams, slot, date = today()) {
    const n = nutrientsFor(f, grams);
    return mutate((d) => {
        const entry = {
            uuid: uuid(), date, slot, kind: 'food', food_slug: f.slug, category: f.category, name: f.name, basis: 'g', quantity: grams,
            kcal: Math.round(n.kcal), protein: round1(n.protein), carbs: round1(n.carbs), fat: round1(n.fat), sat_fat: round1(n.sat_fat), fibre: round1(n.fibre),
            logged_at: new Date().toISOString(),
        };
        d.food.push(entry);
        return entry;
    });
}

export function logQuick({ name, kcal, protein = 0, carbs = 0, fat = 0 }, slot, date = today()) {
    return mutate((d) => {
        const entry = {
            uuid: uuid(), date, slot, kind: 'quick', food_slug: null, name: name || 'Quick entry', basis: 'serve', quantity: 1,
            kcal: Math.round(kcal), protein: round1(protein), carbs: round1(carbs), fat: round1(fat), sat_fat: 0, fibre: 0,
            logged_at: new Date().toISOString(),
        };
        d.food.push(entry);
        return entry;
    });
}

export function logWhey(slot = slotForNow(), date = today()) {
    const w = N.whey;
    return mutate((d) => {
        const entry = {
            uuid: uuid(), date, slot, kind: 'whey', food_slug: null, name: w.name, basis: 'serve', quantity: 1,
            kcal: w.kcal, protein: w.protein, carbs: w.carbs, fat: w.fat, sat_fat: 0.5, fibre: 0, logged_at: new Date().toISOString(),
        };
        d.food.push(entry);
        return entry;
    });
}

export function deleteFood(id) {
    mutate((d) => {
        d.food = d.food.filter((f) => f.uuid !== id);
    });
}

/** Copy a meal (or the whole day when slot is null) from one date to another. */
export function copyMeal(fromDate, toDate, slot = null) {
    const source = entriesOn(fromDate).filter((e) => !slot || e.slot === slot);
    mutate((d) => {
        for (const e of source) d.food.push({ ...e, uuid: uuid(), date: toDate, logged_at: new Date().toISOString() });
    });
    return source.length;
}

/** Recently logged reference foods (most recent first, distinct). */
export function recentFoods(limit = 10) {
    const seen = new Set();
    const out = [];
    for (const e of data().food.slice().sort((a, b) => b.logged_at.localeCompare(a.logged_at))) {
        if (e.kind !== 'food' || seen.has(e.food_slug)) continue;
        seen.add(e.food_slug);
        out.push({ slug: e.food_slug, grams: e.quantity });
        if (out.length >= limit) break;
    }
    return out;
}

const variants = [['taoge', 'tauge'], ['toge', 'tauge'], ['telor', 'telur'], ['sardin', 'sarden'], ['tempeh', 'tempe']];
export const searchKey = (text) => variants.reduce((s, [a, b]) => s.replaceAll(a, b), String(text ?? '').trim().toLowerCase());

/** "150 g · 1½ × 1 centong" */
export function amountLabel(grams, measure, measureG) {
    let label = `${fraction(grams)} g`;
    if (measure && measureG > 0) {
        const ratio = grams / measureG;
        const quarters = Math.round(ratio * 4) / 4;
        if (quarters > 0 && Math.abs(ratio - quarters) < 0.03) label += ` · ${quarters === 1 ? measure : `${fraction(quarters)} × ${measure}`}`;
    }
    return label;
}

export function fraction(v) {
    const whole = Math.floor(v);
    const rest = Math.round((v - whole) * 4) / 4;
    const map = { 0.25: '¼', 0.5: '½', 0.75: '¾' };
    if (map[rest]) return `${whole || ''}${map[rest]}`;
    return String(Math.round(v * 10) / 10);
}

export function stepGrams(q, direction) {
    const step = q < 50 || (q === 50 && direction < 0) ? 5 : q < 300 || (q === 300 && direction < 0) ? 10 : 25;
    const next = Math.round((q + direction * step) / step) * step;
    return Math.min(3000, Math.max(5, next));
}

// ------------------------------------------------------------------ sample days

/**
 * Scale a sample day to the calorie target: carb-base foods (rice, oats, sweet potato,
 * banana) ×0.5–2.0 in 5 g steps; for low targets the other foods except vegetables also
 * shrink (×0.5–1.0). Totals are checked against ±5 %.
 */
export function scaleDay(plan, targetKcal) {
    const items = plan.ideas.flatMap((i) => i.items);
    const f = (id) => foodById(id);
    const kcal = (it) => nutrientsFor(f(it.food_id), it.grams).kcal;
    const isVeg = (it) => f(it.food_id).category === 'vegetable';
    const isCarb = (it) => f(it.food_id).is_carb_base;
    const fixed = items.filter((i) => !isCarb(i)).reduce((s, i) => s + kcal(i), 0);
    const carb = items.filter(isCarb).reduce((s, i) => s + kcal(i), 0);
    const veg = items.filter((i) => !isCarb(i) && isVeg(i)).reduce((s, i) => s + kcal(i), 0);
    const other = fixed - veg;
    const raw = carb > 0 ? (targetKcal - fixed) / carb : 1;
    const factor = Math.min(2, Math.max(0.5, raw));
    let portion = 1;
    let rawPortion = 1;
    if (raw < 0.5 && other > 0) {
        rawPortion = (targetKcal - carb * factor - veg) / other;
        portion = Math.min(1, Math.max(0.5, rawPortion));
    }
    const clamped = raw > 2 || (raw < 0.5 && (other <= 0 || rawPortion < 0.5));
    const roundG = (g) => Math.max(5, Math.round(g / 5) * 5);
    const dayTotals = { kcal: 0, protein: 0, carbs: 0, fat: 0, sat_fat: 0, fibre: 0 };
    let baseKcal = 0;
    const meals = plan.ideas.slice().sort((a, b) => a.sort_order - b.sort_order).map((meal) => {
        const mealTotals = { kcal: 0, protein: 0 };
        const rows = meal.items.slice().sort((a, b) => a.sort_order - b.sort_order).map((it) => {
            const food = f(it.food_id);
            const grams = isCarb(it) ? roundG(it.grams * factor) : portion < 1 && !isVeg(it) ? roundG(it.grams * portion) : it.grams;
            const n = nutrientsFor(food, grams);
            baseKcal += kcal(it);
            for (const k of Object.keys(dayTotals)) dayTotals[k] += n[k];
            mealTotals.kcal += n.kcal;
            mealTotals.protein += n.protein;
            return { food, grams, base: it.grams, scaled: grams !== it.grams, kcal: Math.round(n.kcal), protein: round1(n.protein) };
        });
        return { slot: meal.meal_slot, name: meal.name, description: meal.description, is_optional: meal.is_optional, kcal: Math.round(mealTotals.kcal), protein: round1(mealTotals.protein), rows };
    });
    const diffPct = targetKcal > 0 ? ((dayTotals.kcal - targetKcal) / targetKcal) * 100 : 0;
    return {
        day_no: plan.day_no, name: plan.name, description: plan.description, factor, portion, clamped,
        base_kcal: Math.round(baseKcal),
        totals: Object.fromEntries(Object.entries(dayTotals).map(([k, v]) => [k, k === 'kcal' ? Math.round(v) : round1(v)])),
        diff_pct: round1(diffPct), within: Math.abs(diffPct) <= 5, meals,
    };
}

export const sampleDays = (kcal) => mealPlans().map((p) => scaleDay(p, kcal));

/** Add every food of a sample-day meal to the log for a date (portions as scaled). */
export function logSampleMeal(meal, date = today()) {
    const slot = meal.slot;
    for (const row of meal.rows) logFood(row.food, row.grams, slot, date);
    return meal.rows.length;
}
