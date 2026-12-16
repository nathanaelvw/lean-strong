/**
 * Smoke tests for the app logic (no browser needed):  node tools/test.mjs
 * Covers the programs, coaching rules, rotation, nutrition, sample days and backup restore.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(await readFile(fileURLToPath(url), 'utf8')) });
const mem = new Map();
globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k),
};
Object.defineProperty(globalThis.localStorage, 'keys', { value: () => [...mem.keys()] });

const ref = await import('../js/data/ref.js');
await ref.loadReference();
const store = await import('../js/store.js');
const W = await import('../js/domain/workout.js');
const F = await import('../js/domain/nutrition.js');
const P = await import('../js/domain/progression.js');
const { definition } = await import('../js/illustrations/library.js');

let passed = 0;
const test = (name, fn) => {
    try {
        fn();
        passed++;
        console.log(`  ✓ ${name}`);
    } catch (error) {
        console.error(`  ✗ ${name}\n    ${error.message}`);
        process.exitCode = 1;
    }
};

const profile = { name: 'T', sex: 'female', age: 30, height_cm: 160, weight_kg: 62, activity_factor: 1.375, goal: 'lose', deficit_kcal: 400, protein_per_kg: 1.8, start_load_pct: 100, program: 'full', theme: 'system', motion: 'full' };
store.load();
store.mutate((d) => { d.profile = { ...profile }; });

/** Log every planned working set of a session at the given reps/RIR and finish it. */
function runSession(code, { reps = (row) => row.rep_max, rir = 2, finish = true, fraction = 1 } = {}) {
    const { session } = W.start(code);
    const rows = session.items;
    const total = rows.reduce((s, r) => s + r.planned_sets, 0);
    let logged = 0;
    for (const row of rows) {
        const e = ref.exercise(row.exercise_slug);
        for (let i = 0; i < row.planned_sets; i++) {
            if (logged >= total * fraction) break;
            W.logSet(session.id, { client_uuid: `${session.id}-${row.id}-${i}`, session_exercise_id: row.id, is_warmup: false, load_kg: e.is_bodyweight ? 0 : ref.startLoad(e, 100), reps: reps(row), rir });
            logged++;
        }
    }
    if (finish) W.finish(session.id);
    else W.abandon(session.id);
    return session;
}

console.log('Programs');
test('every slot uses an exercise with a drawing', () => {
    for (const t of ref.templates()) {
        for (const b of t.blocks) for (const i of b.items) assert.ok(definition(i.exercise_slug), `${t.code}: ${i.exercise_slug}`);
        for (const a of t.activities ?? []) assert.ok(definition(a.illustration), `${t.code}: ${a.illustration}`);
    }
});
test('Program A sessions are 40–50 min, Program B 25–32 min', () => {
    for (const t of ref.templates()) {
        const m = W.preview(t).minutes;
        if (t.program === 'full') assert.ok(m >= 40 && m <= 50, `${t.code}: ${m} min`);
        else assert.ok(m >= 25 && m <= 32, `${t.code}: ${m} min`);
    }
});
test('starting loads are on the dumbbell grid', () => {
    for (const e of ref.exercises()) assert.ok(e.is_bodyweight ? e.start_load_kg === 0 : ref.grid.isOnGrid(e.start_load_kg), e.slug);
});

console.log('Rotation');
test('fresh start suggests Session 1', () => assert.equal(W.next().template.code, 'A1'));
test('completing A1 suggests Session 2; switching program keeps the place', () => {
    runSession('A1');
    assert.equal(W.next().template.code, 'A2');
    assert.equal(W.next('express').template.code, 'B2');
});
test('a session abandoned under half done is repeated', () => {
    runSession('A2', { finish: false, fraction: 0.3 });
    const n = W.next();
    assert.equal(n.template.code, 'A2');
    assert.ok(n.repeat);
});
test('the cycle wraps from Session 5 to Session 1', () => {
    runSession('A2');
    const s = W.start('A3').session;
    W.finish(s.id, 6);
    runSession('A4');
    runSession('A5');
    assert.equal(W.next().template.code, 'A1');
});

