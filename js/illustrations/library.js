/**
 * Exercise illustration library (pure data). One definition per seeded exercise slug,
 * the warm-up sequences (WARMUP_SLUGS) shown on the runner's warm-up card and the
 * mobility moves (MOBILITY_SLUGS) of the Recovery & Core sessions.
 *
 * A definition: { view: 'side' | 'front', scene, frames: [start, …, end], weight, caption? }
 *   - frames[0] is the start (stretched) position, the last frame the end (contracted)
 *     position; the animation plays start → end (lift) → start (slower lowering).
 *   - scene: { floor?: y|null, pads?: [[x1,y1,x2,y2]], legs?: [[x,y1,y2]], block?: [x,y,w,h],
 *              post?: [x,y1,y2], backrest?: [x,y1,y2,width] }   (backrest = front-view pad)
 *   - weight: { at: 'hands'|'near'|'both'|'chest'|'hip'|'knees'|'none', shape?: 'end'|'bar'|'vbar' }
 *   - timing (optional, see kinematics.js progressFor): tempo: { lift, top, lower, bottom } ms,
 *     or loop: ms (+ ease) for cyclic moves whose last frame repeats the first;
 *     downFirst: the move starts at the top (squat, lunge, RDL, push-up): slow way down, faster up.
 *   - cue: { to, back, hold? } — words for the phase label ("Press · 1 s", "Lower · 2 s").
 *   - track: point that draws the dotted motion path ('near.hand', 'pelvis', …; null = none).
 * See kinematics.js for the pose format.
 */
import { FLOOR } from './kinematics.js';

const fk = (...a) => ({ a });
const fks = (a, s) => ({ a, s });
const ik = (to, bend = -1, extra = {}) => ({ to, bend, ...extra });
const side = (root, torso, arms, legs, extra = {}) => ({ root, torso, arms, legs, ...extra });

// ---------------------------------------------------------------- equipment

/** Flat bench: pad top at `top`, from x1 to x2. */
function flatBench(x1, x2, top) {
    return { pads: [[x1, top + 4, x2, top + 4]], legs: [[x1 + 10, top + 8, FLOOR], [x2 - 10, top + 8, FLOOR]] };
}

/** Bench with a seat and an inclined back pad (`angle` measured from the seat end). */
function inclineBench(seatX1, seatX2, seatTop, angle, length) {
    const y = seatTop + 4;
    const end = [seatX1 + Math.cos((angle * Math.PI) / 180) * length, y + Math.sin((angle * Math.PI) / 180) * length];
    const mid = [(seatX1 + end[0]) / 2, (y + end[1]) / 2];
    return {
        pads: [[seatX1, y, seatX2, y], [seatX1, y, end[0], end[1]]],
        legs: [[seatX1 + 4, y + 4, FLOOR], [seatX2 - 8, y + 4, FLOOR], [mid[0], mid[1] + 4, FLOOR]],
    };
}

/** Free-standing incline pad for chest-down (prone) exercises. */
function pronePad(x1, y1, x2, y2) {
    const mid = [(x1 + x2) / 2, (y1 + y2) / 2];
    return { pads: [[x1, y1, x2, y2]], legs: [[mid[0], mid[1] + 6, FLOOR], [x1 + 4, y1 + 4, FLOOR]] };
}

// ---------------------------------------------------------------- patterns

const standingIk = { near: ik([122, 144], -1, { foot: 0 }), far: ik([116, 144], -1, { foot: 0 }) };

const W = {
    hands: { at: 'hands', shape: 'end' },
    handsBar: { at: 'hands', shape: 'bar' },
    near: { at: 'near', shape: 'end' },
    both: { at: 'both', shape: 'end' },
    chest: { at: 'chest', shape: 'vbar' },
    hip: { at: 'hip', shape: 'end' },
    knees: { at: 'knees', shape: 'end' },
    none: { at: 'none' },
};

