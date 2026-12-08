/**
 * Sample studio used while the UI is designed. Dates are relative to today so
 * the screens always look current. Money is integer paise, as it will be in
 * the database.
 */

export type Status = 'inquiry' | 'booked' | 'shot' | 'editing' | 'delivered' | 'cancelled';
export type Role = 'owner' | 'shooter' | 'editor';

export type Member = { id: string; name: string; role: Role };

export type Fn = {
  id: string;
  name: string; // Haldi, Sangeet, Wedding...
  date: string; // YYYY-MM-DD
  start: string; // HH:MM
  end: string;
  venue: string;
  crew: string[]; // member ids
};

export type Booking = {
  id: string;
  client: string;
  type: string;
  city: string;
  status: Status;
  functions: Fn[];
  pricePaise: number;
  paidPaise: number;
  paymentDue?: string; // next milestone date
  deliveryDue?: string;
  deliverable?: string; // what is being delivered next
  deliveredOn?: string;
};

const iso = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const today = iso(0);

export const team: Member[] = [
  { id: 'asha', name: 'Asha Rao', role: 'owner' },
  { id: 'kiran', name: 'Kiran Das', role: 'shooter' },
  { id: 'meera', name: 'Meera Iyer', role: 'editor' },
  { id: 'vik', name: 'Vikram Shah', role: 'shooter' },
];

export const memberName = (id: string) => team.find((m) => m.id === id)?.name ?? id;

export const bookings: Booking[] = [
  {
    id: 'riya',
    client: 'Riya & Arjun',
    type: 'Wedding',
    city: 'Bengaluru',
    status: 'booked',
    pricePaise: 4_50_000_00,
    paidPaise: 1_50_000_00,
    paymentDue: iso(4),
    functions: [
      { id: 'r1', name: 'Haldi', date: iso(0), start: '09:00', end: '12:00', venue: 'Prestige Villa, Whitefield', crew: ['asha', 'kiran'] },
      { id: 'r2', name: 'Sangeet', date: iso(0), start: '18:00', end: '23:00', venue: 'Leela Palace', crew: ['asha', 'kiran', 'vik'] },
      { id: 'r3', name: 'Wedding', date: iso(4), start: '16:00', end: '23:30', venue: 'Leela Palace', crew: ['asha', 'kiran', 'vik'] },
    ],
  },
  {
    id: 'priya',
    client: 'Priya Menon',
    type: 'Maternity',
    city: 'Bengaluru',
    status: 'booked',
    pricePaise: 35_000_00,
    paidPaise: 10_000_00,
    functions: [{ id: 'p1', name: 'Outdoor session', date: iso(3), start: '16:30', end: '18:30', venue: 'Cubbon Park', crew: ['vik'] }],
  },
  {
    id: 'kapoor',
    client: 'Kapoor family',
    type: 'Reception',
    city: 'Mysuru',
    status: 'booked',
    pricePaise: 1_20_000_00,
    paidPaise: 40_000_00,
    functions: [{ id: 'k1', name: 'Reception', date: iso(5), start: '19:00', end: '23:00', venue: 'Radisson Blu', crew: [] }],
  },
  {
    id: 'meera-rohan',
    client: 'Meera & Rohan',
    type: 'Wedding',
    city: 'Coorg',
    status: 'editing',
    pricePaise: 3_20_000_00,
    paidPaise: 2_40_000_00,
    deliveryDue: iso(2),
    deliverable: 'Album · 500 photos',
    functions: [{ id: 'm1', name: 'Wedding', date: iso(-18), start: '10:00', end: '22:00', venue: 'Tamara Coorg', crew: ['asha', 'kiran'] }],
  },
  {
    id: 'northwind',
    client: 'Northwind Labs',
    type: 'Corporate',
    city: 'Bengaluru',
    status: 'editing',
    pricePaise: 1_50_000_00,
    paidPaise: 75_000_00,
    paymentDue: iso(-5),
    deliveryDue: iso(0),
    deliverable: 'Event highlights',
    functions: [{ id: 'n1', name: 'Annual gala', date: iso(-6), start: '18:00', end: '22:00', venue: 'Taj West End', crew: ['vik'] }],
  },
  {
    id: 'aarav',
    client: 'Aarav turns 1',
    type: 'Birthday',
    city: 'Bengaluru',
    status: 'inquiry',
    pricePaise: 25_000_00,
    paidPaise: 0,
    functions: [{ id: 'a1', name: 'Party', date: iso(19), start: '17:00', end: '20:00', venue: 'TBD', crew: [] }],
  },
  {
    id: 'sharma',
    client: 'Sharma family',
    type: 'Family',
    city: 'Bengaluru',
    status: 'delivered',
    pricePaise: 30_000_00,
    paidPaise: 30_000_00,
    deliveredOn: iso(-2),
    functions: [{ id: 's1', name: 'Portraits', date: iso(-12), start: '08:00', end: '10:00', venue: 'Lalbagh', crew: ['vik'] }],
  },
  {
    id: 'zoya',
    client: 'Zoya & Kabir',
    type: 'Pre-wedding',
    city: 'Udaipur',
    status: 'delivered',
    pricePaise: 90_000_00,
    paidPaise: 90_000_00,
    deliveredOn: iso(-1),
    functions: [{ id: 'z1', name: 'Pre-wedding', date: iso(-20), start: '06:00', end: '11:00', venue: 'City Palace', crew: ['asha', 'kiran'] }],
  },
];
