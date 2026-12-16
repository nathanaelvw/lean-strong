/**
 * Lean & Strong — app entry: loads the reference data, applies theme and motion, registers
 * the service worker (offline use) and routes between pages (hash routes, no server).
 */
import { loadReference } from './data/ref.js';
import { data, load, requestPersistence } from './store.js';
import { initUi, toast } from './lib/ui.js';
import { h } from './lib/dom.js';
import { inProgress } from './domain/workout.js';

const routes = {
    today: () => import('./pages/today.js'),
    train: () => import('./pages/train.js'),
    progress: () => import('./pages/progress.js'),
    fuel: () => import('./pages/fuel.js'),
    me: () => import('./pages/me.js'),
    setup: () => import('./pages/setup.js'),
    workout: () => import('./pages/runner.js'),
    recovery: () => import('./pages/recovery.js'),
    summary: () => import('./pages/summary.js'),
};
const TABS = new Set(['today', 'train', 'progress', 'fuel', 'me']);

const main = document.getElementById('main');
const nav = document.getElementById('nav');
let cleanup = null;
let renderToken = 0;

export function applyPreferences() {
    const p = data().profile;
    document.documentElement.dataset.theme = p?.theme ?? 'system';
    document.documentElement.dataset.motion = p?.motion ?? 'full';
}

export function go(path) {
    if (location.hash === `#/${path}`) route();
    else location.hash = `#/${path}`;
}

async function route() {
    const token = ++renderToken;
    let [name, ...params] = location.hash.replace(/^#\/?/, '').split('/');
    if (!data().profile && name !== 'setup') name = 'setup';
    if (data().profile && (name === 'setup' || !routes[name])) name = 'today';

    const page = await routes[name]();
    if (token !== renderToken) return;
    if (typeof cleanup === 'function') cleanup();
    cleanup = null;
    document.querySelectorAll('dialog.sheet[open]').forEach((d) => d.id !== 'confirm-sheet' && d.close());

    const tab = TABS.has(name) ? name : null;
    document.body.dataset.page = name === 'workout' ? 'runner' : name;
    nav.hidden = !tab;
    main.className = name === 'workout' ? 'app app--bare runner' : tab ? 'app' : 'app app--bare';
    nav.querySelectorAll('a').forEach((a) => {
        if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
    });
    main.replaceChildren();
    try {
        cleanup = page.render(main, params) ?? null;
    } catch (error) {
        console.error(error);
        main.replaceChildren(h('div', { class: 'banner banner--bad mt-lg' }, h('span', { class: 'banner__body' }, `Something went wrong: ${error.message}`)));
    }
    if (!sameRouteScroll) window.scrollTo(0, 0);
    sameRouteScroll = false;
}

let sameRouteScroll = false;
/** Re-render the current page in place (after a data change), keeping the scroll position. */
export function refresh() {
    sameRouteScroll = true;
    route();
}

async function boot() {
    load();
    applyPreferences();
    try {
        await loadReference();
    } catch (error) {
        main.replaceChildren(h('div', { class: 'banner banner--bad mt-lg' }, h('span', { class: 'banner__body' }, `Could not start: ${error.message}`)));
        return;
    }
    initUi();
    window.addEventListener('hashchange', route);
    // An unfinished workout reopens where it was left.
    const running = inProgress();
    if (running && !location.hash) location.hash = `#/${running.items.length ? 'workout' : 'recovery'}/${running.id}`;
    route();
    requestPersistence();

    if ('serviceWorker' in navigator && location.protocol === 'https:') {
        const offerUpdate = (worker) => toast('A new version of the app is ready.', {
            timeout: 0,
            action: { label: 'Update', run: () => worker.postMessage('skip-waiting') },
        });
        let reloading = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (reloading || inProgress()) return; // never reload in the middle of a workout
            reloading = true;
            location.reload();
        });
        navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
            if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
            reg.addEventListener('updatefound', () => {
                const worker = reg.installing;
                worker?.addEventListener('statechange', () => {
                    if (worker.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(worker);
                });
            });
        }).catch(() => {});
    }
}

boot();
