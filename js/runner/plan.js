/**
 * Runner plan model and cursor logic (pure; no DOM).
 *
 * A block is worked round by round: X1 set r → X2 set r → rest → round r+1.
 * Ramp-up (warm-up) sets precede the first working set of X1 in Blocks 1–2.
 */

export function buildModel(state) {
    const blocks = state.blocks.map((block) => ({
        ...block,
        items: block.items.map((item) => ({ ...item, blockNo: block.block_no })),
    }));
    const items = new Map();
    blocks.forEach((block) => block.items.forEach((item) => items.set(item.session_exercise_id, item)));
    return { blocks, items };
}

export const workingSets = (sets, seId) => sets.filter((s) => s.session_exercise_id === seId && !s.is_warmup);
export const warmupSets = (sets, seId) => sets.filter((s) => s.session_exercise_id === seId && s.is_warmup);

export function blockComplete(block, sets) {
    return block.items.every((item) => workingSets(sets, item.session_exercise_id).length >= item.planned_sets);
}

export function allComplete(model, sets) {
    return model.blocks.every((block) => blockComplete(block, sets));
}

/** Rounds fully completed in a block (every item has ≥ r working sets, capped by its plan). */
export function completedRounds(block, sets) {
    let done = Infinity;
    for (const item of block.items) {
        done = Math.min(done, Math.min(workingSets(sets, item.session_exercise_id).length, item.planned_sets));
    }
    return Number.isFinite(done) ? done : 0;
}

/**
 * Next step inside a block: a pending ramp-up set, or the next working set in round order.
 * @returns {{kind: 'ramp'|'working', item, setNo: number, rampIndex?: number} | null}
 */
export function nextInBlock(block, sets, skippedRamps = new Set()) {
    for (let round = 1; round <= block.rounds; round++) {
        for (const item of block.items) {
            const done = workingSets(sets, item.session_exercise_id).length;
            if (item.planned_sets < round || done >= round) continue;

            if (round === 1 && done === 0 && item.ramp?.length && !skippedRamps.has(item.session_exercise_id)) {
                const warm = warmupSets(sets, item.session_exercise_id).length;
                if (warm < item.ramp.length) {
                    return { kind: 'ramp', item, setNo: warm + 1, rampIndex: warm };
                }
            }
            return { kind: 'working', item, setNo: done + 1 };
        }
    }
    return null;
}

/**
 * Cursor for the whole session. Uses the focused block when it still has work,
 * otherwise the first incomplete block in order.
 */
export function nextStep(model, sets, focusBlockNo = null, skippedRamps = new Set()) {
    const ordered = [...model.blocks];
    if (focusBlockNo !== null) {
        const focused = ordered.find((b) => b.block_no === focusBlockNo);
        if (focused && !blockComplete(focused, sets)) {
            const step = nextInBlock(focused, sets, skippedRamps);
            if (step) return { ...step, block: focused };
        }
    }
    for (const block of ordered) {
        if (blockComplete(block, sets)) continue;
        const step = nextInBlock(block, sets, skippedRamps);
        if (step) return { ...step, block };
    }
    return { kind: 'done', block: null, item: null, setNo: 0 };
}

/**
 * Rest after a working set: the item's rest_sec (X1 in a superset has 0 → go
 * straight to X2). No rest after the final set of the session.
 */
export function restAfter(item, model, sets) {
    if (allComplete(model, sets)) return 0;
    return item.rest_sec || 0;
}

/** Working-set progress (0–1) for the progress bar. */
export function progress(model, sets) {
    let planned = 0;
    let done = 0;
    for (const block of model.blocks) {
        for (const item of block.items) {
            planned += item.planned_sets;
            done += Math.min(workingSets(sets, item.session_exercise_id).length, item.planned_sets);
        }
    }
    return { planned, done, ratio: planned ? done / planned : 0 };
}

/**
 * Estimated remaining seconds, using the per-block round_seconds computed by
 * the backend DurationEstimator (the formula itself lives on the server).
 */
export function remainingSeconds(state, model, sets, skippedRamps = new Set()) {
    const est = new Map(state.estimate.blocks.map((b) => [b.block_no, b]));
    const setSec = (item) => (item.exercise.is_unilateral ? state.config.unilateral_set_seconds : state.config.set_seconds);
    let total = 0;

    if (sets.length === 0) total += state.warmup.general_seconds;

    for (const block of model.blocks) {
        const e = est.get(block.block_no);
        if (!e) continue;
        const rounds = completedRounds(block, sets);
        let remaining = (block.rounds - rounds) * e.round_seconds;
        // Partially completed round: subtract set time (and rest) already done.
        for (const item of block.items) {
            const done = Math.min(workingSets(sets, item.session_exercise_id).length, item.planned_sets);
            if (done > rounds) remaining -= (done - rounds) * (setSec(item) + (item.rest_sec || 0));
        }
        for (const item of block.items) {
            if (!item.ramp?.length || skippedRamps.has(item.session_exercise_id)) continue;
            if (workingSets(sets, item.session_exercise_id).length > 0) continue;
            const left = item.ramp.length - warmupSets(sets, item.session_exercise_id).length;
            remaining += Math.max(0, left) * setSec(item);
        }
        total += Math.max(0, remaining);
    }
    return total;
}

/** Prefill for the next set: what was entered for the previous set of this item, else the planned prefill. */
export function prefillFor(item, sets, setNo) {
    const done = workingSets(sets, item.session_exercise_id);
    const planned = item.prefill[setNo - 1] ?? item.prefill[item.prefill.length - 1] ?? { load_kg: item.exercise.start_load_kg, reps: item.rep_min };
    return {
        load_kg: planned.load_kg,
        reps: planned.reps,
        lastLoggedLoad: done.length ? done[done.length - 1].load_kg : null,
    };
}