console.log('Coaching');
test('all sets at the top of the range at target RIR → move up', () => {
    const s = W.runnerState(W.start('A1').session.id);
    const goblet = s.blocks[0].items[0];
    assert.equal(goblet.exercise.slug, 'goblet-squat');
    assert.ok(['increase_load', 'light_load_reps'].includes(goblet.suggestion.type), goblet.suggestion.type);
    W.abandon(s.session.id);
});
test('reps below the top → beat last by one rep', () => {
    const hist = [{ sessionId: 1, endedAt: '2026-01-01', sets: [{ load_kg: 10, reps: 9, rir: 2 }, { load_kg: 10, reps: 8, rir: 2 }] }];
    const sug = P.suggest(ref.exercise('goblet-squat'), 10, 12, hist);
    assert.equal(sug.type, 'beat_last');
    assert.deepEqual(sug.target, { load_kg: 10, reps: 10 });
});
test('a big jump to the next dumbbell builds reps first', () => {
    const hist = [{ sessionId: 1, endedAt: '2026-01-01', sets: [{ load_kg: 4, reps: 15, rir: 1 }, { load_kg: 4, reps: 15, rir: 1 }] }];
    const sug = P.suggest(ref.exercise('db-lateral-raise'), 12, 15, hist, [], '1-2');
    assert.equal(sug.type, 'light_load_reps');
    assert.equal(sug.target.reps, 16);
});
test('three sessions without progress → stall advice', () => {
    const p = (n) => ({ sessionId: n, endedAt: `2026-01-0${n}`, sets: [{ load_kg: 10, reps: 10, rir: 2 }] });
    const sug = P.suggest(ref.exercise('goblet-squat'), 10, 12, [p(3), p(2), p(1)], [{ name: 'DB squat' }]);
    assert.ok(sug.stall, 'expected a stall');
});
test('a heavier set is a PR', () => {
    const pr = P.comparePr(11.5, 10, [{ load_kg: 10, reps: 12 }]);
    assert.ok(pr.any && pr.e1rm);
});

console.log('Nutrition');
test('Mifflin-St Jeor targets for the test profile', () => {
    const t = F.targets(store.data().profile);
    assert.equal(Math.round(t.bmr), 1309); // 10·62 + 6.25·160 − 5·30 − 161
    assert.equal(t.kcal, Math.round(1309 * 1.375 - 400));
    assert.equal(t.protein, Math.round(1.8 * 62));
});
test('never below the 1,200 kcal floor', () => {
    const t = F.targets({ ...profile, height_cm: 150, age: 60, activity_factor: 1.2, deficit_kcal: 600 });
    assert.equal(t.kcal, 1200);
    assert.ok(t.floor_applied);
});
test('sample days scale to about the target (±10 %)', () => {
    for (const kcal of [1300, 1500, 1800]) for (const d of F.sampleDays(kcal)) assert.ok(Math.abs(d.diff_pct) <= 10, `${kcal} kcal day ${d.day_no}: ${d.diff_pct} %`);
});

console.log('Backup');
test('restoring a backup twice adds nothing the second time', () => {
    const json = store.exportJson();
    const before = { s: store.data().sessions.length, x: store.data().sets.length };
    const c1 = store.importJson(json);
    assert.equal(c1.sessions, 0);
    assert.equal(c1.sets, 0);
    assert.equal(store.data().sessions.length, before.s);
    assert.equal(store.data().sets.length, before.x);
});
test('a backup restores into an empty phone', () => {
    const json = store.exportJson();
    const n = { s: store.data().sessions.length, x: store.data().sets.length };
    store.resetAll();
    store.load();
    store.importJson(json);
    assert.equal(store.data().sessions.length, n.s);
    assert.equal(store.data().sets.length, n.x);
    assert.ok(store.data().profile);
    assert.equal(W.next().template.code, 'A1');
});
test('other files are refused', () => {
    assert.throws(() => store.importJson('{"hello":1}'), /not a Lean & Strong backup/);
    assert.throws(() => store.importJson('nope'), /not a valid backup/);
});

console.log(`\n${passed} passed${process.exitCode ? ', some FAILED' : ''}`);
