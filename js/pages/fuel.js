/** Fuel: food log for a day, calorie & macro targets, fat-loss habits, Indonesian sample days. */
import { fill } from '../lib/dom.js';
import { banner, card, field, h, icon, int, numberInput, readNumber, seg, sheet, stat, trimNum } from '../ui.js';
import { foods, MEAL_SLOTS, food as foodBySlug, nutrientsFor } from '../data/ref.js';
import * as F from '../domain/nutrition.js';
import { data } from '../store.js';
import { addDays, longDayLabel, relativeDay, today } from '../lib/time.js';
import { confirmAction, initCountUp, toast } from '../lib/ui.js';
import { artKey, foodArt } from '../food/art.js';
import { refresh } from '../app.js';

let viewDate = null;
let sampleDay = 1;

const thumb = (key, size = '') => h('span', { class: `food-thumb${size ? ` food-thumb--${size}` : ''}`, 'aria-hidden': 'true' }, foodArt(key));
const entryArt = (e) => artKey({ slug: e.food_slug, category: e.category, kind: e.kind });

export function render(main) {
    if (!viewDate || viewDate > today()) viewDate = today();
    const p = data().profile;
    const t = F.targets(p);

    fill(main,
        h('header', { class: 'page-head' }, h('div', {}, h('span', { class: 'eyebrow' }, `${F.GOALS[p.goal]?.short ?? 'Fat loss'} · high protein`), h('h1', {}, 'Fuel'))),
        h('div', { class: 'stack' },
            logCard(t),
            targetsCard(p, t),
            habitsCard(t),
            h('h2', { class: 'section-title' }, 'Sample days'),
            sampleDays(t),
        ),
    );
    initCountUp(main);
}

// ------------------------------------------------------------------ food log

function logCard(t) {
    const entries = F.entriesOn(viewDate);
    const tot = F.totals(entries);
    const left = t.kcal - tot.kcal;
    const bar = (ratio, cls) => {
        const fill = h('span', { class: 'log-bar__fill' });
        fill.style.transform = `scaleX(${Math.max(0, Math.min(1, ratio))})`;
        return h('span', { class: `log-bar ${cls}`, 'aria-hidden': 'true' }, fill);
    };
    const macro = (label, value, target, cls) => h('div', { class: 'log-macro' },
        h('span', { class: 'small log-macro__label' }, label),
        bar(target ? value / target : 0, `${cls}${value > target * 1.1 && label !== 'Protein' ? ' is-over' : ''}`),
        h('span', { class: 'tiny muted num' }, `${trimNum(value, 0)} / ${target} g`));

    const shift = (days) => { viewDate = addDays(viewDate, days); refresh(); };
    const slots = MEAL_SLOTS.map((slot) => {
        const list = entries.filter((e) => e.slot === slot.value);
        const st = F.totals(list);
        return h('section', { class: 'log-slot', 'aria-label': slot.label },
            h('div', { class: 'log-slot__head' }, h('h3', {}, slot.label), list.length ? h('span', { class: 'tiny muted num' }, `${int(st.kcal)} kcal · ${trimNum(st.protein)} g protein`) : null),
            list.length ? h('div', { class: 'log-entries' }, ...list.map((e) => h('button', { type: 'button', class: 'log-entry', onClick: () => entrySheet(e) },
                thumb(entryArt(e), 'sm'),
                h('span', { class: 'log-entry__text' }, h('span', { class: 'log-entry__name', text: e.name }), h('span', { class: 'tiny muted', text: amountOf(e) })),
                h('span', { class: 'log-entry__nums num' }, h('span', { class: 'log-entry__kcal' }, h('b', {}, String(e.kcal)), h('span', { class: 'tiny muted' }, ' kcal')), h('span', { class: 'tiny faint' }, `${trimNum(e.protein)} g protein`))))) : null,
            h('div', { class: 'log-slot__actions' },
                h('button', { type: 'button', class: 'btn btn--sm btn--ghost', onClick: () => addSheet(slot.value) }, icon('plus'), 'Add')));
    });
    const yesterday = F.entriesOn(addDays(viewDate, -1)).length;

    return h('section', { class: 'card food-log', 'aria-labelledby': 'log-title' },
        h('div', { class: 'log-head' },
            h('button', { type: 'button', class: 'icon-btn icon-btn--quiet', 'aria-label': 'Previous day', onClick: () => shift(-1) }, icon('chevron-left')),
            h('div', { class: 'log-head__title' }, h('span', { class: 'kicker' }, 'Food log'), h('h2', { id: 'log-title', class: 'card__title' }, viewDate === today() ? `Today · ${longDayLabel(viewDate)}` : `${relativeDay(viewDate)}`)),
            h('button', { type: 'button', class: 'icon-btn icon-btn--quiet', 'aria-label': 'Next day', disabled: viewDate >= today(), onClick: () => shift(1) }, icon('chevron-right'))),
        h('div', { class: 'log-sum', role: 'group', 'aria-label': 'Totals for the day' },
            h('div', { class: 'log-sum__kcal' }, h('span', { class: 'display num' }, int(tot.kcal)), h('span', { class: 'muted num' }, `/ ${int(t.kcal)} kcal`),
                h('span', { class: `log-sum__left small num ${left < 0 ? 'is-over' : ''}` }, left >= 0 ? `${int(left)} left` : `${int(-left)} over`)),
            bar(tot.kcal / t.kcal, `log-bar--kcal${left < 0 ? ' is-over' : ''}`),
            h('div', { class: 'log-macros' }, macro('Protein', tot.protein, t.protein, 'log-bar--protein'), macro('Carbs', tot.carbs, t.carbs, 'log-bar--carbs'), macro('Fat', tot.fat, t.fat, 'log-bar--fat'))),
        h('div', { class: 'log-whey' },
            thumb('whey', 'sm'),
            h('span', { class: 'log-whey__text' }, h('strong', { class: 'small' }, 'Whey protein'), h('span', { class: 'tiny muted' }, `${F.N.whey.protein} g protein · ${F.N.whey.kcal} kcal per serve`)),
            h('span', { class: 'log-whey__actions' }, h('button', { type: 'button', class: 'btn btn--sm btn--ghost', onClick: () => { F.logWhey(F.slotForNow(), viewDate); toast('1 serve of whey logged.'); refresh(); } }, icon('plus'), '1 serve'))),
        ...slots,
        !entries.length && yesterday ? h('button', { type: 'button', class: 'btn btn--ghost btn--block', onClick: () => { const n = F.copyMeal(addDays(viewDate, -1), viewDate); toast(`Copied ${n} items from the day before.`); refresh(); } }, icon('copy'), 'Copy the day before') : null,
    );
}

