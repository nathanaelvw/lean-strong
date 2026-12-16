/**
 * Lean & Strong — the training programs and every tunable constant.
 *
 * Goal: lose fat while keeping and building muscle (toned, stronger — not bulk).
 * How the plan gets there:
 *  - Full-body-leaning sessions with an emphasis on glutes, legs, back and shoulders.
 *  - Moderate loads in the 8–15 rep range, 1–3 reps short of failure (RIR), progressed
 *    with double progression on the dumbbell grid — strength is what keeps muscle in a deficit.
 *  - Supersets (X1 → X2, then rest) and short finishers keep the heart rate up and the
 *    sessions short, so more calories are burned per minute without endless cardio.
 *  - A walking + mobility day in every cycle, and a weekly walking goal: daily movement is
 *    the most sustainable fat-loss lever next to food.
 *
 * Two programs, one rolling five-session cycle (1 → 2 → 3 → 4 → 5 → back to 1, not tied
 * to weekdays); switching program keeps the place in the cycle:
 *   1 Lower · Glutes & Quads   2 Upper · Push & Pull   3 Walk & Mobility
 *   4 Lower · Glutes & Hamstrings   5 Full-Body Burn
 *
 * Program A · Full ≈ 45 min, Program B · Express ≈ 25–30 min.
 */

export const CONFIG = {
    load: { min: 4.0, step: 1.5, max: 41.5 },
    reps: { min: 1, max: 100 },
    rir: { min: 0, max: 4, default: 2 },
    cycleLength: 5,
    abandonRepeatThreshold: 0.5,
    softWarningHours: 24,
    duration: {
        setSeconds: 60,
        unilateralSideSeconds: 40,
        unilateralSwitchSeconds: 10,
        transition: { full: 75, express: 40 },
        warmup: { full: 300, express: 240 },
        hardCapMinutes: 60,
    },
    rest: { compound: [60, 90], isolation: [30, 60] },
    ramp: { full: [[0.6, 8]], express: [[0.6, 8]] },
    reentry: {
        stages: { 1: { weeks: [1, 2], factor: 0.5, roundDown: true, rir: '3-4' }, 2: { weeks: [3, 4], factor: 0.75, roundDown: false, rir: '2-3' } },
        deloadRir: '4-5',
    },
    progression: { topRirMax: 2, lightLoadJumpPct: 10, lightLoadExtraReps: 2, stallSessions: 3, stallReductionPct: 10 },
    deload: { epleyMaxReps: 12, consecutiveDecreases: 2, minExercises: 3, recentDays: 28 },
    volume: { rollingDays: 7, min: 8, max: 16 },
    walkWeeklyMinutes: 150,
    stepsGoal: 8000,
};

export const WARMUP = {
    full: [
        { text: '3 min marching in place, brisk walk or easy step-ups', illustration: 'warmup-pulse', seconds: 180 },
        { text: '10 arm circles each way + 10 shoulder rolls', illustration: 'warmup-shoulders', seconds: 40 },
        { text: '10 bodyweight squats + 10 hip hinges', illustration: 'warmup-legs', seconds: 40 },
        { text: '8 cat-cows or thoracic rotations each side', illustration: 'warmup-spine', seconds: 40 },
    ],
    express: [
        { text: '2½ min marching in place or brisk walking', illustration: 'warmup-pulse', seconds: 150 },
        { text: '8 arm circles each way + 8 shoulder rolls', illustration: 'warmup-shoulders', seconds: 30 },
        { text: '8 bodyweight squats + 8 hip hinges', illustration: 'warmup-legs', seconds: 30 },
        { text: '6 cat-cows or thoracic rotations each side', illustration: 'warmup-spine', seconds: 30 },
    ],
};

/**
 * Starting loads (kg per dumbbell) for a first session. Deliberately conservative: the first
 * session is for finding the right weight, and the coach moves it up from there. Anything not
 * listed starts at half the original app's value (snapped to the grid, at least 4 kg).
 */
