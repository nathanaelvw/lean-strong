/**
 * Food illustrations: small flat SVG pictures for every food in the Indonesian food
 * guide, whey, your own foods and quick entries. Drawn locally (no photos to download,
 * works offline), CSP-safe (attributes only), theme-aware for plates, bowls and glasses
 * (CSS classes in resources/css/food.css). viewBox 0 0 64 48.
 */
import { svgEl } from '../lib/dom.js';

// ------------------------------------------------------------------ primitives

const n = (tag, attrs) => ({ tag, attrs });
const line = (d, stroke, width = 1.4, extra = {}) => n('path', { d, stroke, 'stroke-width': width, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...extra });
const shine = (cx, cy, rx, ry, rotate = 0) => n('ellipse', { cx, cy, rx, ry, fill: '#ffffff', opacity: 0.35, transform: `rotate(${rotate} ${cx} ${cy})` });

const shadow = (rx = 25, cx = 32) => n('ellipse', { cx, cy: 43.6, rx, ry: 2.3, class: 'fa-shadow' });
const plate = () => [
    shadow(27),
    n('ellipse', { cx: 32, cy: 35, rx: 28.5, ry: 9.6, class: 'fa-plate-rim' }),
    n('ellipse', { cx: 32, cy: 34.4, rx: 22, ry: 6.7, class: 'fa-plate' }),
];
const bowl = (surface, items = []) => [
    shadow(22),
    n('path', { d: 'M9 26 C10 39 19.5 43.5 32 43.5 C44.5 43.5 54 39 55 26 Z', class: 'fa-bowl' }),
    n('ellipse', { cx: 32, cy: 26, rx: 23, ry: 6.2, class: 'fa-bowl-rim' }),
    n('ellipse', { cx: 32, cy: 26.5, rx: 20, ry: 4.6, fill: surface }),
    ...items,
    line('M14 31.5 C16 37 21 40.5 27 41.6', '#ffffff', 1.6, { opacity: 0.28 }),
];

/** Tumbler with liquid; level 0..1. */
function glass(liquid, { level = 0.72, ice = false, straw = false, steam = false, top = 8 } = {}) {
    const bottom = 43;
    const xl = (y) => 20 + ((y - top) / (bottom - top)) * 2.6;
    const xr = (y) => 44 - ((y - top) / (bottom - top)) * 2.6;
    const yl = bottom - (bottom - top) * level;
    const parts = [
        shadow(14),
        n('path', { d: `M20 ${top} L44 ${top} L41.4 ${bottom} Q32 ${bottom + 1.4} 22.6 ${bottom} Z`, class: 'fa-glass' }),
        n('path', { d: `M${xl(yl)} ${yl} L${xr(yl)} ${yl} L41.2 ${bottom - 0.6} Q32 ${bottom + 0.8} 22.8 ${bottom - 0.6} Z`, fill: liquid }),
        n('ellipse', { cx: 32, cy: yl, rx: (xr(yl) - xl(yl)) / 2, ry: 1.6, fill: liquid }),
        n('ellipse', { cx: 32, cy: yl, rx: (xr(yl) - xl(yl)) / 2 - 2, ry: 0.9, fill: '#ffffff', opacity: 0.25 }),
    ];
    if (ice) {
        parts.push(n('rect', { x: 25, y: yl + 1.5, width: 7, height: 6.5, rx: 1.4, fill: '#ffffff', opacity: 0.45, transform: `rotate(-12 28 ${yl + 4})` }));
        parts.push(n('rect', { x: 33, y: yl + 4, width: 6.5, height: 6, rx: 1.4, fill: '#ffffff', opacity: 0.4, transform: `rotate(14 36 ${yl + 7})` }));
    }
    if (straw) parts.push(line(`M37 ${bottom - 6} L41 ${top - 4} L46 ${top - 6}`, '#ff6a3d', 2.4));
    if (steam) parts.push(line('M28 6 C26 3.5 30 2.5 28 0', '#9aa3b5', 1.2, { opacity: 0.7 }), line('M35 6 C33 3.5 37 2.5 35 0', '#9aa3b5', 1.2, { opacity: 0.7 }));
    parts.push(line(`M22.4 ${top + 3} L24.2 ${bottom - 4}`, '#ffffff', 1.4, { opacity: 0.35 }));
    return parts;
}

/** Mound of rice on a plate. */
const rice = (colour, grain) => [
    ...plate(),
    n('path', { d: 'M13 33 C13 22 20 15.5 32 15.5 C44 15.5 51 22 51 33 C45 36 19 36 13 33 Z', fill: colour }),
    ...[[22, 22], [28, 19.5], [35, 20], [41, 23.5], [25, 27], [32, 25.5], [39, 28], [18, 29], [45, 30], [30, 31]].map(([x, y], i) =>
        n('ellipse', { cx: x, cy: y, rx: 1.7, ry: 0.9, fill: grain, transform: `rotate(${(i * 37) % 180} ${x} ${y})` })),
    shine(25, 20, 6, 2.4, -18),
];

/** Whole fish on a plate (grilled marks by default). */
function fish(body, { belly = null, back = null, whiskers = false, grill = true } = {}) {
    const parts = [
        ...plate(),
        n('path', { d: 'M10.5 28 C16.5 19.5 29.5 19.5 40 25 L51.5 19 C48.8 25 48.8 31 51.5 37 L40 31 C29.5 36.5 16.5 36.5 10.5 28 Z', fill: body }),
    ];
    if (belly) parts.push(n('path', { d: 'M13.5 30 C20 34.6 31 34.6 39.5 30.6 C30 32.6 20 32.8 13.5 30 Z', fill: belly }));
    if (back) parts.push(line('M17 23 C22 21.2 28 21.4 33 23 M24 22 L26 24.5 M29 22.2 L31 24.8', back, 1.3));
    parts.push(line('M21.5 22.4 C19.4 26 19.4 30 21.5 33.6', '#000000', 1.1, { opacity: 0.25 }));
    parts.push(n('circle', { cx: 16, cy: 26.6, r: 1.5, fill: '#1d2230' }));
    if (whiskers) parts.push(line('M11.5 29 L5 31 M12 30 L6.5 34 M12 27.5 L6 26', '#4a4744', 0.9));
    if (grill) [27, 33].forEach((x) => parts.push(line(`M${x} 22.5 L${x - 4} 33.5`, '#5b3519', 1.7, { opacity: 0.55 })));
    parts.push(shine(25, 24, 6, 1.6, -8));
    return parts;
}

/** A slab (fillet / steak / breast) on a plate. */
const slab = (colour, extra = []) => [
    ...plate(),
    n('path', { d: 'M13 30 C14 21 23 18.5 33 19 C44 19.5 51 23 51 29 C51 34.5 41 36 31 35.8 C20 35.6 12.5 34.5 13 30 Z', fill: colour }),
    ...extra,
];
const grillMarks = (x0 = 22, gap = 8, count = 3) => Array.from({ length: count }, (_, i) =>
    line(`M${x0 + i * gap} 21 L${x0 + i * gap - 5} 34`, '#5b3519', 1.8, { opacity: 0.6 }));

/** Leafy vegetables in a bowl. */
function leaves(dark, light, { stems = null } = {}) {
    const leaf = (x, y, r, c) => n('path', { d: `M${x} ${y} c${-r} ${-r * 0.2} ${-r * 1.1} ${-r * 1.2} ${-r * 0.2} ${-r * 1.8} c${r * 0.9} ${r * 0.5} ${r * 1.1} ${r * 1.3} ${r * 0.2} ${r * 1.8} z`, fill: c });
    const items = [
        leaf(20, 27, 6, dark), leaf(28, 25, 7, light), leaf(36, 27, 6.5, dark), leaf(44, 26, 6, light),
        leaf(24, 29.5, 5, light), leaf(40, 29.5, 5, dark), leaf(32, 29, 5.5, dark),
    ];
    if (stems) items.push(line('M18 28 L27 24.5 M30 29 L38 23.5 M37 29 L46 24', stems, 1.5));
    return bowl(dark, items);
}

/** Beans / pulses in a bowl. */
function beans(surface, bean, { pods = false } = {}) {
    const pts = [[20, 25], [25, 23.5], [30, 25.5], [35, 23.3], [40, 25.2], [45, 26.5], [23, 28], [28, 28.5], [33, 28.2], [38, 28.4], [43, 28.6], [17, 27]];
    const items = pts.map(([x, y], i) => n('ellipse', { cx: x, cy: y, rx: pods ? 3.6 : 2.2, ry: pods ? 1.8 : 1.5, fill: bean, transform: `rotate(${(i * 41) % 180} ${x} ${y})` }));
    items.push(...pts.slice(0, 6).map(([x, y]) => n('ellipse', { cx: x - 0.6, cy: y - 0.5, rx: 0.8, ry: 0.45, fill: '#ffffff', opacity: 0.4 })));
    return bowl(surface, items);
}

