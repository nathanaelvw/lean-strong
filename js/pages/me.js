/** Me: profile & goal, appearance, backup / restore, install help, about the program. */
import { fill } from '../lib/dom.js';
import { card, h, icon, seg } from '../ui.js';
import { data, exportJson, importJson, mutate, resetAll } from '../store.js';
import { confirmAction, toast } from '../lib/ui.js';
import { today } from '../lib/time.js';
import { saveBody } from '../domain/body.js';
import { applyPreferences, go, refresh } from '../app.js';
import { profileFields } from './profile-form.js';

export function render(main) {
    const p = data().profile;
    const form = profileFields(p);
    const error = h('p', { class: 'banner banner--bad small', hidden: true, role: 'alert' });

    const theme = seg('theme', [['system', 'Match iPhone'], ['dark', 'Dark'], ['light', 'Light']], p.theme ?? 'system', 'Theme');
    const motion = seg('motion', [['full', 'Animate'], ['system', 'Match iPhone'], ['reduced', 'Reduce']], p.motion ?? 'full', 'Motion');
    for (const [name, node] of [['theme', theme], ['motion', motion]]) {
        node.addEventListener('change', () => {
            const value = node.querySelector('input:checked').value;
            mutate((d) => { d.profile[name] = value; });
            applyPreferences();
        });
    }

    const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
    file.addEventListener('change', async () => {
        const f = file.files?.[0];
        if (!f) return;
        try {
            const c = importJson(await f.text());
            toast(`Added ${c.sessions} sessions, ${c.sets} sets, ${c.body} body entries, ${c.walks} walks and ${c.food} food entries.`, { timeout: 6000 });
            refresh();
        } catch (e) {
            toast(e.message, { type: 'bad', timeout: 6000 });
        }
        file.value = '';
    });

    const d = data();
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

    fill(main,
        h('header', { class: 'page-head' }, h('div', {}, h('span', { class: 'eyebrow' }, 'Profile · settings · backup'), h('h1', {}, p.name || 'Me'))),
        h('div', { class: 'stack' },
            h('form', { class: 'card stack', novalidate: true, onSubmit: (e) => {
                e.preventDefault();
                try {
                    const values = form.read();
                    const weightChanged = values.weight_kg !== p.weight_kg;
                    mutate((db) => { db.profile = { ...db.profile, ...values }; });
                    if (weightChanged) saveBody(today(), { weight_kg: values.weight_kg });
                    toast('Profile saved. Your targets are updated.');
                    refresh();
                } catch (err) {
                    error.textContent = err.message;
                    error.hidden = false;
                }
            } },
                h('h2', { class: 'card__title' }, 'Profile & goal'),
                form.node, error,
                h('button', { type: 'submit', class: 'btn btn--primary btn--block' }, icon('check'), 'Save')),

            card({ title: 'Appearance' },
                h('div', { class: 'field mt' }, h('span', { class: 'label' }, 'Theme'), theme),
                h('div', { class: 'field mt' }, h('span', { class: 'label' }, 'Motion'), motion,
                    h('span', { class: 'hint' }, 'Animate shows the exercise demos moving. Reduce shows still start/end pictures.'))),

            card({ title: 'Backup' },
                h('p', { class: 'small muted mt' }, `On this phone: ${d.sessions.length} sessions, ${d.sets.length} sets, ${d.body.length} body entries, ${d.food.length} food entries.`),
                h('p', { class: 'small mt' }, 'Your data lives only on this iPhone. Save a backup now and then (to Files / iCloud Drive) — it is the only way to bring your data to a new phone, or back after deleting the app.'),
                h('div', { class: 'stack-sm mt' },
                    h('button', { type: 'button', class: 'btn btn--primary btn--block', onClick: backup }, icon('download'), 'Save a backup'),
                    h('button', { type: 'button', class: 'btn btn--ghost btn--block', onClick: () => file.click() }, icon('upload'), 'Restore from a backup'),
                    file),
                h('p', { class: 'tiny faint mt' }, 'Restoring only adds what is missing — it never deletes or overwrites, so restoring the same file twice is safe.')),

            standalone ? null : card({ title: 'Install on the Home Screen' },
                h('ol', { class: 'stack-sm mt small' },
                    h('li', {}, '1. Open this page in Safari.'),
                    h('li', {}, '2. Tap the Share button (square with an arrow).'),
                    h('li', {}, '3. Choose “Add to Home Screen”, then Add.')),
                h('p', { class: 'tiny faint mt' }, 'It then opens full-screen like an app, works offline, and iOS keeps its data safe. Use the Home Screen icon from then on: Safari and the Home Screen app keep separate data.')),

            card({ title: 'About your program' },
                h('ul', { class: 'stack-sm mt small' },
                    h('li', {}, h('b', {}, 'Strength keeps the muscle. '), 'In a calorie deficit your body only holds on to muscle it is asked to use — so every session pushes 1–3 reps short of failure, and the coach asks for one more rep or a heavier dumbbell when you’re ready.'),
                    h('li', {}, h('b', {}, 'Supersets and finishers burn more. '), 'Pairing exercises and short rests keeps your heart rate up, so sessions are short but calorie-dense.'),
                    h('li', {}, h('b', {}, 'Walking is the secret weapon. '), 'Session 3 is a brisk walk plus mobility, and 150+ walking minutes and your daily steps do as much for fat loss as the lifting — with almost no fatigue.'),
                    h('li', {}, h('b', {}, 'Food does the fat loss. '), 'A moderate deficit with high protein loses fat steadily (0.5–1 % of body weight a week) without crushing energy.'),
                    h('li', {}, h('b', {}, 'Judge by trends. '), 'Weight swings with water, salt and your cycle. The 7-day average, your waist and your strength tell the real story.'))),

            card({ title: 'Start over' },
                h('p', { class: 'small muted mt' }, 'Deletes everything on this phone: profile, workouts, weigh-ins and food log. Save a backup first if you might want it back.'),
                h('button', { type: 'button', class: 'btn btn--danger btn--block mt', onClick: async () => {
                    if (!(await confirmAction('Delete ALL data on this phone? This cannot be undone.', { confirmLabel: 'Delete everything' }))) return;
                    resetAll();
                    applyPreferences();
                    go('setup');
                } }, icon('trash'), 'Delete all data')),
            h('p', { class: 'tiny faint center' }, 'Lean & Strong · made with love by your twin'),
        ),
    );
}

async function backup() {
    const json = exportJson();
    const name = `lean-strong-backup-${today()}.json`;
    const blob = new Blob([json], { type: 'application/json' });
    try {
        const f = new File([blob], name, { type: 'application/json' });
        if (navigator.canShare?.({ files: [f] })) {
            await navigator.share({ files: [f], title: 'Lean & Strong backup' });
            toast('Backup ready — choose “Save to Files”.');
            return;
        }
    } catch (e) {
        if (e?.name === 'AbortError') return;
    }
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast('Backup saved to Downloads.');
}
