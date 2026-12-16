/**
 * Renders exercise and warm-up illustrations as inline SVG (local, CSP-safe: attributes
 * only, colours from CSS classes) and animates them with one shared requestAnimationFrame
 * loop. Off-screen illustrations pause.
 *
 * The figure is a filled "mannequin": tapered limbs with muscle bulges, a shaped torso
 * that follows the spine curve, shorts, shoes and a head whose hair shows which way it
 * faces. Far-side limbs are a darker shade (not see-through). The target muscle is a
 * glowing shape that brightens while it works. A dotted arrow shows the path of the
 * weight (or the moving hand/foot/hips) and a label names the phase ("Press · 1 s",
 * "Squeeze", "Lower · 2 s"). Tap the picture (or the pause button) to pause.
 *
 * With reduced motion (Me → Motion, see lib/motion.js) or animate:false, a static image
 * shows the start position as a faint ghost and the end position solid, with the path.
 * Warm-up sequences play their moves in turn, each with a caption under the floor.
 */
import { h, icon, svgEl } from '../lib/dom.js';
import { reducedMotion } from '../lib/motion.js';
import {
    add, CAPTION_BASELINE, FLOOR, fitViewBox, motionPath, phaseAt, phaseSeconds, poseAt,
    posePoints, progressFor, sequenceAt, solvePose, spinePoint, sub, tempoOf, vec,
} from './kinematics.js';
import { definition } from './library.js';

// ---------------------------------------------------------------- shared animation loop

const running = new Set();
let frameRequest = null;
const epoch = performance.now();
const clockMs = () => performance.now() - epoch;

const observer = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver((entries) => {
        for (const entry of entries) {
            const ill = entry.target.__illustration;
            if (ill) ill.visible = entry.isIntersecting;
        }
        schedule();
    }, { rootMargin: '40px' })
    : null;

function schedule() {
    if (frameRequest === null && [...running].some((i) => i.visible && !i.paused)) frameRequest = requestAnimationFrame(tick);
}

function tick(now) {
    frameRequest = null;
    for (const ill of running) {
        if (!ill.svg.isConnected) {
            running.delete(ill);
            observer?.unobserve(ill.svg);
            continue;
        }
        if (ill.visible && !ill.paused) ill.step(now - epoch + ill.offset);
    }
    schedule();
}

// ---------------------------------------------------------------- geometry helpers

const r1 = (n) => Math.round(n * 10) / 10;
const pt = (p) => `${r1(p[0])} ${r1(p[1])}`;
const lerp2 = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
const shift = (p, n, k) => [p[0] + n[0] * k, p[1] + n[1] * k];
const angleOf = (p, q) => (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;

function unit(p, q) {
    const d = sub(q, p);
    const len = Math.hypot(d[0], d[1]) || 1;
    return [d[0] / len, d[1] / len];
}

/**
 * Tapered capsule from p (radius ra) to q (radius rb). `bulge` = [front, back]: extra
 * thickness on the −n side (front of a limb) and the +n side (back), n = direction + 90°.
 */
function capsule(p, q, ra, rb, bulge = [0, 0]) {
    const u = unit(p, q);
    const n = [-u[1], u[0]];
    const m = lerp2(p, q, 0.45);
    const rm = ra + (rb - ra) * 0.45;
    const a1 = shift(p, n, ra);
    const b1 = shift(q, n, rb);
    const b2 = shift(q, n, -rb);
    const a2 = shift(p, n, -ra);
    const c1 = shift(m, n, rm + 2 * bulge[1]);
    const c2 = shift(m, n, -(rm + 2 * bulge[0]));
    return `M${pt(a1)}Q${pt(c1)} ${pt(b1)}A${r1(rb)} ${r1(rb)} 0 0 0 ${pt(b2)}Q${pt(c2)} ${pt(a2)}A${r1(ra)} ${r1(ra)} 0 0 0 ${pt(a1)}Z`;
}

const catmull = (p0, p1, p2, p3) => `C${pt([p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6])} ${pt([p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6])} ${pt(p2)}`;

/** Smooth closed outline through points (Catmull-Rom → cubic Bézier). */
function smoothClosed(points) {
    const n = points.length;
    let d = `M${pt(points[0])}`;
    for (let i = 0; i < n; i++) d += catmull(points[(i - 1 + n) % n], points[i], points[(i + 1) % n], points[(i + 2) % n]);
    return `${d}Z`;
}

/** Smooth open curve through points. */
function smoothOpen(points) {
    const last = points.length - 1;
    let d = `M${pt(points[0])}`;
    for (let i = 0; i < last; i++) d += catmull(points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(last, i + 2)]);
    return d;
}

