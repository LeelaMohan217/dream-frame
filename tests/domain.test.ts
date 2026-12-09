import { eq, report, suite } from './harness.ts';
import { daysBetween, inrShort, shootCountdown, time } from '../src/lib/format.ts';
import { reminderText, waNumber, whatsappUrl } from '../src/lib/whatsapp.ts';
import { collected, dues, fyLabel, monthRange, splitAmounts, sum } from '../src/lib/ledger.ts';
import type { Booking } from '../src/data/sample.ts';
import { scoped, sameNumber } from '../src/lib/access.ts';
import { addMonths, clashes, freeGaps, monthGrid, weekOf, weekStart } from '../src/lib/schedule.ts';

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


suite('calendar');
eq('week starts on Monday', weekStart('2026-12-09'), '2026-12-07');
eq('Sunday belongs to the week before', weekStart('2026-12-13'), '2026-12-07');
eq('a week has seven days', weekOf('2026-12-09').length, 7);
eq('month grid starts on the Monday before the 1st', monthGrid('2026-12-15')[0], '2026-11-30');
eq('month grid has six rows', monthGrid('2026-12-15').length, 42);
eq('next month across a year end', addMonths('2026-12-20', 1), '2027-01-01');

const shoot = (id: string, start: string, end: string, crew: string[], tentative = false) =>
  ({ booking: { id } as never, fn: { id, name: id, date: T, start, end, venue: '', crew }, tentative });
eq('free gaps around a shoot', freeGaps([shoot('a', '09:00', '12:00', [])]), [{ start: '12:00', end: '23:00', mins: 660 }]);
eq('tentative shoots leave the day free', freeGaps([shoot('a', '09:00', '12:00', [], true)]).length, 1);
eq('overlapping crew is a clash', clashes([shoot('a', '18:00', '22:00', ['kiran']), shoot('b', '21:00', '23:00', ['kiran'])]).length, 1);
eq('back-to-back is not a clash', clashes([shoot('a', '09:00', '12:00', ['kiran']), shoot('b', '12:00', '14:00', ['kiran'])]).length, 0);

suite('whatsapp');
eq('adds 91 to a 10-digit number', waNumber('98860 24680'), '919886024680');
eq('keeps a number that has it', waNumber('+91 98860 24680'), '919886024680');
eq('overdue tone', reminderText({ name: 'Ananya', amount: '₹75,000', due: '3 Dec', tone: 'overdue', what: 'the gala', upi: 'x@upi', from: 'Asha' }).startsWith('Hi Ananya, the payment of ₹75,000 for the gala was due on 3 Dec'), true);
eq('encodes the message', whatsappUrl('+91 98860 24680', 'Hi Riya, ₹2,00,000 due'), 'https://wa.me/919886024680?text=Hi%20Riya%2C%20%E2%82%B92%2C00%2C000%20due');

suite('ledger');
const bk = (id: string, status: Booking['status'], milestones: Booking['milestones']) => ({ id, status, milestones }) as Booking;
const books = [
  bk('a', 'booked', [
    { id: '1', label: 'Advance', amountPaise: 50_000_00, paidOn: '2026-12-02' },
    { id: '2', label: 'Wedding day', amountPaise: 2_00_000_00, due: '2026-12-12' },
    { id: '3', label: 'On delivery', amountPaise: 1_00_000_00 },
  ]),
  bk('b', 'delivered', [{ id: '1', label: 'Balance', amountPaise: 75_000_00, due: '2026-12-03' }]),
  bk('c', 'inquiry', [{ id: '1', label: 'Advance', amountPaise: 9_00 , due: '2026-12-01' }]),
];
const d = dues(books, '2026-12-08');
eq('overdue first, then dated, then delivery', d.map((x) => x.kind), ['overdue', 'upcoming', 'delivery']);
eq('inquiries owe nothing yet', d.length, 3);
eq('total due', sum(d), 3_75_000_00);
eq('collected in December', collected(books, ...monthRange('2026-12-08')), { paise: 50_000_00, count: 1 });
eq('month range in a leap February', monthRange('2028-02-10'), ['2028-02-01', '2028-02-29']);
eq('FY from December', fyLabel('2026-12-08'), '26–27');
eq('FY from March', fyLabel('2027-03-31'), '26–27');

suite('split');
const half = [{ pct: 50 }, { pct: 50 }];
eq('an odd price still adds up', splitAmounts(64_649_00, half), [32_325_00, 32_324_00]);
eq('three parts add up', splitAmounts(4_50_000_00, [{ pct: 33 }, { pct: 45 }, { pct: 22 }]).reduce((t, x) => t + x, 0), 4_50_000_00);
eq('whole rupees only', splitAmounts(99_99, half).every((x) => x % 100 === 0 || x === 99_99 - 50_00), true);
eq('one part is the whole price', splitAmounts(30_000_00, [{ pct: 100 }]), [30_000_00]);

suite('access');
// A small studio of its own: the app no longer ships sample bookings.
const fnFor = (id: string, crew: string[], wrap?: object) => ({ id, name: id, date: '2026-12-12', start: '10:00', end: '18:00', venue: 'Hall', crew, ...(wrap ? { wrap } : {}) });
const money0 = { pricePaise: 4_50_000_00, paidPaise: 1_50_000_00, paymentDue: '2026-12-12', milestones: [{ id: 'm', label: 'Advance', amountPaise: 1_50_000_00 }], extras: [] };
const sampleBookings = [
  { id: 'wed', client: 'Riya & Arjun', type: 'Wedding', city: 'Bengaluru', status: 'booked', ...money0, functions: [fnFor('haldi', ['asha', 'kiran']), fnFor('reception', ['asha', 'vik'])] },
  { id: 'gala', client: 'Northwind', type: 'Corporate', city: 'Bengaluru', status: 'editing', ...money0, functions: [fnFor('gala', ['vik'], { cards: 2, backedUp: true })], deliverables: [{ id: 'd', kind: 'highlights', title: 'Highlights', detail: '3 min', due: '2026-12-20', step: 'editing', editor: 'meera' }] },
  { id: 'aarav', client: 'Aarav', type: 'Birthday', city: 'Bengaluru', status: 'inquiry', ...money0, functions: [fnFor('party', ['kiran'])] },
] as unknown as Booking[];
const asShooter = scoped(sampleBookings, { id: 'kiran', role: 'shooter' });
const asEditor = scoped(sampleBookings, { id: 'meera', role: 'editor' });
const money = (bs: Booking[]) => bs.some((b) => b.pricePaise || b.paidPaise || b.milestones || b.extras || b.paymentDue);
eq('owner sees everything', scoped(sampleBookings, { id: 'asha', role: 'owner' }).length, sampleBookings.length);
eq('shooters never get money', money(asShooter), false);
eq('editors never get money', money(asEditor), false);
eq('shooters only get their own functions', asShooter.every((b) => b.functions.every((f) => f.crew.includes('kiran'))), true);
eq('shooters get no deliverables', asShooter.some((b) => b.deliverables), false);
eq('no inquiries for crew', [...asShooter, ...asEditor].some((b) => b.status === 'inquiry'), false);
eq('editors see the editing queue', asEditor.some((b) => b.status === 'editing'), true);
eq('the original keeps its money', sampleBookings.some((b) => b.pricePaise > 0), true);
eq('numbers match without +91', sameNumber('+91 98450 00000', '9845000000'), true);
eq('short numbers never match', sameNumber('12345', '12345'), false);

process.exit(report() ? 1 : 0);