export const START_LOADS = {
    'goblet-squat': 10,
    'db-squat': 7,
    'db-front-squat': 7,
    'bulgarian-split-squat': 4,
    'db-reverse-lunge': 5.5,
    'bench-step-up': 4,
    'db-romanian-deadlift': 10,
    'staggered-stance-rdl': 8.5,
    'single-leg-rdl': 5.5,
    'db-hip-thrust': 13,
    'single-leg-hip-thrust': 5.5,
    'db-glute-bridge': 11.5,
    'standing-calf-raise': 8.5,
    'single-leg-calf-raise': 5.5,
    'flat-db-bench-press': 7,
    'incline-db-press': 5.5,
    'low-incline-db-press': 7,
    'neutral-grip-db-press': 7,
    'chest-supported-incline-row': 7,
    'one-arm-db-row': 8.5,
    'bent-over-db-row': 7,
    'db-pullover': 5.5,
    'seated-db-shoulder-press': 5.5,
    'standing-db-shoulder-press': 5.5,
    'seated-arnold-press': 4,
    'db-lateral-raise': 4,
    'seated-db-lateral-raise': 4,
    'lean-away-lateral-raise': 4,
    'prone-reverse-fly': 4,
    'bent-over-reverse-fly': 4,
    'incline-y-raise': 4,
    'hammer-curl': 5.5,
    'alternating-db-curl': 5.5,
    'standing-db-curl': 5.5,
    'concentration-curl': 4,
    'overhead-db-triceps-extension': 5.5,
    'lying-db-triceps-extension': 4,
    'db-kickback': 4,
    'db-shrug': 8.5,
};

// ------------------------------------------------------------------ template helpers

let nextItemId = 1;

/** One exercise slot: ex(slug, sets, repMin, repMax, restSec, rir). */
const ex = (slug, sets, repMin, repMax, rest, rir = '2') => ({ slug, sets, repMin, repMax, rest, rir });

/** A block: straight sets (one item) or a superset (X1 rests 0, X2 rests after the pair). */
function block(label, type, items, { finisher = false } = {}) {
    return { label, type, finisher, items };
}

function template(code, program, sessionNo, name, focus, targetMinutes, setup, blocks, activities = null) {
    return {
        code,
        program,
        session_no: sessionNo,
        kind: activities ? 'recovery' : 'strength',
        name,
        focus,
        target_minutes: targetMinutes,
        setup,
        activities,
        blocks: (blocks || []).map((b, i) => ({
            block_no: i + 1,
            label: b.finisher ? 'Finisher' : b.label,
            block_type: b.type,
            is_finisher: b.finisher,
            items: b.items.map((it, j) => ({
                id: nextItemId++,
                position: `X${j + 1}`,
                exercise_slug: it.slug,
                sets: it.sets,
                rep_min: it.repMin,
                rep_max: it.repMax,
                rest_sec: b.items.length > 1 && j < b.items.length - 1 ? 0 : it.rest,
                rir_target: it.rir,
            })),
        })),
    };
}

const WALK_SETUP = 'Easy-to-moderate effort: you can talk in full sentences on the walk. Do the mobility moves slowly and never to failure — finish feeling better than when you started.';

const walkDay = (minutes, walkSeconds, express) => [
    { name: 'Brisk walk', dose: `${minutes} min, brisk pace`, seconds: walkSeconds, rest_sec: 0, illustration: 'mobility-walk', walk_minutes: Math.round(walkSeconds / 60) },
    { name: 'Cat-cow', dose: express ? '1 × 8–10' : '2 × 8–10', seconds: express ? 55 : 110, rest_sec: express ? 0 : 30, illustration: 'mobility-cat-cow' },
    { name: 'Thoracic rotations', dose: express ? '1 × 8 per side' : '2 × 8 per side', seconds: express ? 75 : 150, rest_sec: express ? 0 : 30, illustration: 'mobility-thoracic-rotation' },
    { name: 'Hip-flexor stretch', dose: '2 × 30 s per side', seconds: 150, rest_sec: 15, illustration: 'mobility-hip-flexor' },
    { name: 'Dead bug', dose: '2 × 10 per side', seconds: 165, rest_sec: 30, illustration: 'dead-bug' },
    { name: 'Bird dog', dose: '2 × 8 per side', seconds: 165, rest_sec: 30, illustration: 'mobility-bird-dog' },
];