/** Unit normal of the spine curve at t (points to the front of the body). */
function spineNormal(P, t) {
    const d = [
        2 * (1 - t) * (P.spine[0] - P.pelvis[0]) + 2 * t * (P.neck[0] - P.spine[0]),
        2 * (1 - t) * (P.spine[1] - P.pelvis[1]) + 2 * t * (P.neck[1] - P.spine[1]),
    ];
    const len = Math.hypot(d[0], d[1]) || 1;
    return [-d[1] / len, d[0] / len];
}

// [t along the spine, front depth, back depth]: chest deeper than the waist.
const TORSO_SIDE = [[0, 6.8, 6.8], [0.16, 6.4, 6.4], [0.36, 6, 5.6], [0.56, 6.8, 5.6], [0.74, 8, 6], [0.9, 7.4, 6], [1, 4.4, 4.4]];
// [t along the torso axis, half width]: hips, waist, chest, shoulders, neck.
const TORSO_FRONT = [[0, 11], [0.2, 10.2], [0.42, 9.8], [0.64, 11.6], [0.82, 13.8], [0.92, 14.6], [1, 6.5]];

function torsoSidePath(P) {
    const front = TORSO_SIDE.map(([t, f]) => shift(spinePoint(P.pelvis, P.spine, P.neck, t), spineNormal(P, t), f));
    const back = TORSO_SIDE.map(([t, , b]) => shift(spinePoint(P.pelvis, P.spine, P.neck, t), spineNormal(P, t), -b)).reverse();
    return smoothClosed([...front, ...back]);
}

function torsoFrontPath(P) {
    const across = vec(P.torsoAngle + 90, 1);
    const right = TORSO_FRONT.map(([t, w]) => shift(lerp2(P.pelvis, P.neck, t), across, w));
    const left = TORSO_FRONT.map(([t, w]) => shift(lerp2(P.pelvis, P.neck, t), across, -w)).reverse();
    return smoothClosed([...right, ...left]);
}

/** Hair cap over the back and top of the head, so the face direction is readable. */
function hairPath(c, head, view) {
    const r = 8.7;
    const [a0, a1, k] = view === 'side' ? [head - 140, head + 35, 5.5] : [head - 84, head + 84, 4.5];
    const s = add(c, vec(a0, r));
    const e = add(c, vec(a1, r));
    return `M${pt(s)}A${r} ${r} 0 0 1 ${pt(e)}Q${pt(add(c, vec((a0 + a1) / 2, k)))} ${pt(s)}Z`;
}

const el = (tag, cls, attrs = {}) => svgEl(tag, { class: cls, ...attrs });

// ---------------------------------------------------------------- scene

function drawScene(parent, scene, box, shadow) {
    const g = el('g', 'illo-scene');
    if (scene.floor) g.append(el('line', 'illo-floor', { x1: box[0] + 6, y1: scene.floor, x2: box[0] + box[2] - 6, y2: scene.floor }));
    if (shadow) g.append(el('ellipse', 'illo-shadow', { cx: r1(shadow[0]), cy: FLOOR, rx: r1(shadow[1]), ry: 3.2 }));
    if (scene.backrest) {
        const [x, y1, y2, w] = scene.backrest;
        g.append(el('rect', 'illo-backrest', { x: x - w / 2, y: y1, width: w, height: y2 - y1, rx: 8 }));
    }
    for (const [x, y1, y2] of scene.legs ?? []) {
        g.append(el('line', 'illo-bench-leg', { x1: x, y1, x2: x, y2: y2 - 1 }));
        if (y2 >= FLOOR - 1) g.append(el('line', 'illo-bench-foot', { x1: x - 5, y1: y2 - 1, x2: x + 5, y2: y2 - 1 }));
    }
    for (const [x1, y1, x2, y2] of scene.pads ?? []) {
        g.append(el('line', 'illo-pad', { x1, y1, x2, y2 }));
        const u = unit([x1, y1], [x2, y2]);
        let n = [-u[1], u[0]];
        if (n[1] > 0 || (n[1] === 0 && n[0] > 0)) n = [-n[0], -n[1]]; // highlight on the upper face
        const a = shift([x1, y1], n, 2.3);
        const b = shift([x2, y2], n, 2.3);
        g.append(el('line', 'illo-pad-hl', { x1: r1(a[0]), y1: r1(a[1]), x2: r1(b[0]), y2: r1(b[1]) }));
    }
    if (scene.block) {
        const [x, y, w, hgt] = scene.block;
        g.append(el('rect', 'illo-block', { x, y, width: w, height: hgt, rx: 3 }));
        g.append(el('line', 'illo-pad-hl', { x1: x + 3, y1: y + 1.6, x2: x + w - 3, y2: y + 1.6 }));
    }
    if (scene.post) {
        const [x, y1, y2] = scene.post;
        g.append(el('line', 'illo-post', { x1: x, y1, x2: x, y2 }));
        g.append(el('line', 'illo-bench-foot', { x1: x - 7, y1: y2 - 1, x2: x + 7, y2: y2 - 1 }));
    }
    parent.append(g);
}

