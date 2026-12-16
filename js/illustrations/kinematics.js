/**
 * 2D skeleton kinematics for the exercise illustrations (pure — no DOM, unit-tested).
 *
 * Coordinates are SVG user units in a 240 × 160 viewBox, y pointing down.
 * Angles are degrees: 0 = right, 90 = down, -90 = up.
 *
 * A pose places the pelvis (`root`), orients the torso, and describes each limb either
 *   - by forward kinematics:  { a: [upperAngle, lowerAngle, footAngle?], s?: [upperScale, lowerScale] }
 *   - or by inverse kinematics: { to: [x, y], bend: ±1, rel?: true, foot?: angle }
 *     (two-bone IK; `bend` picks which side the knee/elbow goes; `rel` makes the target
 *     relative to the pelvis). IK keeps planted feet/hands exactly in place while the
 *     body moves between keyframes.
 * Scales (< 1) foreshorten a bone that points toward the viewer.
 * Side view extras: `arch` curves the spine (+ rounds the back, − sags it; the pelvis–neck
 * chord keeps its length) and `shoulderShift: [dx, dy]` moves the shoulder (shoulder rolls).
 *
 * Side view limbs are `near` / `far` (far defaults to near). Front view limbs are
 * `a` (image right) / `b` (image left); `b` defaults to the mirror image of `a`.
 */

export const VIEWBOX = { width: 240, height: 160 };
export const FLOOR = 148;
/** Baseline of the per-move caption of a sequence (under the floor line). */
export const CAPTION_BASELINE = FLOOR + 14;

export const BONES = {
    torso: 44, neck: 7, head: 8, shoulderDrop: 5,
    upperArm: 24, foreArm: 22, thigh: 32, shin: 30, foot: 9,
    shoulderHalf: 15, hipHalf: 8,
};

