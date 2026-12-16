/** Bottom sheet: log a walk (minutes and/or steps) for a day. */
import { field, h, icon, numberInput, readNumber, seg, sheet } from '../ui.js';
import { logWalk } from '../domain/body.js';
import { addDays, today } from '../lib/time.js';
import { toast } from '../lib/ui.js';

export function walkSheet(onSaved, date = today()) {
    const minutes = numberInput('minutes', null, { step: 1, min: 0, max: 600, unit: 'min', placeholder: '30' });
    const steps = numberInput('steps', null, { step: 100, min: 0, max: 100000, placeholder: 'Optional' });
    const day = seg('walk-day', [[today(), 'Today'], [addDays(today(), -1), 'Yesterday']], date, 'Day');
    const quick = h('div', { class: 'row row--wrap' }, ...[10, 20, 30, 45].map((m) => h('button', {
        type: 'button', class: 'chip chip--btn', onClick: () => { minutes.input.value = String(m); },
    }, `${m} min`)));
    const s = sheet('Log a walk',
        h('form', { class: 'stack', novalidate: true, onSubmit: (e) => {
            e.preventDefault();
            const m = readNumber(minutes.input) ?? 0;
            const st = readNumber(steps);
            if (m <= 0 && !st) {
                toast('Enter minutes or steps.', { type: 'warn' });
                return;
            }
            logWalk(day.querySelector('input:checked').value, m, st);
            s.close();
            toast(m > 0 ? `${m} min walk logged.` : `${st} steps logged.`);
            onSaved?.();
        } },
        day,
        field('Brisk walking minutes', minutes),
        quick,
        field('Steps (from the Health app)', steps, 'Today’s total so far from the Health app (Steps). Enter it again later to update it — the highest number of the day counts.'),
        h('button', { type: 'submit', class: 'btn btn--primary btn--block' }, icon('check'), 'Save')),
    );
}