/** Contact shadow under everything that touches the floor (over the whole movement). */
function shadowFor(def) {
    if (!def.scene.floor) return null;
    const xs = [];
    for (const f of [def.frames[0], def.frames[def.frames.length - 1]]) {
        for (const p of posePoints(solvePose(f, def.view))) if (p[1] > FLOOR - 16) xs.push(p[0]);
    }
    for (const [x, , y2] of def.scene.legs ?? []) if (y2 >= FLOOR - 1) xs.push(x - 5, x + 5);
    if (def.scene.post) xs.push(def.scene.post[0]);
    if (def.scene.block) xs.push(def.scene.block[0], def.scene.block[0] + def.scene.block[2]);
    if (!xs.length) return null;
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    return [(lo + hi) / 2, (hi - lo) / 2 + 9];
}

// ---------------------------------------------------------------- motion path

function buildPath(def) {
    const path = motionPath(def);
    if (!path) return null;
    const g = el('g', 'illo-motion');
    const pts = path.points;
    g.append(el('path', 'illo-path', { d: path.kind === 'closed' ? smoothClosed(pts.slice(0, -1)) : smoothOpen(pts) }));
    const arrow = (at, dir) => {
        const u = unit([0, 0], dir);
        const n = [-u[1], u[0]];
        const tip = shift(at, u, 3.2);
        const base = shift(at, u, -3);
        const a = el('path', 'illo-arrow', { d: `M${pt(tip)}L${pt(shift(base, n, 3.4))}L${pt(shift(base, n, -3.4))}Z` });
        g.append(a);
        return a;
    };
    const last = pts.length - 1;
    if (path.kind === 'closed') {
        const i = Math.round(last / 4);
        arrow(pts[i], sub(pts[i + 1], pts[i - 1])).classList.add('is-on');
        return { g, update: () => {} };
    }
    const end = arrow(pts[last], sub(pts[last], pts[last - 1]));
    const start = arrow(pts[0], sub(pts[0], pts[1]));
    return {
        g,
        update: (towardEnd) => {
            end.classList.toggle('is-on', towardEnd);
            start.classList.toggle('is-on', !towardEnd);
        },
    };
}

// ---------------------------------------------------------------- figure