const rad = (deg) => (deg * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
export const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
export const sub = (p, q) => [p[0] - q[0], p[1] - q[1]];
export const vec = (angle, length) => [Math.cos(rad(angle)) * length, Math.sin(rad(angle)) * length];
export const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

/** Two-bone IK from `base` toward `target`. Returns the middle joint and end point. */
export function solveTwoBone(base, target, upper, lower, bend) {
    const d = sub(target, base);
    const reach = Math.min(upper + lower - 0.01, Math.max(Math.abs(upper - lower) + 0.01, Math.hypot(d[0], d[1])));
    const toTarget = deg(Math.atan2(d[1], d[0]));
    const cosA = (upper * upper + reach * reach - lower * lower) / (2 * upper * reach);
    const alpha = deg(Math.acos(Math.max(-1, Math.min(1, cosA))));
    const joint = add(base, vec(toTarget + bend * alpha, upper));
    const end = add(base, vec(toTarget, reach));
    return { joint, end };
}

/** Point on the quadratic spine curve, t = 0 at the pelvis, 1 at the neck. */
export function spinePoint(pelvis, ctrl, neck, t) {
    const u = 1 - t;
    return [u * u * pelvis[0] + 2 * u * t * ctrl[0] + t * t * neck[0], u * u * pelvis[1] + 2 * u * t * ctrl[1] + t * t * neck[1]];
}

/** Control point of the sub-curve between t0 and t1 (for drawing part of the spine). */
export function spineSegment(pelvis, ctrl, neck, t0, t1) {
    const a = spinePoint(pelvis, ctrl, neck, t0);
    const b = spinePoint(pelvis, ctrl, neck, t1);
    const d = [2 * ((1 - t0) * (ctrl[0] - pelvis[0]) + t0 * (neck[0] - ctrl[0])), 2 * ((1 - t0) * (ctrl[1] - pelvis[1]) + t0 * (neck[1] - ctrl[1]))];
    const k = (t1 - t0) / 2;
    return { from: a, ctrl: [a[0] + d[0] * k, a[1] + d[1] * k], to: b };
}

/** Mirror a direction across the torso axis (front view: image-right limb → image-left). */
export const mirror = (angle, axis) => 2 * axis - angle;

function limbFk(base, spec, upperLen, lowerLen) {
    const [ua, la] = spec.a;
    const [us, ls] = spec.s ?? [1, 1];
    const joint = add(base, vec(ua, upperLen * us));
    const end = add(joint, vec(la, lowerLen * ls));
    return { joint, end };
}

function limb(base, spec, upperLen, lowerLen, root) {
    if (spec.to) {
        const target = spec.rel ? add(root, spec.to) : spec.to;
        return solveTwoBone(base, target, upperLen, lowerLen, spec.bend ?? -1);
    }
    return limbFk(base, spec, upperLen, lowerLen);
}

function footAngle(spec) {
    return spec.foot ?? spec.a?.[2] ?? 0;
}

function mirrorSpec(spec, axis) {
    if (spec.to) return spec; // IK specs must be given explicitly per side
    return { ...spec, a: spec.a.map((x) => mirror(x, axis)) };
}

/** Solve one pose into joint positions. */
export function solvePose(pose, view = 'side') {
    const B = BONES;
    const root = pose.root;
    const T = pose.torso;
    const torsoLen = B.torso * (pose.torsoScale ?? 1);
    const neck = add(root, vec(T, torsoLen));
    const head = add(neck, vec(pose.head ?? T, B.neck + B.head));
    // Spine control point: the chord midpoint, pushed toward the back (T − 90° when facing right).
    const arch = view === 'side' ? (pose.arch ?? 0) : 0;
    const spine = add(add(root, vec(T, torsoLen / 2)), vec(T - 90, 2 * arch));
    const out = { view, pelvis: root, neck, head, spine, torsoAngle: T };

    if (view === 'side') {
        const onSpine = spinePoint(root, spine, neck, (torsoLen - B.shoulderDrop) / torsoLen);
        const shoulder = pose.shoulderShift ? add(onSpine, pose.shoulderShift) : onSpine;
        out.shoulder = shoulder;
        const arms = { near: pose.arms.near, far: pose.arms.far ?? pose.arms.near };
        const legs = { near: pose.legs.near, far: pose.legs.far ?? pose.legs.near };
        for (const side of ['near', 'far']) {
            const arm = limb(shoulder, arms[side], B.upperArm, B.foreArm, root);
            const leg = limb(root, legs[side], B.thigh, B.shin, root);
            out[side] = {
                shoulder,
                hip: root,
                elbow: arm.joint,
                hand: arm.end,
                knee: leg.joint,
                ankle: leg.end,
                toe: add(leg.end, vec(footAngle(legs[side]), B.foot)),
            };
        }
    } else {
        const across = T + 90; // image-right direction when the torso points up
        const arms = { a: pose.arms.a, b: pose.arms.b ?? mirrorSpec(pose.arms.a, T) };
        const legs = { a: pose.legs.a, b: pose.legs.b ?? mirrorSpec(pose.legs.a, T) };
        for (const [side, sign] of [['a', 1], ['b', -1]]) {
            const shoulder = add(add(neck, vec(across, sign * B.shoulderHalf)), vec(T, -4));
            const hip = add(root, vec(across, sign * B.hipHalf));
            const arm = limb(shoulder, arms[side], B.upperArm, B.foreArm, root);
            const leg = limb(hip, legs[side], B.thigh, B.shin, root);
            out[side] = { shoulder, hip, elbow: arm.joint, hand: arm.end, knee: leg.joint, ankle: leg.end, toe: leg.end };
        }
    }

    if (pose.anchor) {
        const [part, joint] = pose.anchor.joint.split('.');
        const offset = sub(pose.anchor.at, out[part][joint]);
        return translate(out, offset);
    }
    return out;
}

function translate(value, offset) {
    if (Array.isArray(value) && value.length === 2 && typeof value[0] === 'number') return add(value, offset);
    if (value && typeof value === 'object') {
        const copy = {};
        for (const [k, v] of Object.entries(value)) copy[k] = k === 'torsoAngle' || k === 'view' ? v : translate(v, offset);
        return copy;
    }
    return value;
}

/** Linear interpolation of two structurally identical pose objects. */
export function lerpPose(a, b, t) {
    if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
    if (Array.isArray(a)) return a.map((v, i) => lerpPose(v, b[i], t));
    if (a && typeof a === 'object') {
        const out = {};
        for (const key of Object.keys(a)) out[key] = b && key in b ? lerpPose(a[key], b[key], t) : a[key];
        return out;
    }
    return a;
}

export const easeInOut = (t) => 0.5 - Math.cos(Math.PI * t) / 2;

/**
 * Rep timing: quick lift, short hold, slower lowering (controlled eccentric), short pause.
 * Returns progress 0 → 1 → 0 along the keyframes for a time in milliseconds.
 * Moves that start at the top (`downFirst`: squats, lunges, RDLs, push-ups, dips) use
 * TEMPO_DOWN_FIRST: the way to the last keyframe is the slow eccentric, the way back the lift.
 */
export const TEMPO = { lift: 1000, top: 350, lower: 2000, bottom: 450 };
export const TEMPO_DOWN_FIRST = { lift: 2000, top: 300, lower: 1000, bottom: 500 };
export const tempoOf = (def) => def.tempo ?? (def.downFirst ? TEMPO_DOWN_FIRST : TEMPO);
export function repProgress(ms, tempo = TEMPO) {
    const total = tempo.lift + tempo.top + tempo.lower + tempo.bottom;
    let t = ((ms % total) + total) % total;
    if (t < tempo.lift) return easeInOut(t / tempo.lift);
    t -= tempo.lift;
    if (t < tempo.top) return 1;
    t -= tempo.top;
    if (t < tempo.lower) return 1 - easeInOut(t / tempo.lower);
    return 0;
}

/**
 * Timing of one movement. Default: a repetition with TEMPO (or `def.tempo`).
 * `def.loop = ms` plays the keyframes once around in that time (the last frame must
 * look like the first: arm circles, marching); `def.ease` eases each keyframe step.
 */
export function cycleMs(def) {
    if (def.loop) return def.loop;
    const t = tempoOf(def);
    return t.lift + t.top + t.lower + t.bottom;
}

export function progressFor(def, ms) {
    if (!def.loop) return repProgress(ms, tempoOf(def));
    const p = (((ms % def.loop) + def.loop) % def.loop) / def.loop;
    if (!def.ease) return p;
    const steps = def.frames.length - 1;
    const scaled = p * steps;
    const i = Math.floor(scaled);
    return (i + easeInOut(scaled - i)) / steps;
}

/**
 * Phase of a repetition at `ms`: 'to' (moving to the last keyframe), 'hold', 'back', 'pause'.
 * `working` is true while the target muscle shortens under load (the concentric part and the
 * squeeze after it). Loops have no phases (null).
 */
export function phaseAt(def, ms) {
    if (def.loop) return null;
    const t = tempoOf(def);
    let x = ((ms % cycleMs(def)) + cycleMs(def)) % cycleMs(def);
    const phases = [['to', t.lift], ['hold', t.top], ['back', t.lower], ['pause', t.bottom]];
    for (const [name, d] of phases) {
        if (x < d || name === 'pause') {
            const working = def.downFirst ? name === 'back' : name === 'to' || name === 'hold';
            return { name, working, ms: x, duration: d };
        }
        x -= d;
    }
    return null;
}

/** Seconds for a phase label: rounded to half a second ("1 s", "1.5 s", "2 s"). */
export const phaseSeconds = (ms) => `${Math.round(ms / 500) / 2} s`;

/**
 * Path travelled by the moving part (the weight, a hand, a foot or the hips), for the dotted
 * motion arrow. `def.track` picks the point ("near.hand", "pelvis", …; null = no path);
 * otherwise the candidate that travels furthest. Repetitions: start → end. Loops: a closed
 * path when the point circles (arm circles), else the outward half of an out-and-back move.
 */
const TRACK_CANDIDATES = {
    side: ['near.hand', 'far.hand', 'near.ankle', 'far.ankle', 'near.knee', 'pelvis', 'neck'],
    front: ['a.hand', 'a.ankle', 'pelvis', 'neck'],
};

export function pointOf(solved, key) {
    const [a, b] = key.split('.');
    return b ? solved[a][b] : solved[a];
}

const pathLength = (pts) => pts.slice(1).reduce((sum, p, i) => sum + dist(p, pts[i]), 0);
const shoelace = (pts) => pts.reduce((sum, p, i) => { const q = pts[(i + 1) % pts.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

export function motionPath(def, steps = 24) {
    if (def.track === null) return null;
    const keys = def.track ? [def.track] : TRACK_CANDIDATES[def.view];
    const solved = Array.from({ length: steps + 1 }, (_, i) => solvePose(poseAt(def.frames, i / steps), def.view));
    let best = null;
    for (const key of keys) {
        const points = solved.map((s) => pointOf(s, key));
        const length = pathLength(points);
        if (!best || length > best.length) best = { key, points, length };
    }
    if (!best || best.length < 12) return null;
    if (def.loop) {
        if (Math.abs(shoelace(best.points)) > 150) return { kind: 'closed', key: best.key, points: best.points };
        return { kind: 'line', key: best.key, points: best.points.slice(0, steps / 2 + 1) };
    }
    return { kind: 'line', key: best.key, points: best.points };
}

/**
 * Sequences (warm-ups) play several movements in turn: parts = [{ def, cycles, caption? }].
 * Returns the active part and the time inside it.
 */
export function partDuration(part) {
    return cycleMs(part.def) * (part.cycles ?? 1);
}

export function sequenceAt(parts, ms) {
    const total = parts.reduce((sum, part) => sum + partDuration(part), 0);
    let t = ((ms % total) + total) % total;
    for (let index = 0; index < parts.length; index++) {
        const d = partDuration(parts[index]);
        if (t < d || index === parts.length - 1) return { index, ms: t };
        t -= d;
    }
    return { index: 0, ms: 0 };
}

/** Every drawn point of a solved pose (joints plus the head's extent). */
export function posePoints(solved) {
    const pts = [solved.pelvis, solved.neck, add(solved.head, [0, -BONES.head]), add(solved.head, [BONES.head, 0]), add(solved.head, [-BONES.head, 0]),
        add(solved.head, [0, BONES.head])];
    if (solved.spine) pts.push(spinePoint(solved.pelvis, solved.spine, solved.neck, 0.5));
    for (const key of ['near', 'far', 'a', 'b']) {
        if (!solved[key]) continue;
        const L = solved[key];
        pts.push(L.shoulder, L.elbow, L.hand, L.hip, L.knee, L.ankle, L.toe);
    }
    return pts;
}

/**
 * ViewBox that contains the whole movement and the equipment: the standard 240 × 160 frame,
 * enlarged (keeping the 3:2 ratio) only when some pose would leave it.
 */
export function fitViewBox(def, margin = 10) {
    let [x0, y0, x1, y1] = [0, 0, VIEWBOX.width, VIEWBOX.height];
    const grow = ([x, y]) => {
        x0 = Math.min(x0, x - margin); y0 = Math.min(y0, y - margin);
        x1 = Math.max(x1, x + margin); y1 = Math.max(y1, y + margin);
    };
    // A sequence shares one frame, so the figure keeps its size from move to move.
    for (const d of def.parts ? def.parts.map((part) => part.def) : [def]) {
        for (let i = 0; i <= 24; i++) posePoints(solvePose(poseAt(d.frames, i / 24), d.view)).forEach(grow);
        const s = d.scene ?? {};
        for (const [a, b, c, e] of s.pads ?? []) { grow([a, b]); grow([c, e]); }
        if (s.post) { grow([s.post[0], s.post[1]]); grow([s.post[0], s.post[2]]); }
        if (s.block) { grow([s.block[0], s.block[1]]); grow([s.block[0] + s.block[2], s.block[1] + s.block[3]]); }
    }
    // Sequences caption each move in a strip under the floor line.
    if (def.parts) grow([x0 + margin, CAPTION_BASELINE + 4 - margin]);
    let w = x1 - x0;
    let h = y1 - y0;
    if (w / h > 1.5) { const extra = w / 1.5 - h; y0 -= extra / 2; h += extra; }
    else { const extra = h * 1.5 - w; x0 -= extra / 2; w += extra; }
    return [x0, y0, w, h].map((v) => Math.round(v * 10) / 10);
}

/** Pose at progress p ∈ [0, 1] across 2+ keyframes. */
export function poseAt(frames, p) {
    if (frames.length === 1) return frames[0];
    const scaled = Math.max(0, Math.min(1, p)) * (frames.length - 1);
    const i = Math.min(frames.length - 2, Math.floor(scaled));
    return lerpPose(frames[i], frames[i + 1], scaled - i);
}