function pressFlat(weight = W.hands) {
    const legs = { near: ik([168, 144]), far: ik([162, 144]) };
    return {
        cue: { to: 'Press', back: 'Lower' },
        view: 'side',
        scene: flatBench(55, 165, 108),
        weight,
        frames: [
            side([140, 101], 180, { near: fk(70, -95) }, legs, { head: 180 }),
            side([140, 101], 180, { near: fk(-90, -90) }, legs, { head: 180 }),
        ],
    };
}

function pressIncline(angle) {
    const legs = { near: ik([158, 144]), far: ik([152, 144]) };
    const torso = -(180 - angle);
    return {
        cue: { to: 'Press', back: 'Lower' },
        view: 'side',
        scene: inclineBench(120, 162, 118, 180 + angle, 74),
        weight: W.hands,
        frames: [
            side([124, 112], torso, { near: fk(86, -80) }, legs),
            side([124, 112], torso, { near: fk(-90, -90) }, legs),
        ],
    };
}

function flyTopView(caption) {
    const legs = { a: fk(82, 72) };
    return {
        cue: { to: 'Bring in', back: 'Open wide' },
        view: 'front',
        caption,
        scene: { floor: null, backrest: [120, 30, 118, 24] },
        weight: W.hands,
        frames: [
            { root: [120, 86], torso: -90, arms: { a: fk(6, 12) }, legs },
            { root: [120, 86], torso: -90, arms: { a: fks([150, 172], [0.38, 0.32]) }, legs },
        ],
    };
}

function rowSupport(nearArmFrames, weight = W.near, cue = { to: 'Row', back: 'Lower' }) {
    const legs = { near: ik([80, 144], -1, { foot: 0 }), far: fk(90, 180, 172) };
    const far = ik([117, 118], -1);
    return {
        cue,
        view: 'side',
        scene: flatBench(36, 150, 118),
        weight,
        frames: nearArmFrames.map((near) => side([78, 83], -15, { near, far }, legs, { head: -15 })),
    };
}

function bentOverRow() {
    const legs = { near: ik([110, 144]), far: ik([104, 144]) };
    return {
        cue: { to: 'Row', back: 'Lower' },
        view: 'side',
        scene: {},
        weight: W.hands,
        frames: [
            side([102, 84], -38, { near: fk(90, 90) }, legs),
            side([102, 84], -38, { near: fk(212, 95) }, legs),
        ],
    };
}

function chestSupportedRow() {
    const legs = { near: ik([40, 144]), far: ik([34, 144]) }; // legs back, toes on the floor
    return {
        cue: { to: 'Row', back: 'Lower' },
        view: 'side',
        scene: pronePad(62, 130, 140, 62),
        weight: W.hands,
        frames: [
            side([84, 108], -40, { near: fk(90, 90) }, legs),
            side([84, 108], -40, { near: fk(214, 96) }, legs),
        ],
    };
}

function pullover() {
    const legs = { near: ik([178, 144]), far: ik([172, 144]) };
    return {
        cue: { to: 'Pull over', back: 'Reach back' },
        view: 'side',
        scene: flatBench(78, 172, 108),
        weight: W.both,
        frames: [
            side([150, 101], 180, { near: fk(165, 170) }, legs, { head: 180 }),
            side([150, 101], 180, { near: fk(280, 264) }, legs, { head: 180 }),
        ],
    };
}

function squat(arms, weight) {
    const legs = { near: ik([122, 144], -1, { foot: 0 }), far: ik([116, 144], -1, { foot: 0 }) };
    return {
        downFirst: true,
        cue: { to: 'Sit down', back: 'Stand up' },
        view: 'side',
        scene: {},
        weight,
        frames: [
            side([120, 82], -88, { near: arms[0] }, legs),
            side([100, 108], -62, { near: arms[1] }, legs),
        ],
    };
}

function bulgarian() {
    const legs = { near: ik([152, 144], -1, { foot: 0 }), far: ik([82, 117], -1, { foot: 186 }) };
    return {
        downFirst: true,
        cue: { to: 'Lower', back: 'Drive up' },
        view: 'side',
        scene: flatBench(26, 86, 118),
        weight: W.hands,
        frames: [
            side([128, 88], -88, { near: fk(90, 90) }, legs),
            side([112, 110], -78, { near: fk(92, 92) }, legs),
        ],
    };
}

