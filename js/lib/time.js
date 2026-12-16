/** Local-time date helpers. Dates are stored as 'YYYY-MM-DD' (local) and instants as ISO strings. */

const pad = (n) => String(n).padStart(2, '0');

export const isoDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => isoDate(new Date());
export const localDateOf = (iso) => isoDate(new Date(iso));
export const parseDate = (date) => {
    const [y, m, d] = date.split('-').map(Number);
    return new Date(y, m - 1, d);
};
export function addDays(date, days) {
    const d = parseDate(date);
    d.setDate(d.getDate() + days);
    return isoDate(d);
}
export const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 86400000);

/** Monday of the week containing `date`. */
export function weekStart(date = today()) {
    const d = parseDate(date);
    const offset = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - offset);
    return isoDate(d);
}

const dayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const longFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const shortFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

export const dayLabel = (date) => dayFmt.format(parseDate(date));
export const longDayLabel = (date) => longFmt.format(parseDate(date));
export const shortLabel = (date) => shortFmt.format(parseDate(date));
export const timeLabel = (iso) => timeFmt.format(new Date(iso));
export const hhmm = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** "Today", "Yesterday", or "Mon 3 Dec". */
export function relativeDay(date) {
    const diff = daysBetween(date, today());
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    return dayLabel(date);
}

/** "42 min" / "1 h 05 min" */
export function durationLabel(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return null;
    const m = Math.round(seconds / 60);
    if (m < 60) return `${m} min`;
    return `${Math.floor(m / 60)} h ${pad(m % 60)} min`;
}
