const inrFull = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

/** ₹3,85,000 */
export const inr = (paise: number) => inrFull.format(Math.round(paise / 100));

/** ₹3.85L, ₹45K: for tight spaces only. */
export function inrShort(paise: number): string {
  const r = paise / 100;
  if (r >= 1_00_00_000) return `₹${trim(r / 1_00_00_000)}Cr`;
  if (r >= 1_00_000) return `₹${trim(r / 1_00_000)}L`;
  if (r >= 1_000) return `₹${trim(r / 1_000)}K`;
  return `₹${Math.round(r)}`;
}
const trim = (n: number) => n.toFixed(2).replace(/\.?0+$/, '');

const parse = (iso: string) => new Date(`${iso}T00:00:00`);

/** 6:00 PM */
export function time(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${suffix}`;
}

/** Whole days from a to b. */
export const daysBetween = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 86_400_000);

/** "Today", "Tomorrow", "Fri", "12 Dec" */
export function relativeDay(iso: string, today: string): string {
  const d = daysBetween(today, iso);
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d === -1) return 'Yesterday';
  if (d > 1 && d < 7) return parse(iso).toLocaleDateString('en-IN', { weekday: 'short' });
  return parse(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/** "Tuesday, 8 December" */
export const longDate = (iso: string) =>
  parse(iso).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

export const monthName = (iso: string) => parse(iso).toLocaleDateString('en-IN', { month: 'long' });

/** "Morning" / "Afternoon" / "Evening" */
export function partOfDay(d = new Date()): string {
  const h = d.getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