function reverseLunge() {
    const front = ik([138, 144], -1, { foot: 0 });
    return {
        downFirst: true,
        cue: { to: 'Step back', back: 'Drive up' },
        view: 'side',
        scene: {},
        weight: W.hands,
        frames: [
            side([132, 82], -90, { near: fk(90, 90) }, { near: front, far: ik([128, 144], -1, { foot: 0 }) }),
            side([126, 92], -88, { near: fk(90, 90) }, { near: front, far: ik([100, 126], -1, { foot: 25 }) }),
            side([114, 110], -84, { near: fk(92, 92) }, { near: front, far: ik([74, 138], -1, { foot: 50 }) }),
        ],
    };
}

function stepUp() {
    const onBench = ik([146, 114], -1, { foot: 0 });
    return {
        cue: { to: 'Step up', back: 'Step down' },
        view: 'side',
        scene: flatBench(130, 194, 118),
        weight: W.hands,
        frames: [
            side([108, 84], -84, { near: fk(92, 90) }, { near: onBench, far: ik([104, 144], -1, { foot: 0 }) }),
            side([144, 58], -88, { near: fk(90, 90) }, { near: onBench, far: ik([156, 98], -1, { foot: 30 }) }),
        ],
    };
}

function hinge(legs, startRoot, endRoot, endTorso, extraFar) {
    const frames = [
        side(startRoot, -90, { near: fk(90, 90) }, legs),
        side(endRoot, endTorso, { near: fk(90, 90) }, legs),
    ];
    if (extraFar) frames.forEach((f, i) => (f.legs = { ...f.legs, far: extraFar[i] }));
    return { view: 'side', downFirst: true, cue: { to: 'Hips back', back: 'Stand tall' }, scene: {}, weight: W.hands, frames };
}

function hipThrust({ floorBridge = false, oneLeg = false } = {}) {
    const near = ik([152, 144], -1, { foot: 0 });
    const far = oneLeg ? null : ik([146, 144], -1, { foot: 0 });
    const arms = { near: ik([-4, -10], 1, { rel: true }) };
    const legsA = { near, far: oneLeg ? fk(-38, 42, 0) : far };
    const legsB = { near, far: oneLeg ? fk(-58, 28, 0) : far };
    const cue = { to: 'Hips up', back: 'Lower' };
    if (floorBridge) {
        return {
            cue,
            view: 'side',
            scene: {},
            weight: W.hip,
            frames: [
                side([112, 136], 180, arms, legsA, { head: 180 }),
                side([114, 114], 158, arms, legsB, { head: 175 }),
            ],
        };
    }
    return {
        cue,
        view: 'side',
        scene: flatBench(14, 74, 112),
        weight: W.hip,
        frames: [
            side([108, 130], 194, arms, legsA, { head: 200 }),
            side([112, 104], 181, arms, legsB, { head: 185 }),
        ],
    };
}

const seatedLegs = { a: fks([98, 90], [0.35, 1]) };
const standingLegs = { a: fk(93, 90) };
const seatScene = { floor: FLOOR, backrest: [120, 46, 106, 30], pads: [[94, 112, 146, 112]], legs: [[98, 114, FLOOR], [142, 114, FLOOR]] };

function frontPress(seated, frames, weight = W.handsBar) {
    return {
        cue: { to: 'Press', back: 'Lower' },
        view: 'front',
        scene: seated ? seatScene : {},
        weight,
        frames: frames.map((a) => ({ root: seated ? [120, 104] : [120, 82], torso: -90, arms: { a }, legs: seated ? seatedLegs : standingLegs })),
    };
}

function lateral(seated) {
    return { ...frontPress(seated, [fk(84, 88), fk(-2, 4)], W.hands), cue: { to: 'Raise', back: 'Lower' } };
}

function leanAway() {
    return {
        cue: { to: 'Raise', back: 'Lower' },
        view: 'front',
        scene: { post: [78, 36, FLOOR] },
        weight: { at: 'a', shape: 'end' },
        frames: [
            { root: [124, 82], torso: -82, arms: { a: fk(88, 90), b: ik([80, 66], 1) }, legs: { a: fk(96, 90), b: fk(88, 92) } },
            { root: [124, 82], torso: -82, arms: { a: fk(-10, -4), b: ik([80, 66], 1) }, legs: { a: fk(96, 90), b: fk(88, 92) } },
        ],
    };
}

