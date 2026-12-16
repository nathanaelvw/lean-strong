/** Profile fields, shared by the first-run setup and Me → Profile. */
import { h, field, numberInput, readNumber, seg } from '../ui.js';
import { GOALS, N } from '../domain/nutrition.js';

export const DEFAULT_PROFILE = {
    name: '',
    sex: 'female',
    age: 30,
    height_cm: null,
    weight_kg: null,
    activity_factor: N.defaultActivity,
    goal: 'lose',
    deficit_kcal: N.defaultDeficit,
    goal_weight_kg: null,
    protein_per_kg: N.proteinPerKg,
    start_load_pct: 75,
    program: 'full',
    reentry_from: null,
    theme: 'system',
    motion: 'full',
    steps_goal: 8000,
};

/** Builds the fields; returns { node, read() } where read() validates and returns values or throws. */
export function profileFields(p, { withProgram = false } = {}) {
    const name = h('input', { class: 'input', type: 'text', name: 'name', autocomplete: 'given-name', maxlength: 40, placeholder: 'Optional' });
    name.value = p.name ?? '';
    const age = numberInput('age', p.age, { step: 1, min: 14, max: 90 });
    const height = numberInput('height_cm', p.height_cm, { step: 0.5, min: 120, max: 220, unit: 'cm' });
    const weight = numberInput('weight_kg', p.weight_kg, { step: 0.1, min: 30, max: 250, unit: 'kg' });
    const goalWeight = numberInput('goal_weight_kg', p.goal_weight_kg, { step: 0.1, min: 30, max: 250, unit: 'kg', placeholder: 'Optional' });
    const activity = h('select', { class: 'select', name: 'activity_factor' },
        ...N.activityFactors.map(([v, label]) => h('option', { value: v, selected: Number(p.activity_factor) === v }, label)));
    const steps = numberInput('steps_goal', p.steps_goal ?? 8000, { step: 500, min: 2000, max: 30000 });

    const goalSeg = seg('goal', Object.entries(GOALS).map(([v, g]) => [v, g.label]), p.goal, 'Goal');
    const deficitSeg = seg('deficit_kcal', [[300, '−300'], [400, '−400'], [500, '−500']], p.deficit_kcal, 'Daily deficit');
    const deficitField = h('div', { class: 'field' }, h('span', { class: 'label' }, 'Daily calorie deficit'), deficitSeg,
        h('span', { class: 'hint' }, '−400 kcal/day is a steady ≈0.4 kg/week. A bigger deficit is faster but harder on energy, strength and the menstrual cycle.'));
    const sexSeg = seg('sex', [['female', 'Female'], ['male', 'Male']], p.sex, 'Sex (for the calorie formula)');
    const startSeg = seg('start_load_pct', [[50, 'New to weights'], [75, 'Some experience'], [100, 'Lift regularly']], p.start_load_pct, 'Experience');
    const programSeg = withProgram ? seg('program', [['full', 'A · Full ≈45 min'], ['express', 'B · Express ≈25–30 min']], p.program, 'Program') : null;

    const syncGoal = () => {
        const goal = goalSeg.querySelector('input:checked')?.value;
        deficitField.hidden = goal !== 'lose';
    };
    goalSeg.addEventListener('change', syncGoal);
    syncGoal();

    const node = h('div', { class: 'stack' },
        field('Name', name),
        h('div', { class: 'field' }, h('span', { class: 'label' }, 'Sex (for the calorie formula)'), sexSeg),
        h('div', { class: 'field-row' }, field('Age', age), field('Height', height)),
        h('div', { class: 'field-row' }, field('Weight', weight), field('Goal weight', goalWeight)),
        h('div', { class: 'field' }, h('span', { class: 'label' }, 'Goal'), goalSeg,
            h('span', { class: 'hint' }, 'Lose fat: a moderate calorie deficit with high protein and strength training. Tone up at maintenance: eat at maintenance and slowly swap fat for muscle (a "recomp").')),
        deficitField,
        field('Daily activity (outside workouts)', activity, 'Your job and daily life, not counting training. If unsure, pick Lightly active — you can adjust it when the weight trend is in.'),
        field('Daily steps goal', steps),
        h('div', { class: 'field' }, h('span', { class: 'label' }, 'Lifting experience'), startSeg,
            h('span', { class: 'hint' }, 'Sets how heavy the first suggested weights are. After your first session the coach goes by what you actually lifted.')),
        programSeg ? h('div', { class: 'field' }, h('span', { class: 'label' }, 'Program'), programSeg,
            h('span', { class: 'hint' }, 'You can switch any time in Train — you keep your place in the cycle.')) : null,
    );

    function read() {
        const checked = (n) => node.querySelector(`input[name="${n}"]:checked`)?.value;
        const values = {
            name: name.value.trim(),
            sex: checked('sex') ?? 'female',
            age: readNumber(age),
            height_cm: readNumber(height.input),
            weight_kg: readNumber(weight.input),
            goal_weight_kg: readNumber(goalWeight.input),
            activity_factor: Number(activity.value),
            goal: checked('goal') ?? 'lose',
            deficit_kcal: Number(checked('deficit_kcal') ?? N.defaultDeficit),
            start_load_pct: Number(checked('start_load_pct') ?? 75),
            steps_goal: readNumber(steps) ?? 8000,
        };
        if (withProgram) values.program = checked('program') ?? 'full';
        const errors = [];
        if (!values.age || values.age < 14 || values.age > 90) errors.push('age (14–90)');
        if (!values.height_cm || values.height_cm < 120 || values.height_cm > 220) errors.push('height in cm (120–220)');
        if (!values.weight_kg || values.weight_kg < 30 || values.weight_kg > 250) errors.push('weight in kg (30–250)');
        if (errors.length) throw new Error(`Please enter your ${errors.join(', ')}.`);
        return values;
    }

    return { node, read };
}