/** Muscle highlight shapes for the target muscle: { layer, shapes: [P → [centre, angle, rx, ry]] }. */
function muscleShapes(muscle, view) {
    const torsoSeg = (t0, t1, side, offset, ry) => (P) => {
        const a = spinePoint(P.pelvis, P.spine, P.neck, t0);
        const b = spinePoint(P.pelvis, P.spine, P.neck, t1);
        const tm = (t0 + t1) / 2;
        const c = shift(spinePoint(P.pelvis, P.spine, P.neck, tm), spineNormal(P, tm), side * offset);
        return [c, angleOf(a, b), Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, ry];
    };
    const limbSeg = (key, from, to, t0, t1, side, offset, ry) => (P) => {
        const L = P[key];
        const a = lerp2(L[from], L[to], t0);
        const b = lerp2(L[from], L[to], t1);
        const u = unit(L[from], L[to]);
        const c = shift(lerp2(a, b, 0.5), [-u[1], u[0]], side * offset);
        return [c, angleOf(a, b), Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, ry];
    };
    const deltoid = (key) => (P) => {
        const L = P[key];
        return [shift(L.shoulder, unit(L.shoulder, L.elbow), 3), angleOf(L.shoulder, L.elbow), 5.2, 4.3];
    };
    const axisSeg = (t0, t1, across, ry) => (P) => {
        const a = lerp2(P.pelvis, P.neck, t0);
        const b = lerp2(P.pelvis, P.neck, t1);
        return [shift(lerp2(a, b, 0.5), vec(P.torsoAngle + 90, 1), across), angleOf(a, b), Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, ry];
    };
    if (view === 'side') {
        return {
            chest: { layer: 'torso', shapes: [torsoSeg(0.6, 0.88, 1, 4, 3.6)] },
            back: { layer: 'torso', shapes: [torsoSeg(0.45, 0.88, -1, 3.6, 3.4)] },
            abs: { layer: 'torso', shapes: [torsoSeg(0.14, 0.5, 1, 3.4, 3)] },
            glutes: { layer: 'torso', shapes: [(P) => [shift(P.pelvis, spineNormal(P, 0), -4.2), P.torsoAngle, 5.4, 4.8]] },
            shoulders: { layer: 'arm', shapes: [deltoid('near')] },
            biceps: { layer: 'arm', shapes: [limbSeg('near', 'shoulder', 'elbow', 0.28, 0.86, -1, 1, 2.5)] },
            triceps: { layer: 'arm', shapes: [limbSeg('near', 'shoulder', 'elbow', 0.22, 0.86, 1, 1.2, 2.5)] },
            quads: { layer: 'leg', shapes: [limbSeg('near', 'hip', 'knee', 0.22, 0.86, -1, 1.8, 3.4)] },
            hamstrings: { layer: 'leg', shapes: [limbSeg('near', 'hip', 'knee', 0.2, 0.85, 1, 2, 3.1)] },
            calves: { layer: 'leg', shapes: [limbSeg('near', 'knee', 'ankle', 0.08, 0.5, 1, 1.6, 2.7)] },
        }[muscle] ?? null;
    }
    const both = (fn) => ['a', 'b'].map(fn);
    return {
        chest: { layer: 'torso', shapes: [axisSeg(0.68, 0.86, 6.4, 5.6), axisSeg(0.68, 0.86, -6.4, 5.6)] },
        back: { layer: 'torso', shapes: [axisSeg(0.5, 0.82, 10.4, 2.6), axisSeg(0.5, 0.82, -10.4, 2.6)] },
        abs: { layer: 'torso', shapes: [axisSeg(0.12, 0.5, 0, 4.6)] },
        glutes: { layer: 'torso', shapes: [axisSeg(0, 0.14, 5, 4.2), axisSeg(0, 0.14, -5, 4.2)] },
        shoulders: { layer: 'arm', shapes: both(deltoid) },
        biceps: { layer: 'arm', shapes: both((s) => limbSeg(s, 'shoulder', 'elbow', 0.28, 0.86, 0, 0, 2.6)) },
        triceps: { layer: 'arm', shapes: both((s) => limbSeg(s, 'shoulder', 'elbow', 0.22, 0.86, 0, 0, 2.6)) },
        quads: { layer: 'leg', shapes: both((s) => limbSeg(s, 'hip', 'knee', 0.22, 0.86, 0, 0, 3.6)) },
        hamstrings: { layer: 'leg', shapes: both((s) => limbSeg(s, 'hip', 'knee', 0.22, 0.86, 0, 0, 3.4)) },
        calves: { layer: 'leg', shapes: both((s) => limbSeg(s, 'knee', 'ankle', 0.08, 0.5, 0, 0, 2.8)) },
    }[muscle] ?? null;
}

function dumbbell(parent, shape, big, far) {
    const cls = far ? ' illo-db--far' : '';
    if (shape === 'end') {
        // Plate face toward the viewer.
        const r = big ? 7.6 : 6.3;
        const parts = [el('circle', `illo-plate${cls}`, { r }), el('circle', `illo-plate-ring${cls}`, { r: r1(r * 0.6) }), el('circle', `illo-hub${cls}`, { r: 1.7 })];
        parent.append(...parts);
        return (p) => parts.forEach((c) => { c.setAttribute('cx', r1(p[0])); c.setAttribute('cy', r1(p[1])); });
    }
    // Handle seen from the side, a plate at each end.
    const vertical = shape === 'vbar';
    const handle = el('line', `illo-handle${cls}`);
    const plates = [0, 1].map(() => el('rect', `illo-plate${cls}`, { rx: 1.6, width: vertical ? 12 : 4.4, height: vertical ? 4.4 : 12 }));
    parent.append(handle, ...plates);
    return (p) => {
        const d = vertical ? [0, 7] : [7, 0];
        handle.setAttribute('x1', r1(p[0] - d[0])); handle.setAttribute('y1', r1(p[1] - d[1]));
        handle.setAttribute('x2', r1(p[0] + d[0])); handle.setAttribute('y2', r1(p[1] + d[1]));
        [-1, 1].forEach((k, i) => {
            plates[i].setAttribute('x', r1(p[0] + k * d[0] - (vertical ? 6 : 2.2)));
            plates[i].setAttribute('y', r1(p[1] + k * d[1] - (vertical ? 2.2 : 6)));
        });
    };
}