function reverseFly(kind) {
    const prone = kind !== 'bent';
    const endArm = kind === 'y' ? fk(-36, -40) : fk(-4, 2);
    const base = { root: prone ? [120, 104] : [120, 96], torso: -90, torsoScale: 0.62, legs: { a: prone ? fk(93, 90) : fks([97, 86], [0.85, 1]) } };
    return {
        cue: { to: 'Raise', back: 'Lower' },
        view: 'front',
        caption: prone ? 'Chest on the incline pad' : 'Hinged forward',
        scene: prone ? { backrest: [120, 56, 112, 34] } : {},
        weight: W.hands,
        frames: [{ ...base, arms: { a: fk(98, 95) } }, { ...base, arms: { a: endArm } }],
    };
}

/** Shrug: arms hang straight, the shoulders lift toward the ears and lower slowly. */
function shrug() {
    const at = (dy) => side([120, 82], -90, { near: fk(90, 90) }, standingIk, { shoulderShift: [0, dy] });
    return {
        cue: { to: 'Shrug up', back: 'Lower', hold: 'Hold' },
        track: 'near.shoulder',
        view: 'side',
        tempo: { lift: 800, top: 600, lower: 1300, bottom: 300 },
        weight: W.hands,
        frames: [at(0), at(-9)],
    };
}

function standingCurl(weight = W.hands) {
    const legs = { near: ik([122, 144]), far: ik([116, 144]) };
    return {
        cue: { to: 'Curl', back: 'Lower' },
        view: 'side',
        scene: {},
        weight,
        frames: [side([120, 82], -90, { near: fk(90, 90) }, legs), side([120, 82], -90, { near: fk(97, -62) }, legs)],
    };
}

function inclineCurl() {
    const legs = { near: ik([160, 144]), far: ik([154, 144]) };
    return {
        cue: { to: 'Curl', back: 'Lower' },
        view: 'side',
        scene: inclineBench(118, 162, 118, 235, 76),
        weight: W.hands,
        frames: [side([122, 112], -125, { near: fk(90, 90) }, legs), side([122, 112], -125, { near: fk(93, -42) }, legs)],
    };
}

function spiderCurl() {
    const legs = { near: ik([58, 144]), far: ik([52, 144]) };
    return {
        cue: { to: 'Curl', back: 'Lower' },
        view: 'side',
        scene: pronePad(64, 116, 132, 50),
        weight: W.hands,
        frames: [side([82, 100], -45, { near: fk(90, 90) }, legs), side([82, 100], -45, { near: fk(90, -58) }, legs)],
    };
}

function concentrationCurl() {
    const legs = { near: ik([140, 144]), far: ik([134, 144]) };
    const far = fk(42, 62);
    return {
        cue: { to: 'Curl', back: 'Lower' },
        view: 'side',
        scene: flatBench(56, 128, 116),
        weight: W.near,
        frames: [side([98, 108], -58, { near: fk(98, 92), far }, legs), side([98, 108], -58, { near: fk(98, -78), far }, legs)],
    };
}

function overheadExtension() {
    const legs = { near: ik([152, 144]), far: ik([146, 144]) };
    return {
        cue: { to: 'Extend', back: 'Lower' },
        view: 'side',
        scene: { pads: [[104, 122, 150, 122], [106, 122, 106, 52]], legs: [[110, 126, FLOOR], [146, 126, FLOOR]] },
        weight: W.both,
        frames: [side([114, 112], -90, { near: fk(-96, 104) }, legs), side([114, 112], -90, { near: fk(-96, 268) }, legs)],
    };
}

function lyingExtension() {
    const legs = { near: ik([168, 144]), far: ik([162, 144]) };
    return {
        cue: { to: 'Extend', back: 'Lower' },
        view: 'side',
        scene: flatBench(55, 165, 108),
        weight: W.hands,
        frames: [
            side([140, 101], 180, { near: fk(-100, 170) }, legs, { head: 180 }),
            side([140, 101], 180, { near: fk(-100, 266) }, legs, { head: 180 }),
        ],
    };
}

