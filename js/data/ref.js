/**
 * Reference data: the exercise library, the 80-food guide and the three sample days
 * (shared with the Home Workout web and Android apps), plus this app's own programs.
 * Loaded once at start-up from reference.json (cached by the service worker for offline use).
 */
import { createGrid } from '../lib/loads.js';
import { CONFIG, START_LOADS, TEMPLATES } from './program.js';

export const MUSCLES = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs'];
export const muscleLabel = (m) => (m ? m.charAt(0).toUpperCase() + m.slice(1) : '');

export const MEAL_SLOTS = [
    { value: 'breakfast', label: 'Breakfast', planLabel: 'Sarapan', start: '04:00' },
    { value: 'lunch', label: 'Lunch', planLabel: 'Makan siang', start: '10:30' },
    { value: 'afternoon', label: 'Afternoon', planLabel: 'Makan sore', start: '15:00' },
    { value: 'dinner', label: 'Dinner', planLabel: 'Makan malam', start: '18:00' },
    { value: 'snack', label: 'Snack', planLabel: 'Camilan (opsional)', start: '21:30' },
];

export const grid = createGrid(CONFIG.load);

const ref = {
    exercises: [],
    bySlug: new Map(),
    byId: new Map(),
    foods: [],
    foodBySlug: new Map(),
    foodById: new Map(),
    mealPlans: [],
    templates: TEMPLATES,
};

export async function loadReference() {
    const response = await fetch(new URL('./reference.json', import.meta.url));
    if (!response.ok) throw new Error(`Could not load reference data (${response.status}).`);
    const data = await response.json();
    ref.exercises = data.exercises.map((e) => {
        const bodyweight = e.dumbbell_count === 0;
        const start = bodyweight ? 0 : START_LOADS[e.slug] ?? grid.snap(Math.max(CONFIG.load.min, e.start_load_kg * 0.5));
        return {
            ...e,
            is_bodyweight: bodyweight,
            start_load_kg: start,
            primary_muscle_label: muscleLabel(e.primary_muscle),
            video_url: `https://www.youtube.com/results?search_query=${encodeURIComponent(e.video_query ?? `${e.name} proper form`)}`,
        };
    });
    for (const e of ref.exercises) {
        ref.bySlug.set(e.slug, e);
        ref.byId.set(e.id, e);
    }
    ref.foods = data.foods.slice().sort((a, b) => a.sort_order - b.sort_order);
    for (const f of ref.foods) {
        ref.foodBySlug.set(f.slug, f);
        ref.foodById.set(f.id, f);
    }
    ref.mealPlans = data.meal_plans;
    // Every slot of the programs must point at a known exercise.
    for (const t of TEMPLATES) for (const b of t.blocks) for (const i of b.items) {
        if (!ref.bySlug.has(i.exercise_slug)) throw new Error(`Unknown exercise in ${t.code}: ${i.exercise_slug}`);
    }
    return ref;
}

export const exercise = (slug) => ref.bySlug.get(slug) ?? null;
export const exerciseById = (id) => ref.byId.get(id) ?? null;
export const exercises = () => ref.exercises;
export const foods = () => ref.foods;
export const food = (slug) => ref.foodBySlug.get(slug) ?? null;
export const foodById = (id) => ref.foodById.get(id) ?? null;
export const mealPlans = () => ref.mealPlans;
export const templates = () => ref.templates;
export const template = (code) => ref.templates.find((t) => t.code === code) ?? null;
export const programTemplates = (program) => ref.templates.filter((t) => t.program === program).sort((a, b) => a.session_no - b.session_no);
export const isRecovery = (t) => t.kind === 'recovery';

/** Starting load for a first session at the profile's starting-load percentage. */
export function startLoad(e, pct = 100) {
    if (e.is_bodyweight) return 0;
    return grid.snap(e.start_load_kg * (pct / 100));
}

/** The slot's original exercise and its alternatives (equipment-compatible swaps). */
export function alternativesFor(original) {
    return [original.id, ...(original.alt_exercise_ids || [])]
        .map((id) => exerciseById(id))
        .filter(Boolean)
        .map((e) => ({
            id: e.id,
            slug: e.slug,
            name: e.name,
            primary_muscle: e.primary_muscle,
            primary_muscle_label: e.primary_muscle_label,
            is_bodyweight: e.is_bodyweight,
            is_original: e.id === original.id,
        }));
}

/** Nutrients of a reference food for a number of grams. */
export function nutrientsFor(f, grams) {
    const k = grams / 100;
    return {
        kcal: f.kcal_100g * k,
        protein: f.protein_100g * k,
        carbs: f.carbs_100g * k,
        fat: f.fat_100g * k,
        sat_fat: (f.sat_fat_100g ?? 0) * k,
        fibre: (f.fibre_100g ?? 0) * k,
    };
}
