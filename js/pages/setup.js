/** First run: welcome, profile, or restore a backup. */
import { fill } from '../lib/dom.js';
import { h, icon } from '../ui.js';
import { importJson, mutate } from '../store.js';
import { saveBody } from '../domain/body.js';
import { today } from '../lib/time.js';
import { toast } from '../lib/ui.js';
import { applyPreferences, go } from '../app.js';
import { DEFAULT_PROFILE, profileFields } from './profile-form.js';

export function render(main) {
    const form = profileFields(DEFAULT_PROFILE, { withProgram: true });
    const error = h('p', { class: 'banner banner--bad small', hidden: true, role: 'alert' });
    const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });

    const submit = (event) => {
        event.preventDefault();
        try {
            const values = form.read();
            mutate((d) => {
                d.profile = { ...DEFAULT_PROFILE, ...values, created_at: new Date().toISOString() };
            });
            saveBody(today(), { weight_kg: values.weight_kg });
            applyPreferences();
            go('today');
            toast(`Welcome${values.name ? `, ${values.name}` : ''}! Your first session is ready.`);
        } catch (e) {
            error.textContent = e.message;
            error.hidden = false;
            error.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
    };

    file.addEventListener('change', async () => {
        const f = file.files?.[0];
        if (!f) return;
        try {
            const counts = importJson(await f.text());
            applyPreferences();
            toast(`Restored ${counts.sessions} sessions, ${counts.body} weigh-ins and ${counts.food} food entries.`);
            go('today');
        } catch (e) {
            toast(e.message, { type: 'bad', timeout: 6000 });
        }
        file.value = '';
    });

    fill(main,
        h('header', { class: 'page-head' }, h('div', {}, h('span', { class: 'eyebrow' }, 'Welcome'), h('h1', {}, 'Lean ', h('span', { class: 'gradient-text' }, '&'), ' Strong'))),
        h('div', { class: 'stack' },
            h('section', { class: 'card card--hero' },
                h('div', { class: 'kicker' }, 'Lose fat · get stronger · tone up'),
                h('p', { class: 'mt' }, 'A home dumbbell coach: short strength sessions with supersets and finishers, an easy walking day in every cycle, and food targets for steady fat loss — all on your phone, no account, works offline.'),
                h('ul', { class: 'stack-sm mt small' },
                    h('li', { class: 'row' }, icon('dumbbell', 'i', 'inline-icon'), 'Five-session rolling cycle: lower · upper · walk · lower · full body'),
                    h('li', { class: 'row' }, icon('target', 'i', 'inline-icon'), 'The coach tells you what to beat every set'),
                    h('li', { class: 'row' }, icon('bowl', 'i', 'inline-icon'), 'Calorie & protein targets, food log, Indonesian sample days'),
                    h('li', { class: 'row' }, icon('chart', 'i', 'inline-icon'), 'Weight trend, waist and strength progress'),
                ),
            ),
            h('form', { class: 'card stack', novalidate: true, onSubmit: submit },
                h('h2', { class: 'card__title' }, 'About you'),
                h('p', { class: 'small muted' }, 'Used for your calorie and protein targets and your starting weights. Everything stays on this phone.'),
                form.node,
                error,
                h('button', { type: 'submit', class: 'btn btn--primary btn--xl btn--block' }, icon('check'), 'Start'),
            ),
            h('section', { class: 'card' },
                h('h2', { class: 'card__title' }, 'Moving phones?'),
                h('p', { class: 'small muted mt' }, 'Restore a backup file you saved from Me → Backup.'),
                h('button', { type: 'button', class: 'btn btn--ghost btn--block mt', onClick: () => file.click() }, icon('upload'), 'Restore a backup'),
                file,
            ),
        ),
    );
}
