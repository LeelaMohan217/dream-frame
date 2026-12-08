import { eq, report, suite } from './harness.ts';
import { daysBetween, inrShort, shootCountdown, time } from '../src/lib/format.ts';

suite('time');
eq('morning', time('09:05'), '9:05 AM');
eq('noon', time('12:00'), '12:00 PM');
eq('midnight', time('00:30'), '12:30 AM');
eq('evening', time('18:00'), '6:00 PM');

suite('money');
eq('lakhs', inrShort(3_85_000_00), '₹3.85L');
eq('thousands', inrShort(45_000_00), '₹45K');
eq('crore', inrShort(1_20_00_000_00), '₹1.2Cr');

suite('days');
eq('across a month end', daysBetween('2026-11-30', '2026-12-02'), 2);
eq('backwards', daysBetween('2026-12-08', '2026-12-03'), -5);

suite('next shoot countdown');
const T = '2026-12-08'; // a Tuesday
eq('in progress', shootCountdown(T, '18:00', '23:00', T, 19 * 60), { label: 'Shooting now', live: true });
eq('later today, hours', shootCountdown(T, '18:00', '23:00', T, 15 * 60 + 45), { label: 'In 2h 15m', live: false });
eq('later today, minutes', shootCountdown(T, '18:00', '23:00', T, 17 * 60 + 15), { label: 'In 45m', live: false });
eq('tomorrow', shootCountdown('2026-12-09', '16:00', '23:00', T, 600), { label: 'Tomorrow', live: false });
eq('this week', shootCountdown('2026-12-11', '16:00', '23:00', T, 600), { label: 'Fri · in 3 days', live: false });
eq('further out', shootCountdown('2026-12-24', '16:00', '23:00', T, 600), { label: '24 Dec · in 16 days', live: false });

process.exit(report() ? 1 : 0);