function amountOf(e) {
    if (e.kind === 'food') {
        const f = foodBySlug(e.food_slug);
        return F.amountLabel(e.quantity, f?.household_measure, f?.serving_g);
    }
    return e.kind === 'whey' ? '1 serve' : 'Quick entry';
}

function entrySheet(e) {
    const s = sheet(e.name,
        h('div', { class: 'row log-pick__hero' }, thumb(entryArt(e), 'lg'), h('div', {}, h('strong', {}, e.name), h('div', { class: 'tiny muted' }, `${amountOf(e)} · ${F.slotLabel(e.slot)}`))),
        h('div', { class: 'stats' }, stat(String(e.kcal), 'kcal'), stat(trimNum(e.protein), 'Protein', 'g'), stat(trimNum(e.carbs), 'Carbs', 'g'), stat(trimNum(e.fat), 'Fat', 'g')),
        e.kind === 'food' ? h('button', { type: 'button', class: 'btn btn--ghost btn--block', onClick: () => { s.close(); amountSheet(foodBySlug(e.food_slug), e.slot, e.quantity, e); } }, icon('pencil'), 'Change amount') : null,
        h('button', { type: 'button', class: 'btn btn--danger btn--block', onClick: () => { F.deleteFood(e.uuid); s.close(); toast('Removed.'); refresh(); } }, icon('trash'), 'Remove'),
    );
}

