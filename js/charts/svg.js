/**
 * Hand-built inline SVG charts — no chart library. Styling comes from CSS
 * classes (theme-aware, CSP-safe: no inline style attributes). Each chart
 * gets role="img" and a text summary for screen readers.
 */
import { svgEl } from '../lib/dom.js';

const W = 340;
const PAD = { top: 12, right: 12, bottom: 26, left: 40 };

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const shortDate = (iso) => dateFmt.format(new Date(`${iso}T00:00:00Z`));

function niceStep(range, ticks) {
    const raw = range / Math.max(1, ticks);
    const mag = 10 ** Math.floor(Math.log10(raw || 1));
    const norm = raw / mag;
    return (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
}

function yScale(values, height, { includeZero = false, padRatio = 0.08, extra = [] } = {}) {
    const all = values.concat(extra).filter((v) => Number.isFinite(v));
    let min = Math.min(...all);
    let max = Math.max(...all);
    if (includeZero) min = Math.min(0, min);
    if (min === max) {
        min -= 1;
        max += 1;
    }
    const pad = (max - min) * padRatio;
    min = includeZero && min >= 0 ? 0 : min - pad;
    max += pad;
    const step = niceStep(max - min, 4);
    min = Math.floor(min / step) * step;
    max = Math.ceil(max / step) * step;
    const inner = height - PAD.top - PAD.bottom;
    const y = (v) => PAD.top + inner - ((v - min) / (max - min)) * inner;
    const ticks = [];
    for (let v = min; v <= max + step / 2; v += step) ticks.push(Math.round(v * 100) / 100);
    return { y, ticks };
}

function frame(height, label) {
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${height}`, class: 'chart', role: 'img', 'aria-label': label, preserveAspectRatio: 'xMidYMid meet' });
    const title = svgEl('title');
    title.textContent = label;
    svg.append(title);
    return svg;
}

function gridLines(svg, ticks, y, format) {
    for (const t of ticks) {
        svg.append(svgEl('line', { class: 'grid', x1: PAD.left, x2: W - PAD.right, y1: y(t), y2: y(t) }));
        const text = svgEl('text', { x: PAD.left - 6, y: y(t) + 4, 'text-anchor': 'end' });
        text.textContent = format(t);
        svg.append(text);
    }
}

function empty(container, message) {
    const p = document.createElement('p');
    p.className = 'chart-empty';
    p.textContent = message;
    container.replaceChildren(p);
}

/**
 * Line chart over dates.
 * series: [{ points: [{date, value}], className: 'line'|'line line--2', dots: bool, dotClass }]
 */
export function lineChart(container, { series, height = 200, label, format = (v) => String(v), emptyMessage = 'Not enough data yet.', band = null }) {
    const points = series.flatMap((s) => s.points).filter((p) => Number.isFinite(p.value));
    if (points.length === 0) return empty(container, emptyMessage);

    const times = points.map((p) => Date.parse(`${p.date}T00:00:00Z`));
    let t0 = Math.min(...times);
    let t1 = Math.max(...times);
    if (t0 === t1) {
        t0 -= 86400000 * 3;
        t1 += 86400000 * 3;
    }
    const x = (date) => PAD.left + ((Date.parse(`${date}T00:00:00Z`) - t0) / (t1 - t0)) * (W - PAD.left - PAD.right);
    const { y, ticks } = yScale(points.map((p) => p.value), height, { extra: band ? [band.min, band.max] : [] });

    const svg = frame(height, label);
    gridLines(svg, ticks, y, format);
    if (band) {
        svg.append(svgEl('rect', { class: 'band', x: PAD.left, width: W - PAD.left - PAD.right, y: y(band.max), height: Math.max(0, y(band.min) - y(band.max)) }));
    }

    for (const s of series) {
        const pts = s.points.filter((p) => Number.isFinite(p.value));
        if (s.line !== false && pts.length > 1) {
            const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
            svg.append(svgEl('path', { class: s.className || 'line', d }));
        }
        if (s.dots || pts.length === 1) {
            for (const p of pts) svg.append(svgEl('circle', { class: s.dotClass || 'dot', cx: x(p.date), cy: y(p.value), r: 3 }));
        }
    }

    // X labels: first, middle, last.
    const dates = [...new Set(points.map((p) => p.date))].sort();
    const picks = dates.length <= 3 ? dates : [dates[0], dates[Math.floor(dates.length / 2)], dates[dates.length - 1]];
    for (const d of picks) {
        const text = svgEl('text', { x: x(d), y: height - 6, 'text-anchor': 'middle' });
        text.textContent = shortDate(d);
        svg.append(text);
    }

    container.replaceChildren(svg);
}

/**
 * Bar chart. bars: [{ label, value }]; optional target band {min, max}.
 */
export function barChart(container, { bars, height = 180, label, band = null, format = (v) => String(v), emptyMessage = 'No data yet.' }) {
    if (!bars.length) return empty(container, emptyMessage);
    const values = bars.map((b) => b.value);
    const { y, ticks } = yScale(values, height, { includeZero: true, padRatio: 0.1, extra: band ? [band.max] : [] });
    const svg = frame(height, label);
    gridLines(svg, ticks, y, format);

    if (band) {
        svg.append(svgEl('rect', { class: 'band', x: PAD.left, width: W - PAD.left - PAD.right, y: y(band.max), height: Math.max(0, y(band.min) - y(band.max)) }));
        for (const edge of [band.min, band.max]) {
            svg.append(svgEl('line', { class: 'band-edge', x1: PAD.left, x2: W - PAD.right, y1: y(edge), y2: y(edge) }));
        }
    }

    const slot = (W - PAD.left - PAD.right) / bars.length;
    const barW = Math.max(4, slot * 0.6);
    bars.forEach((b, i) => {
        const x = PAD.left + i * slot + (slot - barW) / 2;
        const top = y(Math.max(0, b.value));
        svg.append(svgEl('rect', { class: b.value > 0 ? 'bar-rect' : 'bar-rect bar-rect--muted', x, y: top, width: barW, height: Math.max(b.value > 0 ? 1 : 0, y(0) - top), rx: 3 }));
        if (b.value > 0 && bars.length <= 14) {
            const t = svgEl('text', { class: 'value-label', x: x + barW / 2, y: top - 4, 'text-anchor': 'middle' });
            t.textContent = format(b.value);
            svg.append(t);
        }
        // Evenly spaced labels counted back from the newest bar (which always has one).
        if (bars.length <= 8 || (bars.length - 1 - i) % Math.ceil(bars.length / 6) === 0) {
            const t = svgEl('text', { x: x + barW / 2, y: height - 6, 'text-anchor': 'middle' });
            t.textContent = b.label;
            svg.append(t);
        }
    });

    container.replaceChildren(svg);
}
