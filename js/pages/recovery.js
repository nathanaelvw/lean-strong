/** Walk & Mobility day: an easy checklist. Finishing logs the walk toward the weekly minutes. */
import { fill } from '../lib/dom.js';
import { h, icon } from '../ui.js';
import { template } from '../data/ref.js';
import * as W from '../domain/workout.js';
import { logWalk } from '../domain/body.js';
import { storage } from '../lib/storage.js';
import { clock } from '../lib/format.js';
import { confirmAction, toast } from '../lib/ui.js';
import { illustrate } from '../illustrations/render.js';
import { today } from '../lib/time.js';
import { go } from '../app.js';

export function render(main, [idParam]) {
    const sid = Number(idParam);
    const s = W.session(sid);
    if (!s) return go('today');
    if (s.status !== 'in_progress') return go(`summary/${sid}`);
    const t = template(s.code);
    const key = `ls.recovery.${sid}`;
    const ticked = new Set(storage.get(key, []));
    const minutes = Math.round(t.activities.reduce((sum, a) => sum + a.seconds + (a.rest_sec || 0), 0) / 60);

    const count = h('span', { class: 'tiny muted' });
    const updateCount = () => { count.textContent = `${ticked.size} of ${t.activities.length} done`; };
    const items = t.activities.map((a, i) => {
        const thumb = h('span', { class: 'recovery-item__illo illo-thumb', 'aria-hidden': 'true' });
        illustrate(thumb, a.illustration, { muscle: 'abs', offset: i * 500 });
        const input = h('input', { type: 'checkbox', id: `act-${i}`, checked: ticked.has(i) });
        const li = h('li', { class: `recovery-item${ticked.has(i) ? ' is-done' : ''}` },
            thumb,
            h('div', { class: 'recovery-item__body' }, h('strong', {}, a.name), h('span', { class: 'small muted num' }, `${a.dose}${a.rest_sec ? ` · rest ${a.rest_sec} s between sets` : ''}`)),
            h('label', { class: 'recovery-item__tick' }, input, h('span', { class: 'sr-only' }, `${a.name} done`), icon('check')));
        input.addEventListener('change', () => {
            if (input.checked) ticked.add(i);
            else ticked.delete(i);
            li.classList.toggle('is-done', input.checked);
            storage.set(key, [...ticked]);
            updateCount();
        });
        return li;
    });
    updateCount();

    const elapsed = h('div', { class: 'runner-clock__time num' }, '0:00');
    const tickClock = () => { elapsed.textContent = clock((Date.now() - Date.parse(s.started_at)) / 1000); };
    tickClock();
    const interval = setInterval(tickClock, 1000);

    async function finish() {
        if (!ticked.size) {
            toast('Tick at least one activity first.', { type: 'warn' });
            return;
        }
        W.finish(sid, ticked.size);
        const walk = t.activities.findIndex((a) => a.walk_minutes);
        if (walk !== -1 && ticked.has(walk)) logWalk(today(), t.activities[walk].walk_minutes, null, 'session');
        storage.remove(key);
        go(`summary/${sid}`);
    }

    async function abandon() {
        if (!(await confirmAction('Abandon this session? It will not count for the cycle.', { confirmLabel: 'Abandon' }))) return;
        W.abandon(sid);
        storage.remove(key);
        go(`summary/${sid}`);
    }

    fill(main,
        h('header', { class: 'page-head' },
            h('div', {}, h('span', { class: 'eyebrow' }, `${s.program === 'full' ? 'Program A' : 'Program B'} · easy effort`), h('h1', {}, W.sessionTitle(t))),
            h('div', { class: 'runner-clock', 'aria-live': 'off' }, elapsed, h('div', { class: 'runner-clock__left' }, `≈${minutes} min`))),
        h('div', { class: 'stack' },
            h('p', { class: 'banner banner--info small', role: 'note' }, icon('info'), h('span', {}, t.setup)),
            h('section', { class: 'card card--flush', 'aria-labelledby': 'activities-title' },
                h('h2', { id: 'activities-title', class: 'card__title list-row' }, 'Activities ', count),
                h('ol', { class: 'recovery-list' }, ...items)),
            h('div', { class: 'stack-sm' },
                h('button', { type: 'button', class: 'btn btn--primary btn--xl btn--block', onClick: finish }, icon('flag'), 'Finish session'),
                h('p', { class: 'tiny faint' }, 'Finishing counts the session for the cycle and adds the walk to your weekly minutes. Walked outside with your phone? The steps are in the Health app — log them on Today.'),
                h('a', { class: 'btn btn--ghost btn--block', href: '#/today' }, 'Leave and resume later'),
                h('button', { type: 'button', class: 'btn btn--ghost btn--block', onClick: abandon }, icon('x'), 'Abandon session')),
        ),
    );
    return () => clearInterval(interval);
}