function addSheet(slot) {
    const search = h('input', { class: 'input', type: 'search', placeholder: 'Search 80 foods — nasi, ayam, tempe…', autocomplete: 'off', enterkeyhint: 'search' });
    const list = h('div', { class: 'log-pick', role: 'list' });
    const tabs = seg(`addtab-${Math.random().toString(36).slice(2, 6)}`, [['food', 'Foods'], ['quick', 'Quick entry']], 'food', 'Add from');
    const quickForm = quickEntryForm(slot, () => s.close());
    quickForm.hidden = true;
    tabs.addEventListener('change', () => {
        const quick = tabs.querySelector('input:checked').value === 'quick';
        quickForm.hidden = !quick;
        search.hidden = quick;
        list.hidden = quick;
    });
    const row = (f, grams = null) => h('div', { class: 'log-pick__row', role: 'listitem' },
        h('button', { type: 'button', class: 'log-pick__main', onClick: () => { s.close(); amountSheet(f, slot, grams ?? f.serving_g); } },
            thumb(artKey({ slug: f.slug, category: f.category })),
            h('span', { class: 'log-entry__text' }, h('span', { class: 'log-entry__name', text: f.name }),
                h('span', { class: 'tiny muted', text: `${f.household_measure ? `${f.household_measure} · ` : ''}${Math.round((f.kcal_100g * f.serving_g) / 100)} kcal · ${trimNum((f.protein_100g * f.serving_g) / 100)} g protein` }))));
    const fill = () => {
        const q = F.searchKey(search.value);
        let items;
        if (!q) {
            const recent = F.recentFoods(8).map((r) => ({ f: foodBySlug(r.slug), grams: r.grams })).filter((r) => r.f);
            items = [
                recent.length ? h('p', { class: 'tiny faint' }, 'Recent') : null,
                ...recent.map((r) => row(r.f, r.grams)),
                h('p', { class: 'tiny faint' }, 'All foods'),
                ...foods().map((f) => row(f)),
            ];
        } else {
            const matches = foods().filter((f) => F.searchKey(`${f.name} ${f.slug.replaceAll('-', ' ')} ${f.notes ?? ''}`).includes(q));
            items = matches.length ? matches.map((f) => row(f)) : [h('p', { class: 'small muted' }, 'No match. Try another spelling, or use Quick entry.')];
        }
        list.replaceChildren(...items.filter(Boolean));
    };
    search.addEventListener('input', fill);
    fill();
    const s = sheet(`Add to ${F.slotLabel(slot)}`, tabs, search, list, quickForm);
}

function quickEntryForm(slot, done) {
    const name = h('input', { class: 'input', type: 'text', placeholder: 'e.g. Bakso, restaurant meal', maxlength: 60 });
    const kcal = numberInput('kcal', null, { step: 1, min: 0, max: 5000, unit: 'kcal' });
    const protein = numberInput('protein', null, { step: 0.5, min: 0, max: 300, unit: 'g' });
    return h('form', { class: 'stack', novalidate: true, onSubmit: (e) => {
        e.preventDefault();
        const k = readNumber(kcal.input);
        if (!k || k <= 0) {
            toast('Enter the calories.', { type: 'warn' });
            return;
        }
        F.logQuick({ name: name.value.trim(), kcal: k, protein: readNumber(protein.input) ?? 0 }, slot, viewDate);
        done();
        toast('Logged.');
        refresh();
    } },
        field('What', name), h('div', { class: 'field-row' }, field('Calories', kcal), field('Protein', protein)),
        h('p', { class: 'tiny faint' }, 'For meals out or packaged food: copy the numbers from the label, or estimate.'),
        h('button', { type: 'submit', class: 'btn btn--primary btn--block' }, icon('check'), 'Log'));
}