const nutPile = (colour, shape) => [
    ...plate(),
    ...[[20, 30], [27, 31.5], [34, 31], [41, 30.5], [24, 26.5], [31, 27], [38, 26.8], [45, 31.5], [28, 22.8], [35, 23]].map(([x, y], i) =>
        shape === 'almond'
            ? n('path', { d: `M${x - 4} ${y} C${x - 2} ${y - 3.2} ${x + 2.5} ${y - 3} ${x + 4} ${y} C${x + 2.5} ${y + 2.4} ${x - 2} ${y + 2.4} ${x - 4} ${y} Z`, fill: colour, transform: `rotate(${(i * 29) % 60 - 30} ${x} ${y})` })
            : n('path', { d: `M${x - 4} ${y} c0 -2.4 3 -2.6 4 -1 c1 -1.6 4 -1.4 4 1 c0 2.4 -3 2.6 -4 1 c-1 1.6 -4 1.4 -4 -1 z`, fill: colour, transform: `rotate(${(i * 33) % 70 - 35} ${x} ${y})` })),
    shine(28, 22, 2, 0.8),
];

/** Chicken leg on a plate (bone to the right); extras are drawn on top of the meat. */
const drumstick = (meat, extra = []) => [
    ...plate(),
    line('M38 26 L49 21', '#f2ead9', 4.2),
    n('circle', { cx: 50, cy: 19.4, r: 2.4, fill: '#f2ead9' }), n('circle', { cx: 51, cy: 22.6, r: 2.4, fill: '#f2ead9' }),
    n('path', { d: 'M12 28.5 C11.5 21.5 18 18 25 18.6 C31 19 37 21.5 40.5 25 C43 27.5 42 31 38.5 32.4 C33 35 22 36 17 34.4 C13.6 33.3 12.1 31 12 28.5 Z', fill: meat }),
    ...extra,
];

/** Sliced red chillies (rings with a pale core). */
const chilli = (pts, r = 1.5) => pts.flatMap(([x, y]) => [
    n('circle', { cx: x, cy: y, r, fill: '#e2452f' }),
    n('circle', { cx: x, cy: y, r: r * 0.42, fill: '#f6c9b8' }),
]);

/** Garlic / shallot slices. */
const garlic = (pts) => pts.map(([x, y]) => n('ellipse', { cx: x, cy: y, rx: 1.4, ry: 0.9, fill: '#f3ead2' }));

/** Irregular rounded blob (fried batter), centred on x,y with half-sizes w,h. */
const blob = (x, y, w, h) => `M${x - w} ${y - h * 0.5} C${x - w} ${y - h} ${x - w * 0.5} ${y - h * 1.08} ${x} ${y - h * 0.95} C${x + w * 0.55} ${y - h * 1.12} ${x + w} ${y - h * 0.95} ${x + w * 0.96} ${y - h * 0.4} C${x + w * 1.08} ${y + h * 0.15} ${x + w} ${y + h * 0.8} ${x + w * 0.64} ${y + h * 0.86} C${x + w * 0.2} ${y + h * 1.02} ${x - w * 0.45} ${y + h * 0.95} ${x - w * 0.72} ${y + h * 0.84} C${x - w * 1.08} ${y + h * 0.68} ${x - w * 1.12} ${y} ${x - w} ${y - h * 0.5} Z`;

/** Short cut pieces (beans, tempe sticks) scattered on a plate. */
const pieces = (pts, colours, highlight, { len = 3.4, width = 2.8 } = {}) => pts.flatMap(([x, y, r], i) => [
    line(`M${x - len} ${y} L${x + len} ${y}`, colours[i % colours.length], width, { transform: `rotate(${r} ${x} ${y})` }),
    line(`M${x - len * 0.7} ${y - width * 0.18} L${x + len * 0.4} ${y - width * 0.18}`, highlight, 0.7, { opacity: 0.75, transform: `rotate(${r} ${x} ${y})` }),
]);

const steam = (xs = [24, 32, 40]) => xs.map((x) => line(`M${x} 17 C${x - 2} 14 ${x + 2} 12 ${x} 9`, '#9aa3b5', 1.3, { opacity: 0.7 }));

// ------------------------------------------------------------------ library

