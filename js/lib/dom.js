/** Tiny DOM helpers. Text is always set via textContent (no innerHTML with data). */

export const qs = (sel, root = document) => root.querySelector(sel);
export const qsa = (sel, root = document) => [...root.querySelectorAll(sel)];

/**
 * h('button', { class: 'btn', type: 'button', onClick: fn, dataset: { x: 1 }, 'aria-label': 'Close' }, 'Text', childNode)
 */
export function h(tag, attrs = {}, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
        if (value === null || value === undefined || value === false) continue;
        if (key === 'class') el.className = value;
        else if (key === 'text') el.textContent = value;
        else if (key === 'dataset') Object.assign(el.dataset, value);
        else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value);
        else if (value === true) el.setAttribute(key, '');
        else el.setAttribute(key, String(value));
    }
    append(el, children);
    return el;
}

function append(el, children) {
    for (const child of children.flat()) {
        if (child === null || child === undefined || child === false) continue;
        el.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
}

/**
 * Replace el's children, skipping null/undefined/false like h() does.
 * (Element.replaceChildren(null) would insert the text "null".)
 */
export function fill(el, ...children) {
    el.replaceChildren();
    append(el, children);
    return el;
}

const SVG = 'http://www.w3.org/2000/svg';

/** Icon from the inline sprite (#i-name or #m-name). */
export function icon(name, prefix = 'i', cls = '') {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    if (cls) svg.setAttribute('class', cls);
    const use = document.createElementNS(SVG, 'use');
    use.setAttribute('href', `#${prefix}-${name}`);
    svg.append(use);
    return svg;
}

export function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) el.setAttribute(k, String(v));
    return el;
}

/** Initial state rendered by the server into <script type="application/json" id="app-state">. */
export function readState() {
    const node = document.getElementById('app-state');
    if (!node) return null;
    try {
        return JSON.parse(node.textContent);
    } catch {
        return null;
    }
}