/** Builds the figure once; returns { g, update(P), glow(level) }. */
function buildFigure(view, cls, muscle, weight) {
    const g = el('g', cls);
    const updates = [];
    const path = (parent, className) => { const p = el('path', className); parent.append(p); return p; };
    const circle = (parent, className, r) => { const c = el('circle', className, { r }); parent.append(c); return c; };
    const place = (c, p) => { c.setAttribute('cx', r1(p[0])); c.setAttribute('cy', r1(p[1])); };
    const near = view === 'side' ? 'near' : 'a';

    // Target muscle: a soft glow behind a crisp gradient shape (added once, in its layer).
    const spec = muscleShapes(muscle, view);
    const glows = [];
    const addMuscles = (parent, layer) => {
        if (!spec || spec.layer !== layer) return;
        for (const shapeAt of spec.shapes) {
            const glow = el('ellipse', 'illo-glow', { filter: 'url(#illo-glow)' });
            const crisp = el('ellipse', 'illo-hl');
            parent.append(glow, crisp);
            glows.push(glow);
            updates.push((P) => {
                const [c, angle, rx, ry] = shapeAt(P);
                const rotate = `rotate(${r1(angle)} ${r1(c[0])} ${r1(c[1])})`;
                for (const [e, grow] of [[glow, 2], [crisp, 0]]) {
                    place(e, c);
                    e.setAttribute('rx', r1(Math.max(rx, ry) + grow));
                    e.setAttribute('ry', r1(ry + grow));
                    e.setAttribute('transform', rotate);
                }
            });
        }
    };

    const at = weight?.at ?? 'none';
    const shape = weight?.shape ?? 'end';
    const holds = (s) => at === 'hands' || (['near', 'a', 'chest', 'both'].includes(at) && s === near);

    const arm = (s, isFar) => {
        const group = el('g', isFar ? 'illo-far' : 'illo-near');
        g.append(group);
        const upper = path(group, 'illo-skin');
        const fore = path(group, 'illo-skin');
        const delt = circle(group, 'illo-skin', 5.4);
        const hand = circle(group, 'illo-skin', 3.3);
        updates.push((P) => {
            const L = P[s];
            upper.setAttribute('d', capsule(L.shoulder, L.elbow, 4.6, 3.4, [1, 1.2]));
            fore.setAttribute('d', capsule(L.elbow, L.hand, 3.3, 2.4, [0.7, 0.7]));
            place(delt, L.shoulder);
            place(hand, L.hand);
        });
        if (s === near) addMuscles(group, 'arm');
        if (holds(s)) {
            const move = dumbbell(group, shape, at === 'both', isFar);
            updates.push((P) => move(P[s].hand));
        }
    };

    const leg = (s, isFar) => {
        const group = el('g', isFar ? 'illo-far' : 'illo-near');
        g.append(group);
        const thigh = path(group, 'illo-skin');
        const shin = path(group, 'illo-skin');
        const shoe = path(group, 'illo-shoe');
        const shorts = path(group, 'illo-shorts');
        updates.push((P) => {
            const L = P[s];
            thigh.setAttribute('d', capsule(L.hip, L.knee, 6.4, 4.2, [1.5, 1]));
            shin.setAttribute('d', capsule(L.knee, L.ankle, 4, 2.6, [0.3, 1.7]));
            shoe.setAttribute('d', view === 'side'
                ? capsule(shift(L.ankle, unit(L.ankle, L.toe), -2.8), L.toe, 3.3, 2.3)
                : capsule(L.ankle, add(L.ankle, vec(P.torsoAngle + 180, 3)), 3.2, 3));
            shorts.setAttribute('d', capsule(L.hip, lerp2(L.hip, L.knee, 0.42), 7.2, 6.3));
        });
        if (s === near) addMuscles(group, 'leg');
        if (at === 'knees') {
            const move = dumbbell(group, 'end', false, isFar);
            updates.push((P) => move(add(P[s].knee, [0, -7])));
        }
    };

    const torso = () => {
        const body = path(g, 'illo-skin');
        const waist = view === 'side' ? circle(g, 'illo-shorts', 7.4) : path(g, 'illo-shorts');
        updates.push((P) => {
            body.setAttribute('d', view === 'side' ? torsoSidePath(P) : torsoFrontPath(P));
            if (view === 'side') place(waist, P.pelvis);
            else waist.setAttribute('d', capsule(P.b.hip, P.a.hip, 7.4, 7.4));
        });
        addMuscles(g, 'torso');
        if (at === 'hip') {
            const move = dumbbell(g, 'end', true, false);
            updates.push((P) => move(add(add(P.pelvis, vec(P.torsoAngle, 7)), [0, -9])));
        }
        const neck = path(g, 'illo-skin');
        const head = circle(g, 'illo-skin', 8);
        const hair = path(g, 'illo-hair');
        updates.push((P) => {
            const headAngle = angleOf(P.neck, P.head);
            neck.setAttribute('d', capsule(P.neck, add(P.neck, vec(headAngle, 8)), 3.4, 3));
            place(head, P.head);
            hair.setAttribute('d', hairPath(P.head, headAngle, view));
        });
    };

    // Back-to-front draw order (the near side's highlight follows the near limb).
    if (view === 'side') {
        arm('far', true);
        leg('far', true);
        torso();
        leg('near', false);
        arm('near', false);
    } else {
        leg('b', false);
        leg('a', false);
        torso();
        arm('b', false);
        arm('a', false);
    }

    return {
        g,
        update: (P) => updates.forEach((fn) => fn(P)),
        glow: (level) => glows.forEach((e) => e.setAttribute('opacity', level)),
    };
}