// ------------------------------------------------------------------ Program A · Full (≈45 min)

const FULL = [
    template('A1', 'full', 1, 'Lower · Glutes & Quads', 'Glutes · quads · core', '40–50',
        'Flat bench for the hip thrusts and step-ups.\nKeep one pair of dumbbells light for the lunges and the finisher.',
        [
            block('Block 1', 'compound', [ex('goblet-squat', 3, 10, 12, 90)]),
            block('Block 2', 'compound', [ex('db-hip-thrust', 3, 10, 15, 90, '1-2')]),
            block('Block 3', 'compound', [ex('db-reverse-lunge', 2, 10, 12, 0), ex('dead-bug', 2, 8, 10, 45, '2-3')]),
            block('Block 4', 'isolation', [ex('standing-calf-raise', 2, 12, 20, 0, '1-2'), ex('reverse-crunch-bench', 2, 10, 15, 45)]),
            block('Finisher', 'isolation', [ex('db-glute-bridge', 2, 15, 20, 0, '1-2'), ex('bench-step-up', 2, 10, 12, 45)], { finisher: true }),
        ]),
    template('A2', 'full', 2, 'Upper · Push & Pull', 'Chest · back · shoulders · arms', '40–45',
        'Flat bench for the press, 30–45° incline (lying face-down) for the rows and reverse flyes, upright for the shoulder press.',
        [
            block('Block 1', 'compound', [ex('flat-db-bench-press', 3, 8, 12, 0), ex('chest-supported-incline-row', 3, 10, 12, 90)]),
            block('Block 2', 'compound', [ex('seated-db-shoulder-press', 2, 8, 12, 0), ex('one-arm-db-row', 2, 10, 12, 75)]),
            block('Block 3', 'isolation', [ex('db-lateral-raise', 2, 12, 15, 0, '1-2'), ex('prone-reverse-fly', 2, 12, 15, 45, '1-2')]),
            block('Block 4', 'isolation', [ex('hammer-curl', 2, 10, 15, 0, '1-2'), ex('overhead-db-triceps-extension', 2, 10, 15, 30, '1-2')]),
            block('Finisher', 'isolation', [ex('push-up', 2, 6, 15, 30, '1-2')], { finisher: true }),
        ]),
    template('A3', 'full', 3, 'Walk & Mobility', 'Brisk walk · mobility · core stability', '40–45', WALK_SETUP, null, walkDay('25–30', 1650, false)),
    template('A4', 'full', 4, 'Lower · Glutes & Hamstrings', 'Hamstrings · glutes · core', '40–45',
        'Flat bench for the split squats, bridges and leg raises.\nRDLs: push the hips back, keep the dumbbells close to the legs.',
        [
            block('Block 1', 'compound', [ex('db-romanian-deadlift', 3, 8, 12, 90)]),
            block('Block 2', 'compound', [ex('bulgarian-split-squat', 3, 8, 12, 75)]),
            block('Block 3', 'compound', [ex('db-glute-bridge', 3, 12, 15, 0, '1-2'), ex('bench-leg-raise', 2, 10, 15, 60)]),
            block('Finisher', 'isolation', [ex('db-front-squat', 2, 12, 15, 0, '2'), ex('reverse-crunch-bench', 2, 10, 15, 45)], { finisher: true }),
        ]),
    template('A5', 'full', 5, 'Full-Body Burn', 'Legs · back · chest · shoulders · arms', '40–45',
        'Keep transitions short: set up both exercises of a superset before you start it.\n30° incline for the incline press; standing for the rest.',
        [
            block('Block 1', 'compound', [ex('db-squat', 3, 10, 12, 0), ex('bent-over-db-row', 3, 10, 12, 75)]),
            block('Block 2', 'compound', [ex('incline-db-press', 3, 10, 12, 0), ex('staggered-stance-rdl', 3, 10, 12, 75)]),
            block('Block 3', 'compound', [ex('standing-db-shoulder-press', 2, 10, 12, 0), ex('db-reverse-lunge', 2, 10, 12, 60)]),
            block('Finisher', 'isolation', [ex('push-up', 2, 6, 15, 0, '1-2'), ex('bench-step-up', 2, 10, 12, 45)], { finisher: true }),
        ]),
];