const ART = {
    // Protein (animal)
    'dada-ayam-tanpa-kulit': () => slab('#dca468', [...grillMarks(), shine(26, 22, 6, 1.5, -6), n('path', { d: 'M44 33 c2 -3 6 -3 6 0 c-2 2 -4 2 -6 0 z', fill: '#5aa04a' })]),
    'paha-ayam-tanpa-kulit': () => [
        ...plate(),
        line('M37 26 L48.5 20.5', '#f2ead9', 4.2),
        n('circle', { cx: 49.4, cy: 18.6, r: 2.5, fill: '#f2ead9' }), n('circle', { cx: 50.6, cy: 22, r: 2.5, fill: '#f2ead9' }),
        n('ellipse', { cx: 27, cy: 28.5, rx: 14, ry: 8.4, fill: '#c98a4a', transform: 'rotate(-16 27 28.5)' }),
        ...grillMarks(22, 7, 2), shine(23, 24, 5, 1.6, -16),
    ],
    'telur-ayam': () => [
        ...plate(),
        n('ellipse', { cx: 23.5, cy: 29, rx: 9.5, ry: 6.8, fill: '#fbfaf6' }), n('ellipse', { cx: 40.5, cy: 29, rx: 9.5, ry: 6.8, fill: '#fbfaf6' }),
        n('circle', { cx: 23.5, cy: 29, r: 3.9, fill: '#f4b22b' }), n('circle', { cx: 40.5, cy: 29, r: 3.9, fill: '#f4b22b' }),
        n('circle', { cx: 22.6, cy: 28, r: 1.2, fill: '#ffe08a' }), n('circle', { cx: 39.6, cy: 28, r: 1.2, fill: '#ffe08a' }),
    ],
    'putih-telur': () => [
        ...plate(),
        n('ellipse', { cx: 23.5, cy: 29, rx: 9.5, ry: 6.8, fill: '#fbfaf6' }), n('ellipse', { cx: 40.5, cy: 29, rx: 9.5, ry: 6.8, fill: '#fbfaf6' }),
        n('ellipse', { cx: 23.5, cy: 29, rx: 3.6, ry: 2.4, fill: '#e9e5da' }), n('ellipse', { cx: 40.5, cy: 29, rx: 3.6, ry: 2.4, fill: '#e9e5da' }),
    ],
    'ikan-kembung': () => fish('#8fa6bd', { belly: '#dfe7ee', back: '#2f4763' }),
    'ikan-tongkol': () => slab('#b9785f', [line('M20 27 C26 22 38 22 44 27 M24 30 C29 26.5 36 26.5 41 30', '#8a4e3a', 1.4, { opacity: 0.7 }), n('ellipse', { cx: 32, cy: 28.6, rx: 3, ry: 1.8, fill: '#6b3424' })]),
    'ikan-bandeng': () => fish('#c3ccd6', { belly: '#eef2f5', back: '#7b8a99' }),
    salmon: () => slab('#f08a5d', [line('M18 24 C22 28 22 32 19 34.5 M26 21 C30 26 30 31 27 35.3 M34 20.5 C38 25.5 38 31 35 35.6 M42 21.6 C46 26 46 30 44 34.4', '#ffe3d2', 1.5, { opacity: 0.9 })]),
    udang: () => [
        ...plate(),
        ...[[22, 27, -10], [33, 25, 8], [42, 29, -4]].flatMap(([x, y, r]) => [
            n('path', { d: `M${x - 6} ${y - 2} C${x - 6} ${y - 8} ${x + 5} ${y - 8} ${x + 5} ${y - 1} C${x + 5} ${y + 4} ${x - 1} ${y + 6} ${x - 4} ${y + 3}`, stroke: '#f08a5b', 'stroke-width': 5, fill: 'none', 'stroke-linecap': 'round', transform: `rotate(${r} ${x} ${y})` }),
            n('path', { d: `M${x - 4} ${y + 3} l-3.6 1.4 l1.6 -4 z`, fill: '#e2663a', transform: `rotate(${r} ${x} ${y})` }),
            line(`M${x - 2} ${y - 6.3} l0.6 2.4 M${x + 2} ${y - 5.6} l-0.6 2.4`, '#ffd2bd', 1, { transform: `rotate(${r} ${x} ${y})` }),
        ]),
    ],
    'daging-sapi-has-dalam': () => slab('#8b4a32', [line('M19 27 C24 25 27 30 33 27 C38 24.6 42 28.4 46 26.5', '#d9a38a', 1.2, { opacity: 0.8 }), ...grillMarks(24, 9, 3)]),
    'ikan-nila': () => fish('#a9a39a', { belly: '#e3ddd3', back: '#6c655c' }),
    'ikan-lele': () => fish('#6d6a66', { belly: '#a8a39c', whiskers: true }),
    'tuna-kaleng-air': () => [
        shadow(18),
        n('path', { d: 'M15 22 L15 38 C15 42 49 42 49 38 L49 22 Z', fill: '#aab2bf' }),
        n('rect', { x: 15, y: 27, width: 34, height: 7, fill: '#3d7bd9' }),
        n('ellipse', { cx: 32, cy: 22, rx: 17, ry: 5, fill: '#d7dce4' }),
        n('ellipse', { cx: 32, cy: 22, rx: 14.5, ry: 3.8, fill: '#d9b49a' }),
        ...[[26, 21], [31, 20], [36, 21.5], [29, 23], [34, 23.2]].map(([x, y]) => n('ellipse', { cx: x, cy: y, rx: 2.4, ry: 1, fill: '#c19a7c' })),
        shine(20, 31, 1.2, 4),
    ],
    'ikan-kakap': () => fish('#e06a55', { belly: '#f6c3b3', back: '#9a3626' }),
    'ayam-bakar': () => drumstick('#a4562a', [
        n('path', { d: 'M14 31.6 C18 34.6 30 35.4 38 32.2 C33 35.2 22 36 17 34.4 C15.6 33.9 14.6 32.9 14 31.6 Z', fill: '#6e3216', opacity: 0.7 }),
        ...grillMarks(21, 7, 3),
        shine(23, 22, 6, 1.6, -8),
        n('path', { d: 'M44.5 33.6 c0 -3.2 6.4 -3.2 6.4 0 c-1.2 1.6 -5.2 1.6 -6.4 0 z', fill: '#d8442e' }),
    ]),
    'telur-dadar': () => [
        ...plate(),
        n('path', { d: 'M12.5 29 C12 21.5 21 17.6 32 17.8 C43.5 18 52 22 51.5 29 C51 34.6 42 36.4 32 36.3 C21.5 36.2 13 34.8 12.5 29 Z', fill: '#d99a32' }),
        n('path', { d: 'M14.5 28.4 C14.4 22.4 22 19.2 32 19.4 C42 19.6 49.6 22.6 49.4 28.4 C49.2 33 41 34.6 32 34.5 C23 34.4 14.7 33 14.5 28.4 Z', fill: '#f4cd55' }),
        ...[[22, 24, 5, 2.2], [37, 29, 6, 2.4], [29, 31, 3.5, 1.4], [42, 23.5, 3.2, 1.3]].map(([cx, cy, rx, ry]) => n('ellipse', { cx, cy, rx, ry, fill: '#e0a234', opacity: 0.6 })),
        ...[[19, 28], [25, 22.4], [31, 26.6], [36, 22.8], [44, 27], [27, 31.6], [40, 32]].map(([x, y], i) => n('rect', { x: x - 1.3, y: y - 0.55, width: 2.6, height: 1.1, rx: 0.5, fill: '#4f9a3a', transform: `rotate(${(i * 53) % 180} ${x} ${y})` })),
        ...[[23, 27.5], [34, 31], [46, 24.5]].map(([x, y]) => n('circle', { cx: x, cy: y, r: 0.85, fill: '#e2452f' })),
        shine(24, 21.6, 6, 1.2, -6),
    ],
    'telur-ceplok': () => [
        ...plate(),
        n('path', { d: 'M13 28 C11.5 22 18 18.5 25 19.5 C29 16.5 37 16.8 41 19.8 C47.5 19.5 52.5 23.5 51 28.6 C52 33 46 36.2 39 35.4 C34 37.2 26 37 22 35.2 C15.5 35.6 11.6 32 13 28 Z', fill: '#d49a4c' }),
        n('path', { d: 'M15.5 27.8 C14.6 23 20 20.6 25.6 21.4 C29.6 18.8 36.4 19 40 21.6 C45.4 21.4 49.6 24.4 48.6 28.4 C49.4 32 44.6 34.2 39 33.6 C34.4 35.2 27 35 23.2 33.4 C18 33.8 14.6 31 15.5 27.8 Z', fill: '#fbfaf4' }),
        n('ellipse', { cx: 31, cy: 27, rx: 6.4, ry: 5, fill: '#ec9a22' }),
        n('ellipse', { cx: 31, cy: 27.3, rx: 5.8, ry: 4.4, fill: '#f6b42e' }),
        n('ellipse', { cx: 29.2, cy: 25.6, rx: 2, ry: 1.2, fill: '#ffe08a' }),
        ...[[19, 31], [44, 31], [41, 23]].map(([x, y]) => n('circle', { cx: x, cy: y, r: 0.6, fill: '#1d1d22', opacity: 0.55 })),
    ],
    'telur-semur': () => bowl('#5b2e17', [
        n('ellipse', { cx: 25, cy: 24.8, rx: 7, ry: 4.6, fill: '#9a5528' }),
        shine(23, 23.2, 2.6, 1.1, -10),
        n('ellipse', { cx: 39.5, cy: 26, rx: 7, ry: 4.4, fill: '#a7612f' }),
        n('ellipse', { cx: 39.5, cy: 25.8, rx: 5.6, ry: 3.4, fill: '#f1e3c8' }),
        n('circle', { cx: 39.5, cy: 25.8, r: 2.2, fill: '#e9a62b' }),
        line('M17 28.6 C22 30 29 30 33 29.2', '#8a4a26', 1.2, { opacity: 0.8 }),
        ...[[31, 23.4], [47, 27.6], [18.6, 26]].map(([x, y]) => n('rect', { x: x - 1.3, y: y - 0.55, width: 2.6, height: 1.1, rx: 0.5, fill: '#4f9a3a' })),
    ]),
    'ikan-sarden': () => [
        shadow(24),
        n('path', { d: 'M14 23 C18 15.5 46 15.5 50 23 C44 20.6 20 20.6 14 23 Z', fill: '#c3c9d3' }),
        n('path', { d: 'M9 28 L9 33 C9 40.5 55 40.5 55 33 L55 28 Z', fill: '#8e97a6' }),
        n('path', { d: 'M9 30.2 L9 33 C9 40.5 55 40.5 55 33 L55 30.2 C55 37.6 9 37.6 9 30.2 Z', fill: '#d63a2a' }),
        line('M9.6 32.6 C11 39 53 39 54.4 32.6', '#f4c542', 1.1),
        n('ellipse', { cx: 32, cy: 28, rx: 23, ry: 8.4, fill: '#d7dce4' }),
        n('ellipse', { cx: 32, cy: 28.4, rx: 20.4, ry: 6.8, fill: '#b8301f' }),
        ...[[31, 25], [33, 28.6], [30.5, 32.1]].flatMap(([x, y]) => [
            n('path', { d: `M${x - 13} ${y} C${x - 9} ${y - 3.2} ${x + 5} ${y - 3.2} ${x + 10} ${y} C${x + 5} ${y + 3} ${x - 9} ${y + 3} ${x - 13} ${y} Z`, fill: '#c3ccd6' }),
            n('path', { d: `M${x - 12} ${y - 0.6} C${x - 8} ${y - 3} ${x + 5} ${y - 3} ${x + 9.4} ${y - 0.4} C${x + 4} ${y - 1.6} ${x - 7} ${y - 1.8} ${x - 12} ${y - 0.6} Z`, fill: '#5f7183' }),
            n('path', { d: `M${x + 9.4} ${y} l3.6 -2.4 l-0.8 2.4 l0.8 2.4 z`, fill: '#7d8c9c' }),
            n('circle', { cx: x - 10.4, cy: y - 0.3, r: 0.65, fill: '#1d2230' }),
        ]),
        ...[[24, 27.2, 4.5], [38.5, 30.8, 5], [31, 33.6, 3.6], [40, 26.8, 2.6], [20, 30.6, 2.4]].map(([cx, cy, rx]) => n('ellipse', { cx, cy, rx, ry: 1.2, fill: '#c63b2a', opacity: 0.92 })),
        shine(13.5, 31, 0.9, 1.8),
    ],
    'soto-ayam': () => [
        ...bowl('#efc23f', [
            line('M15 26.5 C20 24 25 29 30 26 C35 23 40 28 46 25.4 M18 28.6 C24 27 28 30 34 28.4', '#fbf3d0', 1, { opacity: 0.9 }),
            ...[[20, 24.8, 20], [27, 27.4, -15], [33, 24.4, 10], [44, 27.2, -25], [31, 29.2, 30]].map(([x, y, r]) => line(`M${x - 3} ${y} L${x + 3} ${y}`, '#f6e8cc', 2, { transform: `rotate(${r} ${x} ${y})` })),
            n('ellipse', { cx: 38.5, cy: 24.4, rx: 4.6, ry: 2.8, fill: '#fbfaf6' }), n('circle', { cx: 38.5, cy: 24.4, r: 1.8, fill: '#f4b22b' }),
            ...[[21, 28.6], [44.5, 24]].map(([x, y]) => line(`M${x} ${y} q2.5 -1.8 5 -0.4`, '#f8f6ec', 1.3)),
            ...[[18, 26.6], [25, 23.8], [33, 26.6], [43, 29], [29, 24.2]].map(([x, y]) => n('circle', { cx: x, cy: y, r: 0.85, fill: '#4f9a3a' })),
            ...[[23.5, 26.4], [31, 27.8], [40, 27.4], [47.5, 26.6]].map(([x, y]) => n('ellipse', { cx: x, cy: y, rx: 1, ry: 0.6, fill: '#9a5a2a' })),
        ]),
        ...steam(),
        n('path', { d: 'M48.6 21.4 A6 6 0 0 1 58.8 25.6 Z', fill: '#6fa83f' }),
        n('path', { d: 'M50 21.9 A4.6 4.6 0 0 1 57.6 25.1 Z', fill: '#d9ec9a' }),
    ],
    'soto-sapi': () => [
        ...bowl('#d6a04e', [
            ...[[21, 25.4, -8], [29, 27.6, 6], [37, 24.6, -4], [43.5, 27.4, 10]].flatMap(([x, y, r]) => [
                n('rect', { x: x - 3.2, y: y - 2.2, width: 6.4, height: 4.4, rx: 1.2, fill: '#7a3e26', transform: `rotate(${r} ${x} ${y})` }),
                line(`M${x - 2.2} ${y - 1.2} L${x + 1.6} ${y - 1.2}`, '#a8633f', 0.8, { transform: `rotate(${r} ${x} ${y})` }),
            ]),
            n('path', { d: 'M31 23.6 A4 4 0 0 1 39 23.6 Z', fill: '#e5483a' }), n('path', { d: 'M32.2 23.5 A2.8 2.6 0 0 1 37.8 23.5 Z', fill: '#f39a8a' }),
            ...[[17.5, 27.2], [27, 24.2], [35, 29.4], [46, 24.8], [24.5, 29]].map(([x, y]) => n('circle', { cx: x, cy: y, r: 0.85, fill: '#4f9a3a' })),
            ...[[25, 27.6], [33, 26.8], [40.5, 28.8], [19.5, 24.6]].map(([x, y]) => n('ellipse', { cx: x, cy: y, rx: 1, ry: 0.6, fill: '#8a4a22' })),
            line('M14.5 27.2 C19 29 26 29.6 30 29', '#f2d49a', 0.9, { opacity: 0.7 }),
        ]),
        ...steam(),
    ],

    // Protein (plant)
    tempe: () => [
        ...plate(),
        ...[[14, 21, -4], [33, 23, 5]].flatMap(([x, y, r]) => [
            n('rect', { x, y, width: 18, height: 11, rx: 2.4, fill: '#d6b075', transform: `rotate(${r} ${x + 9} ${y + 5.5})` }),
            ...[[3, 3], [7, 2.5], [11, 3.5], [15, 2.8], [4, 7], [8.5, 6.5], [13, 7.6], [6, 9.4], [11, 9.6]].map(([dx, dy]) =>
                n('ellipse', { cx: x + dx, cy: y + dy, rx: 1.3, ry: 0.9, fill: '#f3e3bf', transform: `rotate(${r} ${x + 9} ${y + 5.5})` })),
        ]),
    ],
    tahu: () => [
        ...plate(),
        ...[[16, 24], [29, 21], [37, 27]].flatMap(([x, y]) => [
            n('path', { d: `M${x} ${y + 3} L${x + 7} ${y} L${x + 14} ${y + 3} L${x + 7} ${y + 6} Z`, fill: '#fff6df' }),
            n('path', { d: `M${x} ${y + 3} L${x + 7} ${y + 6} L${x + 7} ${y + 13} L${x} ${y + 10} Z`, fill: '#ecdcb5' }),
            n('path', { d: `M${x + 14} ${y + 3} L${x + 7} ${y + 6} L${x + 7} ${y + 13} L${x + 14} ${y + 10} Z`, fill: '#e1cd9f' }),
        ]),
    ],
    'kacang-merah': () => beans('#6e2a25', '#a8423a'),
    'kacang-hijau': () => beans('#5c7f33', '#7fa646'),
    edamame: () => [
        ...plate(),
        ...[[22, 27, -20], [32, 25, 10], [41, 29, -8], [28, 31, 25]].flatMap(([x, y, r]) => [
            n('path', { d: `M${x - 8} ${y} C${x - 6} ${y - 4} ${x + 6} ${y - 4} ${x + 8} ${y} C${x + 6} ${y + 3.5} ${x - 6} ${y + 3.5} ${x - 8} ${y} Z`, fill: '#7fb24a', transform: `rotate(${r} ${x} ${y})` }),
            ...[-4, 0, 4].map((dx) => n('circle', { cx: x + dx, cy: y, r: 1.6, fill: '#a5cf6b', transform: `rotate(${r} ${x} ${y})` })),
        ]),
    ],
    'susu-kedelai-tawar': () => glass('#efe2bf'),
    'orek-tempe': () => [
        ...plate(),
        ...pieces([[15, 30, 10], [19, 26, -25], [23, 31.5, 40], [25, 23.8, 5], [29, 28.4, -40], [33, 23.4, 30], [35, 31, -10], [39, 26.6, 55], [43, 30.4, -30], [46, 25.6, 15], [27, 33.6, -15], [38, 33.4, 20], [31, 20.8, -60], [21, 28.8, 80], [42, 22.4, -20], [48.5, 29.6, 60]], ['#7a4020', '#8e4e26', '#6a3418'], '#c98a50', { len: 3, width: 2.5 }),
        ...chilli([[24.5, 28.4], [36, 27.8], [41.5, 33.2]], 1.2),
    ],

    // Staples
    'nasi-merah': () => rice('#b7835f', '#d9a884'),
    'nasi-putih': () => rice('#f6f3ea', '#ddd7c8'),
    oatmeal: () => bowl('#e2cfa6', [
        ...[[22, 25], [27, 27.5], [32, 24.8], [37, 27], [42, 25.5], [30, 28.6], [25, 24]].map(([x, y], i) => n('ellipse', { cx: x, cy: y, rx: 2.2, ry: 1.2, fill: '#c9ad78', transform: `rotate(${i * 50} ${x} ${y})` })),
        n('circle', { cx: 38, cy: 24.6, r: 2.1, fill: '#4b3a8a' }), n('circle', { cx: 41.5, cy: 26.6, r: 1.8, fill: '#4b3a8a' }),
    ]),
    'ubi-jalar': () => [
        ...plate(),
        n('path', { d: 'M12 28 C12 20 26 18 38 20 C48 22 52 27 50 31 C47 36 32 36 22 35 C15 34 12 32 12 28 Z', fill: '#7b4a7a' }),
        n('ellipse', { cx: 43, cy: 27.5, rx: 6.5, ry: 6.8, fill: '#f0913f' }),
        n('ellipse', { cx: 43, cy: 27.5, rx: 4, ry: 4.3, fill: '#f6ad62' }),
        shine(22, 22.5, 6, 1.6, -6),
    ],
    kentang: () => [
        ...plate(),
        n('ellipse', { cx: 24, cy: 28, rx: 11, ry: 7.5, fill: '#d8b77a', transform: 'rotate(-10 24 28)' }),
        n('ellipse', { cx: 40, cy: 29.5, rx: 9.5, ry: 6.5, fill: '#cfac6c', transform: 'rotate(12 40 29.5)' }),
        ...[[20, 26], [27, 30], [38, 27.5], [43, 31]].map(([x, y]) => n('circle', { cx: x, cy: y, r: 0.9, fill: '#9c7c43' })),
        shine(21, 24.5, 4, 1.3, -10),
    ],
    jagung: () => [
        ...plate(),
        n('path', { d: 'M10 34 C16 26 22 24 26 26 C22 30 18 33 10 34 Z', fill: '#7fb24a' }),
        n('rect', { x: 16, y: 21, width: 34, height: 12, rx: 6, fill: '#f4c542', transform: 'rotate(-8 33 27)' }),
        ...Array.from({ length: 6 }, (_, i) => line(`M${21 + i * 5} 21.5 L${22 + i * 5} 33`, '#d9a321', 1, { transform: 'rotate(-8 33 27)' })),
        line('M17 27 L49 27', '#d9a321', 1, { transform: 'rotate(-8 33 27)' }),
        n('path', { d: 'M54 33 C48 30 42 31 38 34 C44 36 50 36 54 33 Z', fill: '#5f9a3a' }),
    ],
    'roti-gandum': () => [
        ...plate(),
        ...[[16, 15, -8], [29, 17, 8]].flatMap(([x, y, r]) => [
            n('path', { d: `M${x} ${y + 18} L${x} ${y + 7} C${x - 3} ${y + 1} ${x + 4} ${y - 2} ${x + 9.5} ${y + 1} C${x + 15} ${y - 2} ${x + 22} ${y + 1} ${x + 19} ${y + 7} L${x + 19} ${y + 18} Z`, fill: '#b9773e', transform: `rotate(${r} ${x + 9} ${y + 10})` }),
            n('path', { d: `M${x + 2} ${y + 16.5} L${x + 2} ${y + 7.6} C${x} ${y + 3} ${x + 5} ${y + 0.8} ${x + 9.5} ${y + 3} C${x + 14} ${y + 0.8} ${x + 19} ${y + 3} ${x + 17} ${y + 7.6} L${x + 17} ${y + 16.5} Z`, fill: '#e6c48d', transform: `rotate(${r} ${x + 9} ${y + 10})` }),
            ...[[6, 9], [11, 12], [14, 8], [8, 14]].map(([dx, dy]) => n('ellipse', { cx: x + dx, cy: y + dy, rx: 0.9, ry: 0.5, fill: '#a5763f', transform: `rotate(${r} ${x + 9} ${y + 10})` })),
        ]),
    ],
    lontong: () => [
        ...plate(),
        n('rect', { x: 12, y: 21, width: 26, height: 11, rx: 5.5, fill: '#5f9a3a' }),
        line('M16 22 L16 31 M22 21.3 L22 31.7 M28 21.3 L28 31.7', '#4a7d2c', 1.1),
        n('ellipse', { cx: 38, cy: 26.5, rx: 3.6, ry: 5.5, fill: '#4a7d2c' }),
        ...[[43, 30], [49, 27.5]].map(([x, y]) => n('rect', { x: x - 3.5, y: y - 3.5, width: 7, height: 7, rx: 1.6, fill: '#f3f1e6' })),
    ],

    // Vegetables
    bayam: () => leaves('#3f7d34', '#55993f'),
    kangkung: () => leaves('#4f8f35', '#6cad4a', { stems: '#9cc96a' }),
    brokoli: () => [
        ...plate(),
        ...[[22, 25], [31, 22], [40, 25.5], [27, 29.5], [36, 30]].flatMap(([x, y]) => [
            line(`M${x} ${y + 2} L${x + 1} ${y + 7}`, '#9cc96a', 3),
            n('circle', { cx: x - 2.6, cy: y, r: 3.4, fill: '#3f8a3a' }), n('circle', { cx: x + 2.6, cy: y, r: 3.4, fill: '#3f8a3a' }),
            n('circle', { cx: x, cy: y - 2.4, r: 3.6, fill: '#4a9a42' }), n('circle', { cx: x - 0.6, cy: y - 3, r: 1.2, fill: '#7fc26a' }),
        ]),
    ],
    buncis: () => [
        ...plate(),
        ...[[14, 30, 46, 22], [16, 33, 48, 26], [18, 26, 44, 33], [20, 31.5, 50, 30]].map(([x1, y1, x2, y2]) => line(`M${x1} ${y1} Q32 ${(y1 + y2) / 2 - 3} ${x2} ${y2}`, '#5aa04a', 3.6)),
        ...[[14, 30], [16, 33], [18, 26], [20, 31.5]].map(([x, y]) => n('circle', { cx: x, cy: y, r: 1.2, fill: '#3f7d34' })),
    ],
    sawi: () => leaves('#6fae4c', '#8cc66a', { stems: '#e8f2d8' }),
    wortel: () => [
        ...plate(),
        n('path', { d: 'M12 22 C24 19 38 22 44 24.5 C38 27 24 28.5 12 26 Z', fill: '#f08a2c' }),
        line('M44 24.5 l6 -3 M44.5 24.8 l6 0.6 M44 25 l5 3', '#5aa04a', 1.6),
        ...[[22, 31.5], [31, 32.5], [40, 31.5]].flatMap(([x, y]) => [n('ellipse', { cx: x, cy: y, rx: 4.5, ry: 3, fill: '#f08a2c' }), n('ellipse', { cx: x, cy: y, rx: 2.2, ry: 1.4, fill: '#f6a85a' })]),
    ],
    tomat: () => [
        shadow(16),
        n('circle', { cx: 32, cy: 28, r: 14, fill: '#e5483a' }),
        n('path', { d: 'M32 15.5 l3 3 l4 -1 l-2 3.5 l3 2.5 l-4 0.5 l-1 3.5 l-3 -2.5 l-3 2.5 l-1 -3.5 l-4 -0.5 l3 -2.5 l-2 -3.5 l4 1 z', fill: '#4f9a3a' }),
        shine(25, 23, 3.4, 2, -30),
    ],
    timun: () => [
        ...plate(),
        n('rect', { x: 12, y: 20, width: 28, height: 10, rx: 5, fill: '#4f8f3a' }),
        line('M16 23 L36 23', '#6fae4c', 1.2),
        ...[[40, 30], [47, 27], [33, 32]].flatMap(([x, y]) => [n('ellipse', { cx: x, cy: y, rx: 5, ry: 4.2, fill: '#3f7d34' }), n('ellipse', { cx: x, cy: y, rx: 4, ry: 3.3, fill: '#d4ebb5' }), n('ellipse', { cx: x, cy: y, rx: 1.8, ry: 1.3, fill: '#b9dc8e' })]),
    ],
    terong: () => [
        shadow(20),
        n('path', { d: 'M14 34 C10 28 16 20 26 20 C34 20 40 15 46 13 C50 16 51 21 48 25 C44 33 26 40 14 34 Z', fill: '#5b3a6e' }),
        n('path', { d: 'M44 12 C47 10 52 11 53 14 C50 14 49 17 47 18 C45 16 44 14 44 12 Z', fill: '#4f9a3a' }),
        line('M50 11 L54 6', '#4f9a3a', 2),
        shine(24, 26, 7, 2, -18),
    ],
    'kacang-panjang': () => [
        ...plate(),
        ...[0, 3, 6].map((d) => line(`M12 ${27 + d} C20 ${20 + d} 30 ${35 + d} 38 ${26 + d} C44 ${20 + d} 50 ${26 + d} 52 ${24 + d}`, '#4f9a3a', 2.6)),
    ],
    tauge: () => bowl('#eeead8', [
        ...[[18, 25], [24, 27], [30, 24.5], [36, 27], [42, 25], [27, 29], [39, 29]].flatMap(([x, y], i) => [
            line(`M${x} ${y} q3 -3 6 ${i % 2 ? 1 : -1}`, '#f8f6ec', 1.8),
            n('ellipse', { cx: x + 6, cy: y + (i % 2 ? 1 : -1), rx: 1.6, ry: 1.1, fill: '#d6d36a' }),
        ]),
    ]),
    'labu-siam': () => [
        ...plate(),
        ...[[21, 28, -10], [32, 26, 6], [42, 29, -4]].flatMap(([x, y, r]) => [
            n('path', { d: `M${x - 7} ${y} A7 6 0 0 1 ${x + 7} ${y} Z`, fill: '#8fbf5a', transform: `rotate(${r} ${x} ${y})` }),
            n('path', { d: `M${x - 5.6} ${y - 0.2} A5.6 4.6 0 0 1 ${x + 5.6} ${y - 0.2} Z`, fill: '#d4ebb0', transform: `rotate(${r} ${x} ${y})` }),
        ]),
    ],
    kol: () => bowl('#bcd98f', [
        ...[[22, 26], [30, 24.5], [38, 25.5], [44, 27], [26, 28.8], [35, 28.6]].map(([x, y], i) => line(`M${x - 4} ${y} q4 -3 8 0`, i % 2 ? '#e3f0c8' : '#9cc96a', 1.6)),
    ]),
    'tumis-kangkung': () => [
        ...plate(),
        line('M13 30 C20 26 27 31 34 27 C40 24 45 28 51 25 M15 33 C22 30 30 34 37 30.6 C42 28.6 46 31 50 29.6 M18 26.5 C24 24 30 27 36 24.5', '#8cbf5a', 2),
        ...[[17, 27, -20], [24, 23.6, 15], [31, 29, -8], [38, 23.2, 20], [44, 28.6, -15], [27, 33, 10], [36, 33, -20], [47, 24.5, 30], [21, 31.4, 25]].map(([x, y, r], i) =>
            n('path', { d: `M${x - 5} ${y} C${x - 2} ${y - 3} ${x + 3} ${y - 2.6} ${x + 5} ${y} C${x + 3} ${y + 2.4} ${x - 2} ${y + 2.6} ${x - 5} ${y} Z`, fill: i % 2 ? '#3f7d34' : '#4f8f3a', transform: `rotate(${r} ${x} ${y})` })),
        ...chilli([[23, 28.4], [34, 26], [41, 31.5]]),
        ...garlic([[29, 24.6], [45, 26.4], [19, 33.6]]),
    ],
    'tumis-tauge': () => [
        ...plate(),
        ...[[14, 30, 1], [19, 26, -1], [24, 31.5, 1], [27, 24.5, -1], [32, 29, 1], [36, 24, -1], [40, 31, 1], [43, 26.5, -1], [20, 34, -1], [34, 33.6, 1], [29, 33, -1]].flatMap(([x, y, d]) => [
            line(`M${x} ${y} q4 ${-3 * d} 8 ${-0.6 * d}`, '#cfc7a2', 2.8),
            line(`M${x} ${y} q4 ${-3 * d} 8 ${-0.6 * d}`, '#f8f5e6', 1.7),
            n('ellipse', { cx: x + 8.2, cy: y - 0.6 * d, rx: 1.5, ry: 1, fill: '#d2c95c' }),
        ]),
        line('M16 28 L26 23.4 M31 32.4 L43 27.2 M22 33.6 L30 30.4', '#4f9a3a', 1.6),
        ...chilli([[25.5, 28], [39.5, 28.8]], 1.3),
    ],
    'tumis-kacang-panjang': () => [
        ...plate(),
        ...pieces([[16, 29, 20], [21, 25, -30], [26, 31, 60], [28, 24, 10], [33, 28.5, -50], [38, 24.6, 35], [41, 30.6, -15], [46, 26.6, 70], [23, 33.8, -10], [35, 33.4, 25], [47, 31.5, -40], [31, 21.8, -70]], ['#4f9a3a', '#5fae48', '#468a33'], '#a8d878'),
        ...chilli([[25, 28], [43, 28.4], [30.5, 32.4]], 1.3),
        ...garlic([[19, 31.6], [37, 27.6]]),
    ],

    // Fruit
    pisang: () => [
        shadow(22),
        n('path', { d: 'M10 22 C14 34 30 40 46 32 C50 30 53 26 54 23 C50 25 47 27 43 28 C32 31 20 29 14 21 Z', fill: '#f6d34a' }),
        n('path', { d: 'M14 21 C20 29 32 31 43 28 C40 30.6 30 33 21 29.5 C17 27.6 15 24.5 14 21 Z', fill: '#e8b92e' }),
        n('path', { d: 'M9 20 l2.6 -2.4 l2.4 3 z', fill: '#6b4a2a' }), n('circle', { cx: 54.2, cy: 22.8, r: 1.3, fill: '#6b4a2a' }),
        shine(30, 34, 8, 1.4, -10),
    ],
    alpukat: () => [
        shadow(20),
        ...[[22, -8], [42, 8]].flatMap(([x, r]) => [
            n('path', { d: `M${x} 10 C${x + 8} 10 ${x + 10} 22 ${x + 10} 30 C${x + 10} 38 ${x + 5} 42 ${x} 42 C${x - 5} 42 ${x - 10} 38 ${x - 10} 30 C${x - 10} 22 ${x - 8} 10 ${x} 10 Z`, fill: '#3f6b2a', transform: `rotate(${r} ${x} 26)` }),
            n('path', { d: `M${x} 12.5 C${x + 6.5} 12.5 ${x + 8} 22.5 ${x + 8} 29.5 C${x + 8} 36.5 ${x + 4} 39.5 ${x} 39.5 C${x - 4} 39.5 ${x - 8} 36.5 ${x - 8} 29.5 C${x - 8} 22.5 ${x - 6.5} 12.5 ${x} 12.5 Z`, fill: '#d7e48f', transform: `rotate(${r} ${x} 26)` }),
        ]),
        n('circle', { cx: 42.6, cy: 30, r: 5, fill: '#8a5a2b' }), shine(41, 28.4, 1.6, 1),
        n('ellipse', { cx: 21.4, cy: 30, rx: 4.6, ry: 5, fill: '#c2d27a' }),
    ],
    pepaya: () => [
        shadow(22),
        n('path', { d: 'M8 34 C14 18 30 10 54 14 C50 26 36 38 8 34 Z', fill: '#7fae3a' }),
        n('path', { d: 'M11 32.5 C17 19 31 12.5 51.5 15.5 C47.5 25.5 34 35.5 11 32.5 Z', fill: '#f39a4a' }),
        n('path', { d: 'M19 28 C25 21 34 18 44 18.5 C40 24 32 28.5 19 28 Z', fill: '#f6b46e' }),
        ...[[24, 26], [28, 24], [32, 23], [36, 22], [40, 21.2], [30, 26], [35, 25]].map(([x, y]) => n('circle', { cx: x, cy: y, r: 1.2, fill: '#1d1d22' })),
    ],
    jeruk: () => [
        shadow(17),
        n('circle', { cx: 31, cy: 28, r: 14, fill: '#f6a13a' }),
        ...[[26, 24], [33, 22], [37, 29], [28, 32], [24, 29], [35, 34]].map(([x, y]) => n('circle', { cx: x, cy: y, r: 0.7, fill: '#e08a22' })),
        n('path', { d: 'M33 14.5 C37 9 44 9 47 12 C42 15 37 16 33 14.5 Z', fill: '#4f9a3a' }),
        shine(25, 22, 3.6, 2.2, -30),
    ],
    apel: () => [
        shadow(17),
        n('path', { d: 'M32 19 C24 13 13 17 14 28 C15 38 24 43 32 40 C40 43 49 38 50 28 C51 17 40 13 32 19 Z', fill: '#d9443a' }),
        line('M32 19 C32 15 33 12 35 10', '#6b4a2a', 1.8),
        n('path', { d: 'M35 13 C38 9 44 9 46 11 C42 14 38 15 35 13 Z', fill: '#4f9a3a' }),
        shine(22, 24, 3.4, 2.4, -30),
    ],
    mangga: () => [
        shadow(20),
        n('path', { d: 'M12 28 C12 17 26 12 38 14 C50 16 54 26 50 33 C46 40 30 42 20 38 C14 36 12 33 12 28 Z', fill: '#f6b73c' }),
        n('path', { d: 'M36 15 C46 17 52 24 50 31 C46 26 42 20 36 15 Z', fill: '#e8553a', opacity: 0.55 }),
        line('M36 14 l3 -4', '#6b4a2a', 1.6), shine(22, 22, 6, 2, -20),
    ],
    'jambu-biji': () => [
        shadow(20),
        n('circle', { cx: 23, cy: 27, r: 12, fill: '#9cc95a' }),
        n('circle', { cx: 43, cy: 30, r: 10, fill: '#8ab84a' }),
        n('circle', { cx: 43, cy: 30, r: 8.4, fill: '#f08a8a' }),
        ...[[40, 28], [44, 26.5], [46, 31], [41, 33], [44, 30]].map(([x, y]) => n('circle', { cx: x, cy: y, r: 0.9, fill: '#fff2d2' })),
        shine(18, 22, 3.4, 2.2, -30),
    ],
    semangka: () => [
        shadow(24),
        n('path', { d: 'M6 20 C10 38 54 38 58 20 Z', fill: '#3f8a3a' }),
        n('path', { d: 'M8.5 20 C12 34.5 52 34.5 55.5 20 Z', fill: '#d6ecb4' }),
        n('path', { d: 'M10.5 20 C14 32 50 32 53.5 20 Z', fill: '#e84a5a' }),
        ...[[20, 24], [27, 27], [34, 26], [41, 24.5], [30, 22.6], [46, 22.4]].map(([x, y]) => n('ellipse', { cx: x, cy: y, rx: 0.9, ry: 1.4, fill: '#1d1d22' })),
    ],

    // Dairy
    'susu-rendah-lemak': () => glass('#fbfbf7'),
    'susu-full-cream': () => glass('#f9edc8', { level: 0.84 }),
    'yogurt-tawar': () => [
        shadow(15),
        n('path', { d: 'M18 17 L46 17 L42.5 42 C38 44 26 44 21.5 42 Z', class: 'fa-cup' }),
        n('path', { d: 'M19.6 26 L44.4 26 L43.4 33 L20.6 33 Z', fill: '#4aa6e8' }),
        n('ellipse', { cx: 32, cy: 17, rx: 14, ry: 3.4, fill: '#fbfbf7' }),
        n('path', { d: 'M27 16.6 c2 -2.6 6 -2.6 8 0', fill: '#ffffff' }),
    ],

    // Nuts & fats
    'kacang-tanah': () => nutPile('#d9a86a', 'peanut'),
    almond: () => nutPile('#a8683a', 'almond'),
    'minyak-zaitun': () => [
        shadow(13),
        n('path', { d: 'M27 12 L37 12 L37 17 C42 20 43 24 43 28 L43 41 C43 43 21 43 21 41 L21 28 C21 24 22 20 27 17 Z', fill: '#c9b43a', opacity: 0.9 }),
        n('rect', { x: 28, y: 6, width: 8, height: 6.5, rx: 1.5, fill: '#3d6b2a' }),
        n('rect', { x: 23, y: 27, width: 18, height: 9, rx: 1.5, fill: '#f6f1dc' }),
        n('path', { d: 'M28 33 C30 28 34 28 36 30', stroke: '#5aa04a', 'stroke-width': 1.6, fill: 'none', 'stroke-linecap': 'round' }),
        shine(25, 22, 1.2, 4),
    ],
    'bumbu-kacang': () => bowl('#9a5a2a', [
        ...[[24, 25.5], [30, 27.5], [36, 25.2], [41, 27.2]].map(([x, y]) => n('ellipse', { cx: x, cy: y, rx: 1.6, ry: 1, fill: '#c98a4a' })),
        n('path', { d: 'M20 25 C26 23 34 28 44 24.5', stroke: '#b8723a', 'stroke-width': 1.4, fill: 'none' }),
    ]),

    // Drinks
    'teh-tawar': () => glass('#b5642a', { steam: true, level: 0.66 }),
    'es-teh-manis': () => glass('#c46a2a', { ice: true, straw: true, level: 0.82 }),

    // Limit
    santan: () => [
        ...bowl('#f7f3ea', [n('path', { d: 'M22 25 C27 23.4 36 23.4 42 25.6', stroke: '#e6dfcd', 'stroke-width': 1.2, fill: 'none' })]),
        n('path', { d: 'M44 18 A9 9 0 0 1 62 18 Z', fill: '#6b4a2a' }),
        n('path', { d: 'M46 18 A7 6.6 0 0 1 60 18 Z', fill: '#fbfaf4' }),
    ],
    gorengan: () => [
        ...plate(),
        ...[[22, 27, 10, 7], [38, 26, 11, 7.5], [30, 31, 9, 5]].flatMap(([x, y, rx, ry], i) => [
            n('path', { d: `M${x - rx} ${y} C${x - rx} ${y - ry} ${x - 3} ${y - ry - 1} ${x} ${y - ry} C${x + 4} ${y - ry - 2} ${x + rx} ${y - ry + 1} ${x + rx} ${y} C${x + rx + 1} ${y + ry - 2} ${x + 2} ${y + ry} ${x} ${y + ry - 1} C${x - 4} ${y + ry + 1} ${x - rx - 1} ${y + 2} ${x - rx} ${y} Z`, fill: i === 2 ? '#c98a30' : '#d99a3a' }),
            ...[[-4, -2], [2, -3], [5, 1], [-2, 2], [-6, 1]].map(([dx, dy]) => n('circle', { cx: x + dx, cy: y + dy, r: 1.2, fill: '#b8772a' })),
            line(`M${x - 3} ${y - 1} l2 1.5 M${x + 1} ${y + 1} l2 -1`, '#5aa04a', 1.2),
        ]),
    ],
    jeroan: () => bowl('#8a4a2a', [
        ...[[22, 25], [30, 27], [38, 25], [44, 27.2], [27, 24]].flatMap(([x, y]) => [
            n('rect', { x: x - 4, y: y - 2.4, width: 8, height: 4.8, rx: 1.6, fill: '#c9a27a' }),
            line(`M${x - 2.5} ${y - 1} l1.5 1 l1.5 -1 l1.5 1 l1.5 -1`, '#9a7650', 0.8),
        ]),
    ]),
    'kulit-ayam': () => [
        ...plate(),
        ...[[22, 27, -12], [34, 25, 10], [42, 30, -5], [28, 31, 15]].map(([x, y, r]) =>
            n('path', { d: `M${x - 7} ${y} q2 -4 4 -1 q2 -4 4 -1 q2 -4 4 -1 q2 3 -1 5 q-2 3 -4 1 q-2 3 -4 1 q-3 1 -3 -3 z`, fill: '#e0a24a', transform: `rotate(${r} ${x} ${y})` })),
    ],
    'ayam-goreng-tepung': () => [
        ...plate(),
        line('M38 26 L49 21', '#f2ead9', 4.2),
        n('circle', { cx: 50, cy: 19.4, r: 2.4, fill: '#f2ead9' }), n('circle', { cx: 51, cy: 22.6, r: 2.4, fill: '#f2ead9' }),
        n('path', { d: 'M12 28 C11 21 17 17 23 18 C27 15 33 16 36 19 C41 19 44 24 41 28 C43 33 37 37 31 35.5 C27 38 20 37 18 34 C13 34 11 31 12 28 Z', fill: '#d48a32' }),
        ...[[17, 24], [23, 21], [30, 20.5], [36, 23], [20, 30], [27, 27], [34, 30], [38, 27]].map(([x, y]) => n('circle', { cx: x, cy: y, r: 1.6, fill: '#e8a84a' })),
        ...[[19, 27], [26, 24], [31, 32]].map(([x, y]) => n('circle', { cx: x, cy: y, r: 1.1, fill: '#a8641e' })),
    ],
    'gula-pasir': () => [
        shadow(20),
        ...[[20, 24], [33, 21], [27, 31]].flatMap(([x, y]) => [
            n('path', { d: `M${x} ${y + 3} L${x + 7} ${y} L${x + 14} ${y + 3} L${x + 7} ${y + 6} Z`, fill: '#ffffff' }),
            n('path', { d: `M${x} ${y + 3} L${x + 7} ${y + 6} L${x + 7} ${y + 13} L${x} ${y + 10} Z`, fill: '#e9ecf2' }),
            n('path', { d: `M${x + 14} ${y + 3} L${x + 7} ${y + 6} L${x + 7} ${y + 13} L${x + 14} ${y + 10} Z`, fill: '#d6dae3' }),
        ]),
    ],
    'ayam-goreng': () => drumstick('#bf7428', [
        n('path', { d: 'M14 31.6 C18 34.6 30 35.4 38 32.2 C33 35.2 22 36 17 34.4 C15.6 33.9 14.6 32.9 14 31.6 Z', fill: '#8a4c1a', opacity: 0.6 }),
        ...[[18, 24, 3.4, 1.6], [27, 22.4, 3.8, 1.5], [33, 28.4, 4.2, 1.8], [22, 30.4, 3.2, 1.3]].map(([cx, cy, rx, ry]) => n('ellipse', { cx, cy, rx, ry, fill: '#9a5a1e', opacity: 0.55 })),
        ...[[16, 27.4], [24, 26], [30, 24.6], [36, 26.6], [27, 31.6]].map(([x, y]) => n('circle', { cx: x, cy: y, r: 0.9, fill: '#e3a552' })),
        shine(22, 21.6, 5, 1.4, -8),
        ...[[45, 31.4, 1.3], [48, 34, 1], [15.5, 35.6, 1.1], [20, 37, 0.9], [42, 35.8, 1.2], [36, 36.6, 0.9], [51.5, 31.2, 0.8]].map(([cx, cy, r]) => n('circle', { cx, cy, r, fill: '#d9a24a' })),
    ]),
    'tempe-goreng': () => [
        ...plate(),
        ...[[14, 21, -4], [33, 23, 5]].flatMap(([x, y, r]) => {
            const t = `rotate(${r} ${x + 9} ${y + 5.5})`;
            return [
                n('rect', { x: x - 0.6, y: y + 0.9, width: 19.2, height: 11.2, rx: 2.6, fill: '#7d4a1e', transform: t }),
                n('rect', { x, y, width: 18, height: 11, rx: 2.4, fill: '#b8742e', transform: t }),
                ...[[3, 3], [7, 2.5], [11, 3.5], [15, 2.8], [4, 7], [8.5, 6.5], [13, 7.6], [6, 9.4], [11, 9.6]].map(([dx, dy]) =>
                    n('ellipse', { cx: x + dx, cy: y + dy, rx: 1.3, ry: 0.9, fill: '#d99a4e', transform: t })),
            ];
        }),
        shine(20, 22.6, 4, 0.9, -4),
    ],
    'tempe-goreng-tepung': () => [
        ...plate(),
        ...[[22.5, 27, -6], [40.5, 27.6, 7]].flatMap(([x, y, r]) => {
            const t = `rotate(${r} ${x} ${y})`;
            return [
                n('path', { d: blob(x, y + 0.6, 11, 7.4), fill: '#c47f28', transform: t }),
                n('path', { d: blob(x, y - 0.2, 10, 6.4), fill: '#e2a443', transform: t }),
                ...[[-6, -3], [-1, -4], [4.5, -3.2], [7, 1], [-7, 1.6], [-2, 2.6], [3, 3.4], [1, -0.6]].map(([dx, dy], i) =>
                    n('circle', { cx: x + dx, cy: y + dy, r: i % 2 ? 1.2 : 1.5, fill: '#f1c46a', transform: t })),
                ...[[-4, 0], [5, -1], [0, 4.4]].map(([dx, dy]) => n('circle', { cx: x + dx, cy: y + dy, r: 0.75, fill: '#9f5f1c', transform: t })),
                line(`M${x - 3} ${y + 1} l2.2 0.8 M${x + 2} ${y - 2} l2 -0.8`, '#5aa04a', 1.1, { transform: t }),
            ];
        }),
    ],
    'teri-kacang': () => [
        ...plate(),
        ...[[19, 31], [25, 28.5], [31, 31.5], [37, 28.6], [43, 31.2], [28, 25.4], [40, 25], [22.5, 34], [34, 34.4], [46, 27.6], [16, 27.6], [33, 22.6]].map(([x, y], i) =>
            n('ellipse', { cx: x, cy: y, rx: 2.3, ry: 1.5, fill: i % 3 ? '#a4472a' : '#c2643a', transform: `rotate(${(i * 47) % 180} ${x} ${y})` })),
        ...[[15, 24.8, 1], [22, 24.4, 0], [33, 26, 0], [40.6, 29.6, 1], [27.6, 29.4, 1], [37, 33.2, 0], [24.6, 32.4, 0], [43.6, 24.8, 1], [30, 21.2, 0], [46, 31.8, 1]].flatMap(([x, y, up]) => [
            line(`M${x} ${y} q3.5 ${up ? -2 : 2} 7 0`, '#d8bd84', 1.5),
            n('circle', { cx: x + 0.3, cy: y, r: 0.55, fill: '#3a3026' }),
        ]),
        ...[[21, 29.6], [35, 30.4], [44, 33.6], [29.6, 24.4], [17.6, 33]].map(([x, y]) => n('ellipse', { cx: x, cy: y, rx: 1, ry: 0.55, fill: '#e2452f' })),
    ],
    cookies: () => [
        ...plate(),
        ...[[22, 27.4, -8], [41, 26.4, 10], [31.5, 32, 0]].flatMap(([x, y, r]) => {
            const t = `rotate(${r} ${x} ${y})`;
            return [
                n('ellipse', { cx: x, cy: y + 1, rx: 9.2, ry: 5.6, fill: '#a86a32', transform: t }),
                n('ellipse', { cx: x, cy: y, rx: 9, ry: 5.2, fill: '#dca45e', transform: t }),
                ...[[-4.5, -1], [0, -2.6], [3.8, 0.4], [-1.6, 1.8], [5.2, -2.2], [-5.6, 1.8], [1.6, 3]].map(([dx, dy]) =>
                    n('ellipse', { cx: x + dx, cy: y + dy, rx: 1.2, ry: 0.85, fill: '#4a2c1a', transform: t })),
            ];
        }),
        shine(18.6, 25, 3.4, 1, -8),
    ],

    // Not in the food guide
    whey: () => [
        shadow(14),
        n('path', { d: 'M21 15 L43 15 L40.5 42 C36 44 28 44 23.5 42 Z', fill: 'url(#ring-grad)' }),
        n('rect', { x: 19.5, y: 10, width: 25, height: 6.5, rx: 2, class: 'fa-shaker-lid' }),
        n('rect', { x: 27, y: 5, width: 10, height: 5.5, rx: 1.6, class: 'fa-shaker-lid' }),
        n('rect', { x: 23.5, y: 22, width: 17, height: 11, rx: 2, fill: '#ffffff', opacity: 0.9 }),
        n('path', { d: 'M27 25 l2 6 l3 -5 l3 5 l2 -6', stroke: '#ff4f4f', 'stroke-width': 1.7, fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }),
        line('M24.5 18 L26 39', '#ffffff', 1.4, { opacity: 0.35 }),
    ],
    custom: () => [
        ...plate(),
        n('path', { d: 'M14 32 C14 20 22 14 32 14 C42 14 50 20 50 32 Z', class: 'fa-cloche' }),
        n('rect', { x: 12, y: 31, width: 40, height: 3, rx: 1.5, class: 'fa-cloche' }),
        n('circle', { cx: 32, cy: 12.5, r: 2.4, class: 'fa-cloche' }),
        n('path', { d: 'M20 27 C20 21 25 17.5 30 17', stroke: '#ffffff', 'stroke-width': 1.6, fill: 'none', opacity: 0.45, 'stroke-linecap': 'round' }),
    ],
    quick: () => [
        ...bowl('#e9d9b5', [
            ...[[24, 25], [31, 27], [38, 25], [27, 28.4], [36, 28.6]].map(([x, y]) => n('ellipse', { cx: x, cy: y, rx: 2.6, ry: 1.5, fill: '#c98a4a' })),
            n('circle', { cx: 42, cy: 26.8, r: 1.8, fill: '#5aa04a' }), n('circle', { cx: 21, cy: 27, r: 1.6, fill: '#e5483a' }),
        ]),
        line('M24 17 C22 14 26 12 24 9', '#9aa3b5', 1.3, { opacity: 0.7 }),
        line('M32 16 C30 13 34 11 32 8', '#9aa3b5', 1.3, { opacity: 0.7 }),
        line('M40 17 C38 14 42 12 40 9', '#9aa3b5', 1.3, { opacity: 0.7 }),
    ],
};

