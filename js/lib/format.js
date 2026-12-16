/** Display formatting helpers (pure). */

export const kg = (value) => Number(value ?? 0).toFixed(1);

/** 75 → "1:15"; 3725 → "1:02:05" */
export function clock(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const hours = Math.floor(s / 3600);
    const minutes = Math.floor((s % 3600) / 60);
    const seconds = String(s % 60).padStart(2, '0');
    return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

export const minutesLabel = (seconds) => `≈${Math.max(0, Math.round(seconds / 60))} min left`;

export function setLine(set, perSide = false) {
    const load = set.load_kg > 0 ? `${kg(set.load_kg)} kg × ` : '';
    return `${load}${set.reps}${perSide ? '/side' : ''}${set.load_kg > 0 ? '' : ' reps'}`;
}
