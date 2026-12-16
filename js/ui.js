/** Small view helpers shared by the pages (markup mirrors the Home Workout web app's CSS). */
import { h, icon, svgEl } from './lib/dom.js';
import { closeSheet } from './lib/ui.js';

export { h, icon };

export const kg = (v) => Number(v ?? 0).toFixed(1);
export const int = (v) => new Intl.NumberFormat('en-US').format(Math.round(v ?? 0));
export const trimNum = (v, digits = 1) => String(Math.round((v ?? 0) * 10 ** digits) / 10 ** digits);

export function pageHead(eyebrow, title, ...extra) {
    return h('header', { class: 'page-head' }, h('div', {}, h('span', { class: 'eyebrow' }, eyebrow), h('h1', {}, title)), ...extra);
}

export function card({ title = null, cls = '', id = null, head = null } = {}, ...children) {
    const titleId = id ?? (title ? `c-${Math.random().toString(36).slice(2, 8)}` : null);
    return h('section', { class: `card ${cls}`.trim(), 'aria-labelledby': title ? titleId : null },
        title || head ? h('div', { class: 'card__head' }, title ? h('h2', { id: titleId, class: 'card__title' }, title) : null, head) : null,
        ...children);
}

export const chip = (iconName, ...text) => h('span', { class: 'chip' }, iconName ? icon(iconName) : null, ...text);
export const badge = (tone, ...text) => h('span', { class: `badge badge--${tone}` }, ...text);
export const stat = (value, label, unit = null) => h('div', { class: 'stat' }, h('div', { class: 'stat__value num' }, value, unit ? h('small', {}, unit) : null), h('div', { class: 'stat__label' }, label));

export function banner(tone, iconName, title, ...body) {
    return h('div', { class: `banner banner--${tone}`, role: 'note' }, icon(iconName),
        h('div', { class: 'banner__body' }, title ? h('span', { class: 'banner__title' }, title) : null, ...body));
}

export function empty(iconName, title, text) {
    return h('div', { class: 'empty' }, icon(iconName), h('strong', {}, title), text ? h('span', { class: 'small' }, text) : null);
}

/** Hard sets per primary muscle with the target band. */
export function muscleBars(rows, min, max) {
    const scale = Math.max(max * 1.5, ...rows.map((r) => r.sets));
    const pct = (v) => ((v / scale) * 100).toFixed(2);
    return h('ul', { class: 'muscles' }, ...rows.map((row) => {
        const status = row.sets < min ? 'Below' : row.sets > max ? 'Above' : 'In range';
        const track = svgEl('svg', { class: 'muscle__track', viewBox: '0 0 100 10', preserveAspectRatio: 'none', role: 'img', 'aria-label': `${row.label}: ${row.sets} hard sets, target ${min} to ${max}, ${status.toLowerCase()}` });
        track.append(
            svgEl('rect', { class: 'mt-track', x: 0, y: 0, width: 100, height: 10 }),
            svgEl('rect', { class: 'mt-band', x: pct(min), y: 0, width: pct(max - min), height: 10 }),
            svgEl('rect', { class: 'mt-fill', x: 0, y: 2, width: Math.min(100, (row.sets / scale) * 100).toFixed(2), height: 6, rx: 3 }),
            svgEl('line', { class: 'mt-edge', x1: pct(min), x2: pct(min), y1: 0, y2: 10 }),
            svgEl('line', { class: 'mt-edge', x1: pct(max), x2: pct(max), y1: 0, y2: 10 }),
        );
        return h('li', { class: 'muscle' },
            icon(row.muscle, 'm', 'muscle__icon'),
            h('div', {}, h('div', { class: 'row row--between' }, h('span', { class: 'muscle__name' }, row.label)), track),
            h('span', { class: 'muscle__count num' }, h('b', {}, String(row.sets)), badge(status === 'In range' ? 'ok' : status === 'Above' ? 'warn' : 'neutral', status)));
    }));
}

/** A thin progress meter (0–100). */
export function meter(pct, cls) {
    const svg = svgEl('svg', { viewBox: '0 0 100 6', preserveAspectRatio: 'none', class: 'fuel-meter', 'aria-hidden': 'true' });
    svg.append(svgEl('rect', { width: 100, height: 6, rx: 3, class: 'fuel-meter__track' }), svgEl('rect', { width: Math.max(0, Math.min(100, pct)).toFixed(1), height: 6, rx: 3, class: cls }));
    return svg;
}

export function progressBar(value, max, label) {
    const svg = svgEl('svg', { class: 'bar-svg', viewBox: '0 0 100 8', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    svg.append(svgEl('rect', { class: 'mt-fill', x: 0, y: 0, height: 8, width: Math.min(100, max > 0 ? (value / max) * 100 : 0).toFixed(2) }));
    return h('div', { class: 'bar', role: 'progressbar', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': max, 'aria-valuenow': Math.min(value, max) }, svg);
}

/** Labelled form field. */
export function field(label, input, hint = null) {
    const id = input.id || `f-${Math.random().toString(36).slice(2, 8)}`;
    input.id = id;
    return h('div', { class: 'field' }, h('label', { for: id }, label), input, hint ? h('span', { class: 'hint' }, hint) : null);
}

export function numberInput(name, value, { step = 'any', min = null, max = null, placeholder = null, unit = null, required = false } = {}) {
    const input = h('input', { class: 'input num', type: 'number', inputmode: 'decimal', name, step, min, max, placeholder, required });
    if (value !== null && value !== undefined && value !== '') input.value = String(value);
    return unit ? Object.assign(h('div', { class: 'input-unit' }, input, h('span', {}, unit)), { input }) : input;
}

/** A segmented control of radio inputs. */
export function seg(name, options, checked, label) {
    return h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label },
        ...options.flatMap(([value, text]) => {
            const id = `${name}-${value}`.replace(/[^a-z0-9-]/gi, '_');
            return [h('input', { type: 'radio', name, id, value, checked: String(value) === String(checked) }), h('label', { for: id }, text)];
        }));
}

export function toggle(name, checked, ...label) {
    return h('label', { class: 'toggle' }, h('input', { type: 'checkbox', name, value: '1', checked }), h('span', { class: 'toggle__track', 'aria-hidden': 'true' }), h('span', {}, ...label));
}

/**
 * A bottom sheet built on <dialog>, created on demand and removed when closed.
 * Returns { dialog, body, close }.
 */
export function sheet(title, ...children) {
    const titleId = `s-${Math.random().toString(36).slice(2, 8)}`;
    const body = h('div', { class: 'sheet__body' }, ...children);
    const dialog = h('dialog', { class: 'sheet', 'aria-labelledby': titleId },
        h('div', { class: 'sheet__grab', 'aria-hidden': 'true' }),
        h('div', { class: 'sheet__head' }, h('h2', { id: titleId }, title),
            h('button', { type: 'button', class: 'icon-btn icon-btn--quiet', 'data-close-sheet': true, 'aria-label': 'Close' }, icon('x'))),
        body);
    dialog.addEventListener('close', () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
    return { dialog, body, close: () => closeSheet(dialog) };
}

/** Read a number from an input ('' → null). */
export function readNumber(input) {
    const v = String(input?.value ?? '').replace(',', '.').trim();
    if (v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
}

export const confetti = () => h('div', { class: 'confetti', 'aria-hidden': 'true' }, ...Array.from({ length: 18 }, () => h('i')));