function benchDips() {
    const arms = { near: ik([92, 108], 1), far: ik([88, 108], 1) };
    const legs = { near: ik([156, 140], -1, { foot: -62 }), far: ik([150, 140], -1, { foot: -62 }) };
    return {
        downFirst: true,
        cue: { to: 'Lower', back: 'Push up' },
        view: 'side',
        scene: flatBench(24, 96, 108),
        weight: W.none,
        frames: [side([104, 108], -92, arms, legs), side([101, 128], -96, arms, legs)],
    };
}

function pushUp() {
    const arms = { near: ik([126, 144], 1), far: ik([122, 144], 1) };
    const legs = { near: ik([30, 138], -1, { foot: 75 }), far: ik([30, 138], -1, { foot: 75 }) };
    return {
        downFirst: true,
        cue: { to: 'Lower', back: 'Push up' },
        view: 'side',
        scene: {},
        weight: W.none,
        frames: [side([86, 114], -14, arms, legs), side([90, 128], -4, arms, legs)], // hips stay on an arc round the feet: legs straight
    };
}

function calfRaise({ oneLeg = false } = {}) {
    const frame = (footAngle) => ({
        root: [0, 0],
        torso: -90,
        arms: oneLeg ? { near: fk(90, 90), far: fk(-12, -18) } : { near: fk(90, 90) },
        legs: oneLeg ? { near: fk(90, 90, footAngle), far: fk(96, 148, 170) } : { near: fk(90, 90, footAngle) },
        anchor: { joint: 'near.toe', at: [128, 128] },
    });
    return {
        cue: { to: 'Rise', back: 'Lower' },
        view: 'side',
        scene: { block: [120, 128, 54, 20], ...(oneLeg ? { post: [176, 40, FLOOR] } : {}) },
        weight: oneLeg ? W.near : W.hands,
        frames: [frame(-25), frame(52)],
    };
}

function seatedCalf() {
    const frame = (thigh, foot) => ({
        root: [0, 0],
        torso: -90,
        arms: { near: fk(62, 52) },
        legs: { near: fk(thigh, 90, foot) },
        anchor: { joint: 'near.toe', at: [130, 136] },
    });
    return {
        cue: { to: 'Rise', back: 'Lower' },
        view: 'side',
        scene: { ...flatBench(36, 104, 112), block: [120, 136, 46, 12] },
        weight: W.knees,
        frames: [frame(2, -22), frame(-12, 46)],
    };
}

function reverseCrunch() {
    const arms = { near: fk(172, 104) };
    return {
        cue: { to: 'Curl up', back: 'Lower' },
        view: 'side',
        scene: flatBench(40, 150, 112),
        weight: W.none,
        frames: [
            side([122, 105], 180, arms, { near: fk(-88, 0, -10) }, { head: 180 }),
            side([118, 97], 170, arms, { near: fk(-130, -48, -48) }, { head: 182 }),
        ],
    };
}

function legRaise() {
    const arms = { near: fk(172, 104) };
    return {
        cue: { to: 'Raise legs', back: 'Lower' },
        view: 'side',
        scene: flatBench(40, 150, 112),
        weight: W.none,
        frames: [
            side([122, 105], 180, arms, { near: fk(-4, -2, -70) }, { head: 180 }),
            side([122, 105], 180, arms, { near: fk(-92, -94, -170) }, { head: 180 }),
        ],
    };
}

function deadBug() {
    const tabletop = fk(-90, 0, -30);
    return {
        cue: { to: 'Extend', back: 'Return' },
        view: 'side',
        scene: {},
        weight: W.none,
        frames: [
            side([136, 137], 180, { near: fk(-90, -90), far: fk(-90, -90) }, { near: tabletop, far: tabletop }, { head: 180 }),
            side([136, 137], 180, { near: fk(-176, -178), far: fk(-90, -90) }, { near: tabletop, far: fk(-6, -3, -70) }, { head: 180 }),
        ],
    };
}