function amountSheet(f, slot, grams, existing = null) {
    let q = Math.round(grams);
    const input = h('input', { class: 'input num', type: 'number', inputmode: 'decimal', min: 1, max: 3000, step: 1, 'aria-label': 'Grams' });
    input.value = String(q);
    const label = h('p', { class: 'tiny muted center' });
    const preview = h('div', { class: 'stats log-nutrients' });
    const slotSeg = seg(`slot-${Math.random().toString(36).slice(2, 6)}`, MEAL_SLOTS.map((m) => [m.value, m.label]), slot, 'Meal');
    slotSeg.classList.add('seg--wrap');
    const update = () => {
        q = Math.max(1, Math.min(3000, readNumber(input) ?? q));
        const n = nutrientsFor(f, q);
        label.textContent = F.amountLabel(q, f.household_measure, f.serving_g);
        preview.replaceChildren(stat(String(Math.round(n.kcal)), 'kcal'), stat(trimNum(n.protein), 'Protein', 'g'), stat(trimNum(n.carbs), 'Carbs', 'g'), stat(trimNum(n.fat), 'Fat', 'g'));
    };
    const step = (dir) => { q = F.stepGrams(q, dir); input.value = String(q); update(); };
    input.addEventListener('input', update);
    const presets = f.serving_g ? (f.serving_g <= 60 ? [1, 2, 3, 4] : [0.5, 1, 1.5, 2]).map((k) => h('button', { type: 'button', class: 'chip chip--btn', onClick: () => { q = Math.round(f.serving_g * k); input.value = String(q); update(); } }, `${F.fraction(k)} × ${f.household_measure || `${f.serving_g} g`}`)) : [];
    update();
    const s = sheet(existing ? 'Change amount' : 'How much?',
        h('div', { class: 'row log-pick__hero' }, thumb(artKey({ slug: f.slug, category: f.category }), 'lg'), h('div', {}, h('strong', {}, f.name), f.notes ? h('div', { class: 'tiny muted' }, f.notes) : null)),
        h('div', { class: 'stepper log-amount' },
            h('button', { type: 'button', 'aria-label': 'Less', onClick: () => step(-1) }, icon('minus')),
            h('label', { class: 'log-amount__value' }, input, h('span', { class: 'tiny muted' }, 'g')),
            h('button', { type: 'button', 'aria-label': 'More', onClick: () => step(1) }, icon('plus'))),
        label,
        presets.length ? h('div', { class: 'row row--wrap' }, ...presets) : null,
        preview,
        slotSeg,
        h('button', { type: 'button', class: 'btn btn--primary btn--block', onClick: () => {
            const chosen = slotSeg.querySelector('input:checked').value;
            if (existing) F.deleteFood(existing.uuid);
            F.logFood(f, q, chosen, existing?.date ?? viewDate);
            s.close();
            toast(existing ? 'Updated.' : `${f.name} logged.`);
            refresh();
        } }, icon('check'), existing ? 'Save' : 'Log it'),
    );
}

// ------------------------------------------------------------------ targets & habits

function targetsCard(p, t) {
    return h('section', { class: 'card card--hero', 'aria-labelledby': 'targets-title' },
        h('div', { class: 'kicker' }, 'Daily target'),
        h('h2', { id: 'targets-title', class: 'display mt num' }, h('span', { 'data-countup': t.kcal }, int(t.kcal)), ' ', h('small', { class: 'muted small' }, 'kcal')),
        h('p', { class: 'small muted mt num' }, `BMR ${int(t.bmr)} × ${p.activity_factor} = maintenance ${int(t.tdee)}${t.deficit ? ` − ${t.deficit} deficit` : ' (no deficit)'}`),
        t.floor_applied ? h('p', { class: 'tiny mt' }, `Raised to the ${int(t.floor)} kcal minimum — eating less makes it hard to get enough nutrients. Move more (steps!) rather than cutting further.`) : null,
        h('div', { class: 'stats mt' },
            stat(String(t.protein), `Protein · ${t.protein_per_kg} g/kg`, 'g'),
            stat(String(t.carbs), 'Carbs', 'g'),
            stat(String(t.fat), 'Fat · 25 %', 'g')),
        h('p', { class: 'tiny faint mt' }, `From ${trimNum(t.weight)} kg (latest weigh-in), ${p.height_cm} cm, ${p.age} y. Protein range ${t.protein_range[0]}–${t.protein_range[1]} g (1.6–2.2 g/kg). Change goal or activity in Me → Profile.`),
    );
}

function habitsCard(t) {
    return card({ title: 'What makes fat loss work' },
        h('ul', { class: 'stack-sm mt small' },
            h('li', { class: 'row' }, icon('target', 'i', 'inline-icon'), `Protein first: about ${t.protein_per_meal} g at each of 4 meals (ayam, ikan, telur, tempe, tahu, yogurt, whey). It keeps you full and protects muscle.`),
            h('li', { class: 'row' }, icon('leaf', 'i', 'inline-icon'), `Half the plate vegetables; at least ${t.fibre_min} g fibre a day. Fill up on sayur, not on rice.`),
            h('li', { class: 'row' }, icon('bowl', 'i', 'inline-icon'), 'Measure rice with the same centong for a week — portions are where most hidden calories are.'),
            h('li', { class: 'row' }, icon('drop', 'i', 'inline-icon'), 'Drinks count: es teh manis, kopi susu and juice add up fast. Water, tawar or diet drinks instead.'),
            h('li', { class: 'row' }, icon('arrow-down', 'i', 'inline-icon'), 'Gorengan, santan-heavy dishes and snacks are fine sometimes — log them, so the week still adds up.'),
            h('li', { class: 'row' }, icon('walk', 'i', 'inline-icon'), 'Steps and sleep matter as much as the workouts. Tired days → walk instead of skipping.'),
        ),
        h('p', { class: 'tiny faint mt' }, 'General guidance, not medical advice. If you are pregnant, breastfeeding, or have a medical condition, check with a doctor before dieting.'),
    );
}

