/**
 * Dumbbell load grid W = {min + step·n} (default 4.0 + 1.5n, n = 0..25), kg per dumbbell.
 * JavaScript twin of app/Support/DumbbellLoad.php — both are tested against
 * tests/fixtures/load_vectors.json. Values are handled in tenths of a kilo.
 * Pure module (no DOM) so it runs under `node --test`.
 */
export function createGrid({ min = 4.0, step = 1.5, max = 41.5 } = {}) {
    const min10 = Math.round(min * 10);
    const step10 = Math.round(step * 10);
    const max10 = Math.round(max * 10);

    const all = () => {
        const values = [];
        for (let v = min10; v <= max10; v += step10) values.push(v / 10);
        return values;
    };

    const isOnGrid = (kg) => {
        const tenths = Number(kg) * 10;
        const rounded = Math.round(tenths);
        if (!Number.isFinite(tenths) || Math.abs(tenths - rounded) > 1e-6) return false;
        return rounded >= min10 && rounded <= max10 && (rounded - min10) % step10 === 0;
    };

    const isValid = (kg) => Number(kg) === 0 || isOnGrid(kg);

    /** Nearest value of W, clamped; exact midpoints snap down (conservative). */
    const snap = (kg) => {
        const tenths = Number(kg) * 10;
        if (!(tenths > min10)) return min10 / 10;
        if (tenths >= max10) return max10 / 10;
        const steps = (tenths - min10) / step10;
        const lower = Math.floor(steps + 1e-9);
        const n = steps - lower > 0.5 + 1e-9 ? lower + 1 : lower;
        return (min10 + n * step10) / 10;
    };

    const snapFor = (kg, dumbbellCount) => (dumbbellCount === 0 ? 0 : snap(kg));

    const next = (kg) => {
        const tenths = Math.round(Number(kg) * 10);
        if (tenths < min10) return min10 / 10;
        for (const v of all()) if (Math.round(v * 10) > tenths) return v;
        return null;
    };

    const previous = (kg) => {
        const tenths = Math.round(Number(kg) * 10);
        let prev = null;
        for (const v of all()) {
            if (Math.round(v * 10) >= tenths) break;
            prev = v;
        }
        return prev;
    };

    return { min: min10 / 10, step: step10 / 10, max: max10 / 10, all, isOnGrid, isValid, snap, snapFor, next, previous };
}
