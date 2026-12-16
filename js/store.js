/**
 * All of the user's data lives on the phone, in one JSON document in localStorage.
 * Every change is written immediately. Backups are plain JSON files (Me → Backup).
 *
 * Shape (schema 1):
 *   profile      { name, sex, age, height_cm, weight_kg, activity_factor, goal, deficit_kcal,
 *                  goal_weight_kg, protein_per_kg, start_load_pct, program, reentry_from,
 *                  theme, motion, steps_goal, created_at }
 *   sessions     [{ id, code, program, is_deload, reentry_week, status, started_at, ended_at,
 *                   activities_done, items: [{ id, template_item_id, block_no, position, block_type,
 *                   is_finisher, exercise_slug, original_slug, planned_sets, rep_min, rep_max,
 *                   rest_sec, rir_target }] }]
 *   sets         [{ client_uuid, session_id, session_exercise_id, exercise_slug, is_warmup,
 *                   load_kg, reps, rir, logged_at }]
 *   body         [{ date, weight_kg, waist_cm, hips_cm }]           one row per day
 *   walks        [{ id, date, minutes, steps, source }]
 *   food         [{ uuid, date, slot, kind, food_slug, name, basis, quantity, kcal, protein,
 *                   carbs, fat, sat_fat, fibre, logged_at }]
 *   seq          { session, item, walk }
 */
const KEY = 'ls.db.v1';
export const SCHEMA = 1;
export const APP_ID = 'lean-strong';

function empty() {
    return { schema: SCHEMA, profile: null, sessions: [], sets: [], body: [], walks: [], food: [], seq: { session: 0, item: 0, walk: 0 } };
}

let db = null;
const listeners = new Set();

export function load() {
    try {
        const raw = localStorage.getItem(KEY);
        db = raw ? { ...empty(), ...JSON.parse(raw) } : empty();
    } catch {
        db = empty();
    }
    db.seq = { session: 0, item: 0, walk: 0, ...(db.seq || {}) };
    return db;
}

export const data = () => db ?? load();

export function save() {
    try {
        localStorage.setItem(KEY, JSON.stringify(db));
        return true;
    } catch (error) {
        console.error('Could not save', error);
        return false;
    }
}

/** Apply a change and persist it. */
export function mutate(fn) {
    const result = fn(data());
    save();
    listeners.forEach((l) => l());
    return result;
}

export function onChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export function nextId(kind) {
    const d = data();
    d.seq[kind] = (d.seq[kind] || 0) + 1;
    return d.seq[kind];
}

/** Ask the browser to keep the data (installed home-screen apps are kept anyway). */
export async function requestPersistence() {
    try {
        if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
    } catch {
        /* unsupported */
    }
}

// ------------------------------------------------------------------ backup

export function exportJson() {
    return JSON.stringify({ app: APP_ID, schema: SCHEMA, exported_at: new Date().toISOString(), data: data() }, null, 1);
}

/**
 * Restore a backup. Adds what is missing and never deletes: sessions by start time + code,
 * sets by client_uuid, body rows by date, walks by date + minutes, food by uuid.
 * The profile is taken from the backup only when this phone has none.
 */
export function importJson(text) {
    let parsed;
    try {
        parsed = JSON.parse(text);
    } catch {
        throw new Error('That file is not a valid backup (not JSON).');
    }
    if (parsed?.app !== APP_ID || !parsed.data) throw new Error('That file is not a Lean & Strong backup.');
    const src = parsed.data;
    const counts = { sessions: 0, sets: 0, body: 0, walks: 0, food: 0 };
    mutate((d) => {
        if (!d.profile && src.profile) d.profile = src.profile;
        const sessionKey = (s) => `${s.started_at}|${s.code}`;
        const known = new Map(d.sessions.map((s) => [sessionKey(s), s]));
        const idMap = new Map();
        const itemMap = new Map();
        for (const s of src.sessions || []) {
            const existing = known.get(sessionKey(s));
            if (existing) {
                idMap.set(s.id, existing.id);
                for (const it of s.items || []) {
                    const match = existing.items.find((e) => e.block_no === it.block_no && e.position === it.position);
                    if (match) itemMap.set(it.id, match.id);
                }
                continue;
            }
            const id = nextId('session');
            idMap.set(s.id, id);
            const items = (s.items || []).map((it) => {
                const newId = nextId('item');
                itemMap.set(it.id, newId);
                return { ...it, id: newId };
            });
            d.sessions.push({ ...s, id, items });
            counts.sessions++;
        }
        const uuids = new Set(d.sets.map((x) => x.client_uuid));
        for (const set of src.sets || []) {
            if (uuids.has(set.client_uuid) || !idMap.has(set.session_id) || !itemMap.has(set.session_exercise_id)) continue;
            d.sets.push({ ...set, session_id: idMap.get(set.session_id), session_exercise_id: itemMap.get(set.session_exercise_id) });
            counts.sets++;
        }
        const days = new Set(d.body.map((b) => b.date));
        for (const b of src.body || []) if (!days.has(b.date)) { d.body.push(b); counts.body++; }
        d.body.sort((a, b) => a.date.localeCompare(b.date));
        const walkKey = (w) => `${w.date}|${w.minutes}|${w.steps ?? ''}`;
        const walks = new Set(d.walks.map(walkKey));
        for (const w of src.walks || []) if (!walks.has(walkKey(w))) { d.walks.push({ ...w, id: nextId('walk') }); counts.walks++; }
        const foodIds = new Set(d.food.map((f) => f.uuid));
        for (const f of src.food || []) if (!foodIds.has(f.uuid)) { d.food.push(f); counts.food++; }
    });
    return counts;
}

export function resetAll() {
    db = empty();
    save();
    for (const key of Object.keys(localStorage)) if (key.startsWith('ls.')) localStorage.removeItem(key);
}