// ---------------------------------------------------------------- warm-up movements (no equipment)

const WARM_TEMPO = { lift: 1200, top: 200, lower: 900, bottom: 300 }; // down-first: 1.2 s down, 0.9 s up

/** Brisk march on the spot: knees up alternately, arms swing opposite. */
function march() {
    const down = (s = 0) => fk(90 + s, 90, 0);
    const up = fk(20, 100, 30);
    const armBack = fk(112, 96);
    const armFwd = fk(62, -15);
    const neutral = side([120, 82], -88, { near: fk(92, 86), far: fk(88, 92) }, { near: down(), far: down(2) });
    return {
        track: null,
        view: 'side',
        loop: 1100,
        ease: true,
        frames: [
            neutral,
            side([120, 82], -88, { near: armBack, far: armFwd }, { near: up, far: down(2) }),
            neutral,
            side([120, 82], -88, { near: armFwd, far: armBack }, { near: down(), far: up }),
            neutral,
        ],
    };
}

/** Easy (step-out) jumping jack, front view: feet stay on the floor. */
function jumpingJack() {
    return {
        view: 'front',
        loop: 1000,
        ease: true,
        frames: [
            { root: [120, 82], torso: -90, arms: { a: fk(84, 88) }, legs: { a: fk(93, 90) } },
            { root: [120, 83.6], torso: -90, arms: { a: fk(-58, -72) }, legs: { a: fk(76, 78) } },
            { root: [120, 82], torso: -90, arms: { a: fk(84, 88) }, legs: { a: fk(93, 90) } },
        ],
    };
}

/** Big straight-arm circles (side view): forward = down → front → up → back. */
function armCircles(direction = 1) {
    const angles = [90, 0, -90, -180, -270].map((a) => (direction > 0 ? a : 180 - a));
    return {
        view: 'side',
        loop: 1500,
        frames: angles.map((a) => side([120, 82], -90, { near: fk(a, a) }, standingIk)),
    };
}

/** Shoulder rolls: the shoulder travels up, back, down and forward. */
function shoulderRolls() {
    const at = (shift) => side([120, 82], -90, { near: fk(90, 90) }, standingIk, { shoulderShift: shift });
    return {
        track: 'near.shoulder',
        view: 'side',
        loop: 1500,
        frames: [at([4, 0]), at([0, -6]), at([-4, 0]), at([0, 2.5]), at([4, 0])],
    };
}

function bodyweightSquat() {
    return { ...squat([fk(90, 90), fk(2, 0)], W.none), tempo: WARM_TEMPO };
}

/** Bodyweight hip hinge: hips travel back, hands slide down the thighs. */
function hipHinge() {
    const legs = { near: ik([114, 144]), far: ik([108, 144]) };
    const arms = { near: fk(90, 90) };
    return {
        view: 'side',
        downFirst: true,
        cue: { to: 'Hips back', back: 'Stand tall' },
        tempo: WARM_TEMPO,
        frames: [side([112, 82], -90, arms, legs), side([88, 88], -12, arms, legs)],
    };
}

// On hands and knees: knees under the hips, hands under the shoulders.
const quadruped = (arms, extra) => side([96, 112], -14, arms, { near: fk(90, 180, 180), far: fk(92, 180, 180) }, extra);
const plantedHands = { near: ik([135, 144], 1), far: ik([131, 144], 1) };

/** Cat-cow: the spine sags with the head up, then rounds with the head down. */
function catCow() {
    return {
        cue: { to: 'Round', back: 'Arch', hold: 'Hold' },
        track: null,
        view: 'side',
        tempo: { lift: 1600, top: 500, lower: 1600, bottom: 500 },
        frames: [
            quadruped(plantedHands, { arch: -6, head: -30 }),
            quadruped(plantedHands, { arch: 9, head: 65 }),
        ],
    };
}