// ------------------------------------------------------------------ Program B · Express (≈25–30 min)

const EXPRESS = [
    template('B1', 'express', 1, 'Lower · Glutes & Quads', 'Glutes · quads · core', '25–30',
        'Flat bench for the hip thrusts.\nOne light pair of dumbbells for the lunges.',
        [
            block('Block 1', 'compound', [ex('goblet-squat', 3, 10, 12, 75)]),
            block('Block 2', 'compound', [ex('db-hip-thrust', 3, 10, 15, 0, '1-2'), ex('db-reverse-lunge', 2, 10, 12, 60)]),
            block('Finisher', 'isolation', [ex('db-glute-bridge', 2, 15, 20, 0, '1-2'), ex('dead-bug', 2, 8, 10, 30, '2-3')], { finisher: true }),
        ]),
    template('B2', 'express', 2, 'Upper · Push & Pull', 'Chest · back · shoulders', '25–30',
        'Flat bench for the press, 30–45° incline (face-down) for the rows and reverse flyes.',
        [
            block('Block 1', 'compound', [ex('flat-db-bench-press', 3, 8, 12, 0), ex('chest-supported-incline-row', 3, 10, 12, 75)]),
            block('Block 2', 'compound', [ex('seated-db-shoulder-press', 2, 10, 12, 0), ex('db-lateral-raise', 2, 12, 15, 60, '1-2')]),
            block('Finisher', 'isolation', [ex('push-up', 2, 6, 15, 0, '1-2'), ex('prone-reverse-fly', 2, 12, 15, 30, '1-2')], { finisher: true }),
        ]),
    template('B3', 'express', 3, 'Walk & Mobility', 'Brisk walk · mobility · core stability', '25–30', WALK_SETUP, null, walkDay('15–20', 1050, true)),
    template('B4', 'express', 4, 'Lower · Glutes & Hamstrings', 'Hamstrings · glutes · core', '25–30',
        'Flat bench for the split squats and bridges.',
        [
            block('Block 1', 'compound', [ex('db-romanian-deadlift', 3, 8, 12, 75)]),
            block('Block 2', 'compound', [ex('bulgarian-split-squat', 2, 8, 12, 0), ex('db-glute-bridge', 2, 12, 15, 60, '1-2')]),
            block('Finisher', 'isolation', [ex('bench-step-up', 2, 10, 12, 0), ex('reverse-crunch-bench', 2, 10, 15, 30)], { finisher: true }),
        ]),
    template('B5', 'express', 5, 'Full-Body Burn', 'Legs · back · chest · shoulders', '25–30',
        'Set up both exercises of a superset before you start it.\n30° incline for the incline press.',
        [
            block('Block 1', 'compound', [ex('db-squat', 3, 10, 12, 0), ex('bent-over-db-row', 3, 10, 12, 60)]),
            block('Block 2', 'compound', [ex('incline-db-press', 2, 10, 12, 0), ex('staggered-stance-rdl', 2, 10, 12, 60)]),
            block('Finisher', 'isolation', [ex('push-up', 2, 6, 15, 0, '1-2'), ex('db-front-squat', 2, 12, 15, 30)], { finisher: true }),
        ]),
];

export const TEMPLATES = [...FULL, ...EXPRESS];

export const PROGRAMS = {
    full: { letter: 'A', label: 'Full', long: 'Program A · Full', minutes: '≈45' },
    express: { letter: 'B', label: 'Express', long: 'Program B · Express', minutes: '≈25–30' },
};