// ---------------------------------------------------------------- public API

const PAUSE_LABEL = 'Pause animation';
const PLAY_LABEL = 'Play animation';

/** Words for the phase label: "Press · 1 s", "Squeeze", "Lower · 2 s" (the pause shows the next lift). */
export function phaseLabel(def, phase) {
    if (!phase || !def.cue) return '';
    const t = tempoOf(def);
    if (phase.name === 'hold') return def.cue.hold ?? (def.downFirst ? 'Pause' : 'Squeeze');
    if (phase.name === 'back') return `${def.cue.back} · ${phaseSeconds(t.lower)}`;
    return `${def.cue.to} · ${phaseSeconds(t.lift)}`;
}

/**
 * Render the illustration for an exercise or warm-up slug into `container`.
 * Options: muscle (primary muscle to highlight; warm-up moves bring their own),
 * animate (default true), label (what is shown, for screen readers), offset (ms phase),
 * at (ms: draw that single moment of the animation, without looping — for reviews),
 * hud (phase label + pause button; default on, off inside `.illo-thumb`).
 * Returns null when the slug has no illustration.
 */
export function illustrate(container, slug, { muscle = null, animate = true, label = null, offset = 0, at = null, hud = null } = {}) {
    const def = definition(slug);
    if (!def) {
        container.replaceChildren();
        return null;
    }
    const sequence = def.parts ?? [{ def, cycles: 1, caption: def.caption }];
    const frozen = typeof at === 'number';
    const still = !frozen && (!animate || reducedMotion());
    const showHud = (hud ?? !container.classList.contains('illo-thumb')) && !still;
    const box = fitViewBox(def);
    const describe = still
        ? 'start position (faint) and end position'
        : def.parts ? `animated demonstration: ${sequence.map((p) => p.caption).join(', then ')}` : 'animated demonstration of one repetition';
    const svg = svgEl('svg', {
        class: `illo${still ? ' illo--still' : ''}${def.parts ? ' illo--sequence' : ''}`,
        viewBox: box.join(' '),
        role: 'img',
        'aria-label': label ? `${label} — ${describe}` : `Illustration: ${describe}`,
        preserveAspectRatio: 'xMidYMid meet',
    });

    // One group per move (a still image only needs the first).
    const shown = (still ? sequence.slice(0, 1) : sequence).map((part, i) => {
        const d = part.def;
        const g = el('g', 'illo-part');
        drawScene(g, d.scene, box, shadowFor(d));
        const motion = buildPath(d);
        if (motion) g.append(motion.g);
        if (still) {
            const ghost = buildFigure(d.view, 'illo-figure illo-ghost', null, d.weight);
            ghost.update(solvePose(d.frames[0], d.view));
            g.append(ghost.g);
        }
        const figure = buildFigure(d.view, 'illo-figure', muscle ?? part.muscle ?? null, d.weight);
        g.append(figure.g);
        if (i > 0) g.setAttribute('display', 'none');
        svg.append(g);
        return { g, figure, motion, def: d, caption: part.caption ?? null };
    });

    const caption = def.parts
        ? el('text', 'illo-caption illo-caption--move', { x: box[0] + 10, y: CAPTION_BASELINE })
        : el('text', 'illo-caption', { x: box[0] + 10, y: box[1] + 16 });
    caption.textContent = shown[0].caption ?? '';
    svg.append(caption);

    // Heads-up display (HTML over the picture): phase label and a pause button.
    let labelNode = null;
    let lastLabel = null;
    const setLabel = (text) => {
        if (!labelNode || text === lastLabel) return;
        lastLabel = text;
        labelNode.textContent = text;
        labelNode.hidden = !text;
    };

    let current = 0;
    const show = (index) => {
        if (index === current) return;
        shown[current].g.setAttribute('display', 'none');
        shown[index].g.removeAttribute('display'); // re-displaying restarts the CSS fade-in
        caption.textContent = shown[index].caption ?? '';
        current = index;
    };

    const drawAt = (index, ms) => {
        const part = shown[index];
        const d = part.def;
        const p = progressFor(d, ms);
        part.figure.update(solvePose(poseAt(d.frames, p), d.view));
        const phase = phaseAt(d, ms);
        if (phase) {
            part.figure.glow(phase.working ? 1 : phase.name === 'pause' ? 0.25 : 0.45);
            part.motion?.update(phase.name === 'to' || phase.name === 'hold');
        } else {
            part.figure.glow(0.7);
            part.motion?.update(p < 0.5);
        }
        setLabel(phaseLabel(d, phase));
    };

    const ill = { svg, offset, visible: true, paused: false, lastMs: 0 };
    ill.step = (ms) => {
        ill.lastMs = ms;
        if (!def.parts) return drawAt(0, ms);
        const where = sequenceAt(def.parts, ms);
        show(where.index);
        drawAt(where.index, where.ms);
    };
    svg.__illustration = ill;

    const nodes = [svg];
    if (showHud) {
        labelNode = h('span', { class: 'illo-phase', 'aria-hidden': 'true', hidden: true });
        nodes.push(labelNode);
        if (!frozen) {
            const button = h('button', { type: 'button', class: 'illo-play', 'aria-label': PAUSE_LABEL, 'aria-pressed': 'false' }, icon('pause'));
            const toggle = () => {
                ill.paused = !ill.paused;
                if (!ill.paused) ill.offset = ill.lastMs - clockMs();
                button.replaceChildren(icon(ill.paused ? 'play' : 'pause'));
                button.setAttribute('aria-label', ill.paused ? PLAY_LABEL : PAUSE_LABEL);
                button.setAttribute('aria-pressed', String(ill.paused));
                svg.classList.toggle('is-paused', ill.paused);
                schedule();
            };
            button.addEventListener('click', (event) => { event.stopPropagation(); toggle(); });
            svg.addEventListener('click', toggle);
            nodes.push(button);
        }
    }

    if (still) {
        const d = shown[0].def;
        shown[0].figure.update(solvePose(d.frames[d.frames.length - 1], d.view));
        shown[0].figure.glow(0.7);
        shown[0].motion?.update(true);
    } else {
        ill.step(frozen ? at : offset + clockMs());
    }
    container.replaceChildren(...nodes);

    if (!still && !frozen) {
        running.add(ill);
        if (observer) {
            ill.visible = false;
            observer.observe(svg);
        }
        schedule();
    }
    return ill;
}

/** Hydrate every `[data-illo]` element inside `root` (data-illo = slug, data-muscle optional). */
export function hydrateIllustrations(root = document, options = {}) {
    for (const node of root.querySelectorAll('[data-illo]')) {
        if (node.dataset.illoReady) continue;
        node.dataset.illoReady = '1';
        illustrate(node, node.dataset.illo, { muscle: node.dataset.muscle || null, animate: node.dataset.illoStill !== '1', ...options });
    }
}