/** Quadruped thoracic rotation: the near hand threads under the chest, then opens up to the ceiling; eyes follow. */
function thoracicRotation() {
    const far = ik([131, 144], 1);
    return {
        cue: { to: 'Reach up', back: 'Return', hold: 'Hold' },
        view: 'side',
        tempo: { lift: 1300, top: 500, lower: 1300, bottom: 400 },
        frames: [
            quadruped({ near: ik([135, 144], 1), far }, { head: 55 }),
            quadruped({ near: ik([120, 118], 1), far }, { head: 75 }),
            quadruped({ near: ik([128, 58], 1), far }, { head: -60 }),
        ],
    };
}

/** Warm-up checklist illustrations (config/workout.php → warmup.checklist.*.illustration). */
const WARMUPS = {
    'warmup-pulse': () => [
        { caption: 'March', cycles: 4, def: march() },
        { caption: 'Jumping jacks', cycles: 5, def: jumpingJack() },
    ],
    'warmup-shoulders': () => [
        { caption: 'Arm circles · forward', cycles: 3, muscle: 'shoulders', def: armCircles(1) },
        { caption: 'Arm circles · backward', cycles: 3, muscle: 'shoulders', def: armCircles(-1) },
        { caption: 'Shoulder rolls', cycles: 3, muscle: 'shoulders', def: shoulderRolls() },
    ],
    'warmup-legs': () => [
        { caption: 'Bodyweight squat', cycles: 2, muscle: 'quads', def: bodyweightSquat() },
        { caption: 'Hip hinge', cycles: 2, muscle: 'hamstrings', def: hipHinge() },
    ],
    'warmup-spine': () => [
        { caption: 'Cat-cow', cycles: 2, muscle: 'back', def: catCow() },
        { caption: 'Thoracic rotation', cycles: 2, muscle: 'back', def: thoracicRotation() },
    ],
};

export const WARMUP_SLUGS = Object.keys(WARMUPS);

// ---------------------------------------------------------------- mobility (Recovery & Core sessions)

const HOLD_TEMPO = { lift: 1600, top: 1500, lower: 1300, bottom: 500 };

/** Half-kneeling hip-flexor stretch: back knee down, hips shift forward, same-side arm reaches up. */
function hipFlexorStretch() {
    const front = ik([156, 144], -1, { foot: 0 });
    return {
        cue: { to: 'Hips forward', back: 'Ease back', hold: 'Hold' },
        track: 'pelvis',
        view: 'side',
        tempo: HOLD_TEMPO,
        frames: [
            // back thigh reaches the knee on the floor at about [110, 143]; the shin lies flat behind it
            side([118, 112], -90, { near: fk(92, 86), far: fk(88, 86) }, { near: front, far: fk(104.5, 180, 180) }),
            side([126, 115.5], -92, { near: fk(92, 86), far: fk(-88, -90) }, { near: front, far: fk(120.2, 180, 180) }),
        ],
    };
}

/** Bird dog: from hands and knees, reach one arm forward and the opposite leg back, level. */
function birdDog() {
    const planted = ik([135, 144], 1);
    const kneel = fk(90, 180, 180);
    return {
        cue: { to: 'Reach long', back: 'Return', hold: 'Hold' },
        view: 'side',
        tempo: { lift: 1300, top: 1200, lower: 1300, bottom: 400 },
        frames: [
            side([96, 112], -14, { near: ik([135, 144], 1), far: planted }, { near: kneel, far: fk(92, 180, 180) }),
            side([96, 112], -14, { near: ik([178, 96], 1), far: planted }, { near: kneel, far: fk(176, 178, 95) }),
        ],
    };
}

const MOBILITY = {
    'mobility-walk': () => march(),
    'mobility-cat-cow': () => catCow(),
    'mobility-thoracic-rotation': () => thoracicRotation(),
    'mobility-hip-flexor': () => hipFlexorStretch(),
    'mobility-bird-dog': () => birdDog(),
};

export const MOBILITY_SLUGS = Object.keys(MOBILITY);

// ---------------------------------------------------------------- slug map