/** Picture for foods without their own drawing, by food-guide category. */
const BY_CATEGORY = {
    protein_animal: 'dada-ayam-tanpa-kulit', protein_plant: 'tempe', staple: 'nasi-putih', vegetable: 'bayam',
    fruit: 'jeruk', dairy: 'susu-rendah-lemak', nuts_fats: 'almond', beverage: 'teh-tawar', limit: 'gorengan',
};

export const FOOD_ART_KEYS = Object.keys(ART);

/** The drawing as plain data ({ tag, attrs } tree) — used by tests. */
export const artNodes = (key) => (ART[key] ?? ART.custom)();

/** Art key for a food-log entry or a food: slug → category → kind fallback. */
export function artKey({ slug = null, category = null, kind = null } = {}) {
    if (slug && ART[slug]) return slug;
    if (kind === 'whey') return 'whey';
    if (kind === 'quick') return 'quick';
    if (kind === 'custom') return 'custom';
    if (category && BY_CATEGORY[category]) return BY_CATEGORY[category];
    return 'custom';
}

function build(parent, node) {
    if (!node) return;
    if (Array.isArray(node)) {
        node.forEach((child) => build(parent, child));
        return;
    }
    parent.append(svgEl(node.tag, node.attrs));
}

/** An <svg> picture for the given art key (decorative: aria-hidden). */
export function foodArt(key) {
    const svg = svgEl('svg', { class: 'food-art', viewBox: '0 0 64 48', 'aria-hidden': 'true', focusable: 'false' });
    build(svg, (ART[key] ?? ART.custom)());
    return svg;
}

/** Fill every [data-food-art] element (value = slug; data-food-category / data-food-kind as fallbacks). */
export function hydrateFoodArt(root = document) {
    for (const node of root.querySelectorAll('[data-food-art]')) {
        if (node.dataset.foodArtReady) continue;
        node.dataset.foodArtReady = '1';
        node.replaceChildren(foodArt(artKey({ slug: node.dataset.foodArt || null, category: node.dataset.foodCategory || null, kind: node.dataset.foodKind || null })));
    }
}