// ------------------------------------------------------------------ sample days

function sampleDays(t) {
    const days = F.sampleDays(t.kcal);
    if (!days.some((d) => d.day_no === sampleDay)) sampleDay = days[0]?.day_no ?? 1;
    const panel = h('div');
    const tabs = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Sample days' }, ...days.map((d) => h('button', {
        class: 'tab', type: 'button', role: 'tab', 'aria-selected': String(d.day_no === sampleDay),
        onClick: (e) => {
            sampleDay = d.day_no;
            tabs.querySelectorAll('.tab').forEach((b) => b.setAttribute('aria-selected', String(b === e.currentTarget)));
            show();
        },
    }, `Day ${d.day_no}`)));
    const show = () => {
        const d = days.find((x) => x.day_no === sampleDay);
        panel.replaceChildren(h('section', { class: 'card', role: 'tabpanel' },
            h('h3', {}, d.name),
            h('p', { class: 'small muted' }, d.description),
            h('div', { class: 'row row--wrap mt' },
                h('span', { class: 'badge badge--accent' }, `Carb-base ×${d.factor.toFixed(2)}`),
                d.portion < 1 ? h('span', { class: 'badge badge--accent' }, `Portions ×${d.portion.toFixed(2)}`) : null,
                h('span', { class: `badge ${d.within ? 'badge--ok' : 'badge--warn'}` }, icon(d.within ? 'check' : 'warning'), `${int(d.totals.kcal)} kcal · ${d.diff_pct > 0 ? '+' : ''}${d.diff_pct} % vs target`)),
            h('div', { class: 'stats mt' },
                stat(String(d.totals.protein), `Protein (target ${t.protein})`, 'g'),
                stat(String(d.totals.carbs), `Carbs (target ${t.carbs})`, 'g'),
                stat(String(d.totals.fat), `Fat (target ${t.fat})`, 'g'),
                stat(String(d.totals.fibre), `Fibre (≥${t.fibre_min})`, 'g')),
            h('p', { class: 'tiny faint mt' }, d.portion < 1
                ? `Rice, oats, sweet potato and banana are halved, and the other portions (not the vegetables) scaled to fit your target (base day ${int(d.base_kcal)} kcal). Includes the optional snack.`
                : `Protein foods, vegetables and fats stay fixed; only rice, oats, sweet potato and banana are scaled (base day ${int(d.base_kcal)} kcal). Includes the optional snack.`),
            d.clamped ? banner('warn', 'warning', null, h('span', { class: 'small' }, 'The scale factor hit its limit; adjust portions by hand.')) : null,
            h('ol', { class: 'stack mt' }, ...d.meals.map((m) => h('li', {},
                h('div', { class: 'row row--between' }, h('strong', {}, `${F.slotLabel(m.slot)}${m.is_optional ? ' (optional)' : ''}`), h('span', { class: 'small muted num' }, `${m.kcal} kcal · ${m.protein} g protein`)),
                h('div', { class: 'small' }, h('b', {}, m.name), m.description ? ` — ${m.description}` : ''),
                h('div', { class: 'plan-art', 'aria-hidden': 'true' }, ...m.rows.map((r) => thumb(artKey({ slug: r.food.slug, category: r.food.category }), 'sm'))),
                h('ul', { class: 'tiny muted' }, ...m.rows.map((r) => h('li', { class: 'num' }, `${r.food.name} — ${r.grams} g${r.scaled ? ` (was ${r.base} g)` : ''} · ${r.kcal} kcal`))),
                h('button', { type: 'button', class: 'btn btn--sm btn--ghost mt', onClick: async () => {
                    if (!(await confirmAction(`Add the ${m.rows.length} foods of this meal to ${relativeDay(viewDate).toLowerCase() === 'today' ? 'today' : relativeDay(viewDate)}'s log?`, { confirmLabel: 'Add' }))) return;
                    F.logSampleMeal(m, viewDate);
                    toast('Meal logged.');
                    refresh();
                } }, icon('plus'), 'Log this meal')))),
        ));
    };
    show();
    return h('div', { class: 'stack' }, tabs, panel);
}