const LIBRARY = {
    'flat-db-bench-press': () => pressFlat(),
    'neutral-grip-db-press': () => pressFlat(W.handsBar),
    'db-squeeze-press': () => pressFlat(W.handsBar),
    'incline-db-press': () => pressIncline(30),
    'low-incline-db-press': () => pressIncline(15),
    'flat-db-fly': () => flyTopView('Top view'),
    'incline-db-fly': () => flyTopView('Top view · 30° bench'),
    'db-pullover': () => pullover(),
    'one-arm-db-row': () => rowSupport([fk(90, 90), fk(205, 95)]),
    'db-kickback': () => rowSupport([fk(176, 90), fk(176, 178)], W.near, { to: 'Extend', back: 'Return' }),
    'bent-over-db-row': () => bentOverRow(),
    'chest-supported-incline-row': () => chestSupportedRow(),
    'goblet-squat': () => squat([fk(100, -55), fk(66, -82)], W.chest),
    'db-front-squat': () => squat([fk(25, -150), fk(45, -128)], W.hands),
    'db-squat': () => squat([fk(90, 90), fk(90, 90)], W.hands),
    'bulgarian-split-squat': () => bulgarian(),
    'db-reverse-lunge': () => reverseLunge(),
    'bench-step-up': () => stepUp(),
    'db-romanian-deadlift': () => hinge({ near: ik([114, 144]), far: ik([108, 144]) }, [112, 82], [88, 88], -10),
    'staggered-stance-rdl': () => hinge({ near: ik([118, 144]), far: ik([96, 140], -1, { foot: 50 }) }, [110, 84], [88, 90], -12),
    'single-leg-rdl': () => hinge({ near: ik([114, 144]) }, [112, 82], [90, 90], -6, [fk(92, 90, 0), fk(176, 180, 90)]),
    'db-hip-thrust': () => hipThrust(),
    'single-leg-hip-thrust': () => hipThrust({ oneLeg: true }),
    'db-glute-bridge': () => hipThrust({ floorBridge: true }),
    'seated-db-shoulder-press': () => frontPress(true, [fk(8, -90), fk(-58, -98)]),
    'standing-db-shoulder-press': () => frontPress(false, [fk(8, -90), fk(-58, -98)]),
    'seated-arnold-press': () => frontPress(true, [fks([80, -100], [0.45, 1]), fk(10, -88), fk(-60, -96)]),
    'db-lateral-raise': () => lateral(false),
    'seated-db-lateral-raise': () => lateral(true),
    'lean-away-lateral-raise': () => leanAway(),
    'prone-reverse-fly': () => reverseFly('prone'),
    'bent-over-reverse-fly': () => reverseFly('bent'),
    'incline-y-raise': () => reverseFly('y'),
    'standing-db-curl': () => standingCurl(),
    'hammer-curl': () => standingCurl(W.handsBar),
    'alternating-db-curl': () => ({ ...standingCurl(), caption: 'One arm, then the other' }),
    'db-shrug': () => shrug(),
    'incline-db-curl': () => inclineCurl(),
    'spider-curl': () => spiderCurl(),
    'concentration-curl': () => concentrationCurl(),
    'overhead-db-triceps-extension': () => overheadExtension(),
    'lying-db-triceps-extension': () => lyingExtension(),
    'bench-dips': () => benchDips(),
    'push-up': () => pushUp(),
    'close-grip-push-up': () => pushUp(),
    'standing-calf-raise': () => calfRaise(),
    'single-leg-calf-raise': () => calfRaise({ oneLeg: true }),
    'seated-db-calf-raise': () => seatedCalf(),
    'reverse-crunch-bench': () => reverseCrunch(),
    'bench-leg-raise': () => legRaise(),
    'dead-bug': () => deadBug(),
};

export const ILLUSTRATED_SLUGS = Object.keys(LIBRARY);

const normalise = (def) => ({ weight: W.none, ...def, scene: { floor: FLOOR, ...(def.scene ?? {}) } });

/**
 * Definition for an exercise or mobility slug, or for a warm-up slug — a sequence
 * `{ parts: [{ def, cycles, caption, muscle? }] }` whose moves play in turn.
 */
export function definition(slug) {
    if (WARMUPS[slug]) return { parts: WARMUPS[slug]().map((part) => ({ ...part, def: normalise(part.def) })) };
    const build = LIBRARY[slug] ?? MOBILITY[slug];
    return build ? normalise(build()) : null;
}
