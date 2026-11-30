/**
 * Sign-up deadlines, in the viewer's own time zone. Stored as ISO instants;
 * the scorekeeper picks them in local time.
 */
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "Today, 16:00", "Tomorrow, 12:00", "Fri 4 Dec, 16:00". */
export function formatDeadline(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const time = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const days = calendarDaysBetween(now, date);
  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Tomorrow, ${time}`;
  if (days === -1) return `Yesterday, ${time}`;
  const part = (options: Intl.DateTimeFormatOptions) => date.toLocaleDateString("en-GB", options);
  const year = date.getFullYear() === now.getFullYear() ? "" : ` ${date.getFullYear()}`;
  return `${part({ weekday: "short" })} ${date.getDate()} ${part({ month: "short" })}${year}, ${time}`;
}

/** "in 3 days", "in 5 h", "in 12 min" — coarse on purpose, the absolute time sits next to it. */
export function formatCountdown(iso: string, now: number): string {
  const left = new Date(iso).getTime() - now;
  if (left <= 0) return "now";
  if (left < MINUTE) return "in under a minute";
  if (left < HOUR) return `in ${Math.ceil(left / MINUTE)} min`;
  if (left < DAY) return `in ${Math.floor(left / HOUR)} h`;
  const days = Math.floor(left / DAY);
  return days === 1 ? "in 1 day" : `in ${days} days`;
}

export type DeadlinePreset = { iso: string; label: string };

/**
 * One-tap deadlines that fit an office week: tomorrow at lunch, the coming
 * Friday afternoon and a week from now. Ascending, without duplicates.
 */
export function deadlinePresets(now: Date): DeadlinePreset[] {
  const tomorrow = at(addDays(now, 1), 12);
  let friday = at(addDays(now, (5 - now.getDay() + 7) % 7), 16);
  if (friday <= now) friday = addDays(friday, 7);
  const nextWeek = at(addDays(now, 7), 12);
  const unique = new Map([tomorrow, friday, nextWeek].map((d) => [d.getTime(), d]));
  return [...unique.values()]
    .sort((a, b) => a.getTime() - b.getTime())
    .map((d) => ({ iso: d.toISOString(), label: formatDeadline(d.toISOString(), now) }));
}

/** ISO → the value a `<input type="datetime-local">` expects, in local time. */
export function toLocalInput(iso: string | number): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** A `datetime-local` value (local time, no zone) → ISO, or null when empty or invalid. */
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function at(date: Date, hours: number) {
  const d = new Date(date);
  d.setHours(hours, 0, 0, 0);
  return d;
}

function addDays(date: Date, days: number) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function calendarDaysBetween(from: Date, to: Date) {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((end.getTime() - start.getTime()) / DAY);
}
