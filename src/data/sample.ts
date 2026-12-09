/**
 * The app's types, and the sample studio used when there is no Supabase
 * project configured. Dates are relative to today so the screens always look
 * current. Money is integer paise, as in the database.
 *
 * When the app is live (see src/lib/supabase.ts) the arrays below start empty
 * and src/data/remote.ts fills them from the database, so every screen reads
 * the same arrays either way.
 */

export type Status = 'inquiry' | 'booked' | 'shot' | 'editing' | 'delivered' | 'cancelled';
export type Role = 'owner' | 'shooter' | 'editor';

export type Away = { from: string; to: string; reason: string };
/** `usesApp` is false for crew the owner added by hand: assigned and paid, but never signed in. */
export type Member = { id: string; name: string; role: Role; phone: string; joined: string; away: Away[]; usesApp: boolean };

export type Shot = { id: string; title: string; doneBy?: string; doneAt?: string /* HH:MM */ };
export type Moment = { time: string; title: string };
export type Contact = { name: string; role: string; phone: string };
export type Note = { text: string; important?: boolean };

export type Fn = {
  id: string;
  name: string; // Haldi, Sangeet, Wedding...
  date: string; // YYYY-MM-DD
  start: string; // HH:MM
  end: string;
  venue: string;
  crew: string[]; // member ids
  /** What each crew member does at this function, by member id. */
  jobs?: Record<string, string>;
  lead?: string; // member id
  callTime?: string; // HH:MM
  address?: string;
  parking?: string;
  dress?: string;
  runOfShow?: Moment[];
  contacts?: Contact[];
  gear?: string[];
  notes?: Note[];
  shots?: Shot[];
  /** Set when the crew wraps up. */
  wrap?: { cards: number; backedUp: boolean; editor?: string };
};

/** Owner only. In the database these live in `payments` / `event_finances`. */
export type Milestone = {
  id: string;
  label: string;
  amountPaise: number;
  due?: string; // YYYY-MM-DD; none = on an event such as delivery
  dueText?: string; // "With the album"
  paidOn?: string;
  method?: 'UPI' | 'Bank transfer' | 'Cash' | 'Card';
};

export type DeliverableStep = 'not_started' | 'editing' | 'review' | 'delivered';
export type Deliverable = {
  id: string;
  kind: 'photos' | 'album' | 'film' | 'highlights';
  title: string;
  detail: string;
  due: string;
  step: DeliverableStep;
  editor?: string;
  progress?: { done: number; total: number };
};

/** Owner only. What was spent from a booking's money. */
export type ExpenseCategory = 'travel' | 'food' | 'equipment' | 'printing' | 'crew' | 'other';
export type Expense = { id: string; category: ExpenseCategory; label: string; amountPaise: number; spent: string };

/** Owner only. Money handed to a team member, for a booking or on its own (an advance). */
export type CrewPayment = { id: string; member: string; booking?: string; amountPaise: number; paidOn: string; method?: string; note?: string };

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
  clientContact?: Contact;
  milestones?: Milestone[];
  extras?: { label: string; amountPaise: number; added: string }[];
  deliverables?: Deliverable[];
  notes?: string;
  /** Owner only: what the booking cost. */
  expenses?: Expense[];
  /** Owner only: what each person earns for this booking, by member id. */
  crewFees?: Record<string, number>;
};

const iso = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const today = iso(0);

/** The studio's own details. Changes when a new studio is created. */
export const STUDIO = { id: 'sample', name: 'Dream Frame', owner: 'Asha', city: 'Bengaluru', upi: 'dreamframe@okaxis' };

export const team: Member[] = [
  { id: 'asha', name: 'Asha Rao', role: 'owner', phone: '+91 98450 00000', joined: '2023-04-01', away: [], usesApp: true },
  { id: 'kiran', name: 'Kiran Das', role: 'shooter', phone: '+91 99000 11111', joined: '2025-03-10', away: [{ from: iso(2), to: iso(3), reason: 'Family function' }], usesApp: true },
  { id: 'meera', name: 'Meera Iyer', role: 'editor', phone: '+91 97400 22222', joined: '2024-07-15', away: [], usesApp: true },
  { id: 'vik', name: 'Vikram Shah', role: 'shooter', phone: '+91 96320 33333', joined: '2024-11-02', away: [], usesApp: true },
  { id: 'ravi', name: 'Ravi Kumar', role: 'shooter', phone: '+91 98860 12345', joined: '2025-09-01', away: [], usesApp: false },
];

/** People who have left the team; their names stay on past shoots and activity. */
export const former: { id: string; name: string }[] = [];

export const memberName = (id: string) => team.find((m) => m.id === id)?.name ?? former.find((m) => m.id === id)?.name ?? 'Former member';
export const member = (id: string) => team.find((m) => m.id === id);

const sangeetShots: Shot[] = [
  { id: 's1', title: 'Stage décor wide', doneBy: 'asha', doneAt: '18:05' },
  { id: 's2', title: 'Couple entry', doneBy: 'kiran', doneAt: '18:20' },
  { id: 's3', title: 'Family performances', doneBy: 'vik', doneAt: '18:55' },
  { id: 's4', title: 'Ring ceremony close-ups', doneBy: 'asha', doneAt: '19:02' },
  { id: 's5', title: "Parents' dance", doneBy: 'kiran', doneAt: '19:10' },
  { id: 's6', title: 'Couple dance' },
  { id: 's7', title: 'Grandparents with couple' },
  { id: 's8', title: 'Friends group photo' },
  { id: 's9', title: 'Cake cutting' },
  { id: 's10', title: 'Sibling speeches' },
  { id: 's11', title: 'Candid guests on the dance floor' },
  { id: 's12', title: 'Couple portrait at the stage' },
];

const titles = (xs: string[], done = 0): Shot[] =>
  xs.map((title, i) => ({ id: `t${i}`, title, ...(i < done ? { doneBy: 'kiran', doneAt: '10:00' } : {}) }));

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
    clientContact: { name: 'Riya', role: 'Bride', phone: '+91 98860 24680' },
    notes: 'Muhurtham at 7:12 PM on the wedding day. No photos inside the temple.',
    milestones: [
      { id: 'm1', label: 'Advance', amountPaise: 1_50_000_00, paidOn: iso(-67), method: 'UPI' },
      { id: 'm2', label: 'On the wedding day', amountPaise: 2_00_000_00, due: iso(4) },
      { id: 'm3', label: 'On delivery', amountPaise: 1_00_000_00, dueText: 'With the album' },
    ],
    extras: [{ label: 'Extra album copy', amountPaise: 12_000_00, added: iso(-18) }],
    deliverables: [
      { id: 'd1', kind: 'photos', title: 'Edited photos', detail: '500 photos', due: iso(34), step: 'not_started' },
      { id: 'd2', kind: 'film', title: 'Highlight film', detail: '4 min', due: iso(48), step: 'not_started' },
    ],
    functions: [
      {
        id: 'r1',
        name: 'Haldi',
        date: iso(0),
        start: '09:00',
        end: '12:00',
        callTime: '08:15',
        venue: 'Prestige Villa, Whitefield',
        address: 'Prestige Lakeside Habitat, Whitefield',
        crew: ['asha', 'kiran'],
        lead: 'asha',
        jobs: { asha: 'Photo · rituals', kiran: 'Photo · candids' },
        dress: 'Yellow or white',
        shots: titles(
          ['Haldi bowls and décor', 'Bride getting ready', 'Grandmother applying haldi', 'Groom side arrival', 'Candid splashes', 'Family group', 'Couple close-up', 'Cousins'],
          8
        ),
        wrap: { cards: 4, backedUp: false },
      },
      {
        id: 'r2',
        name: 'Sangeet',
        date: iso(0),
        start: '18:00',
        end: '23:00',
        callTime: '17:00',
        venue: 'Leela Palace',
        address: 'Grand Ballroom, 23 Old Airport Rd',
        parking: 'Gate 3',
        dress: 'Black',
        crew: ['asha', 'kiran', 'vik'],
        lead: 'asha',
        jobs: { asha: 'Photo · portraits & rituals', kiran: 'Photo · candids & guests', vik: 'Video · highlight film' },
        runOfShow: [
          { time: '17:00', title: 'Crew call · set up lights' },
          { time: '18:00', title: 'Couple entry' },
          { time: '19:00', title: 'Ring ceremony' },
          { time: '20:00', title: 'Family performances' },
          { time: '21:30', title: 'Dinner · crew meal' },
          { time: '23:00', title: 'Wrap' },
        ],
        contacts: [
          { name: 'Nisha', role: 'Planner · runs the schedule, ask her first', phone: '+91 90080 55555' },
          { name: 'Riya', role: 'Bride · client', phone: '+91 98860 24680' },
        ],
        gear: ['2 bodies', '24–70', '70–200', '85 f/1.4', '2 flashes', 'Gimbal', '6 cards'],
        notes: [
          { text: 'No flash during the ring ceremony.', important: true },
          { text: 'Grandmother uses a wheelchair: keep the front row clear for her.' },
        ],
        shots: sangeetShots,
      },
      {
        id: 'r3',
        name: 'Wedding',
        date: iso(4),
        start: '16:00',
        end: '23:30',
        callTime: '15:00',
        venue: 'Leela Palace',
        address: 'Grand Ballroom, 23 Old Airport Rd',
        parking: 'Gate 3',
        dress: 'Formal, dark colours',
        crew: ['asha', 'kiran', 'vik'],
        lead: 'asha',
        jobs: { asha: 'Photo · rituals', kiran: 'Photo · candids', vik: 'Video' },
        runOfShow: [
          { time: '15:00', title: 'Crew call' },
          { time: '16:00', title: 'Baraat' },
          { time: '19:12', title: 'Muhurtham' },
          { time: '21:00', title: 'Family portraits' },
          { time: '23:30', title: 'Wrap' },
        ],
        contacts: [{ name: 'Nisha', role: 'Planner', phone: '+91 90080 55555' }],
        notes: [{ text: 'Muhurtham at 7:12 PM. Be in position by 7:00.', important: true }],
        shots: titles(['Baraat arrival', 'Bride entry', 'Kanyadaan', 'Muhurtham', 'Saptapadi', 'Family portraits']),
      },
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
    clientContact: { name: 'Priya', role: 'Client', phone: '+91 99860 13579' },
    milestones: [
      { id: 'm1', label: 'Advance', amountPaise: 10_000_00, paidOn: iso(-20), method: 'UPI' },
      { id: 'm2', label: 'On delivery', amountPaise: 25_000_00, dueText: 'With the gallery' },
    ],
    deliverables: [{ id: 'd1', kind: 'photos', title: 'Edited photos', detail: '60 photos', due: iso(17), step: 'not_started' }],
    functions: [
      {
        id: 'p1',
        name: 'Outdoor session',
        date: iso(3),
        start: '16:30',
        end: '18:30',
        callTime: '16:00',
        venue: 'Cubbon Park',
        address: 'Bandstand entrance, Kasturba Rd',
        crew: ['vik'],
        lead: 'vik',
        jobs: { vik: 'Photo' },
        shots: titles(['Golden hour portraits', 'Silhouette', 'Couple walking', 'Close-up with hands']),
      },
    ],
  },
  {
    id: 'kapoor',
    client: 'Kapoor family',
    type: 'Reception',
    city: 'Mysuru',
    status: 'booked',
    pricePaise: 1_20_000_00,
    paidPaise: 40_000_00,
    clientContact: { name: 'Mr Kapoor', role: 'Client', phone: '+91 98450 97531' },
    milestones: [
      { id: 'm1', label: 'Advance', amountPaise: 40_000_00, paidOn: iso(-1), method: 'Bank transfer' },
      { id: 'm2', label: 'After the reception', amountPaise: 80_000_00, dueText: 'After the reception' },
    ],
    deliverables: [{ id: 'd1', kind: 'photos', title: 'Edited photos', detail: '300 photos', due: iso(35), step: 'not_started' }],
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
    clientContact: { name: 'Rohan', role: 'Groom', phone: '+91 97390 86420' },
    milestones: [
      { id: 'm1', label: 'Advance', amountPaise: 1_20_000_00, paidOn: iso(-90), method: 'UPI' },
      { id: 'm2', label: 'On the wedding day', amountPaise: 1_20_000_00, paidOn: iso(-18), method: 'Bank transfer' },
      { id: 'm3', label: 'On delivery', amountPaise: 80_000_00, dueText: 'Album due soon' },
    ],
    deliverables: [
      { id: 'd1', kind: 'album', title: 'Album', detail: '500 photos · 40 spreads', due: iso(2), step: 'editing', editor: 'meera', progress: { done: 312, total: 500 } },
    ],
    functions: [{ id: 'm1', name: 'Wedding', date: iso(-18), start: '10:00', end: '22:00', venue: 'Tamara Coorg', crew: ['asha', 'kiran'], wrap: { cards: 7, backedUp: true, editor: 'meera' } }],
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
    clientContact: { name: 'Ananya', role: 'Events lead', phone: '+91 80470 12345' },
    milestones: [
      { id: 'm1', label: 'Advance', amountPaise: 75_000_00, paidOn: iso(-30), method: 'Bank transfer' },
      { id: 'm2', label: 'Balance', amountPaise: 75_000_00, due: iso(-5) },
    ],
    deliverables: [
      { id: 'd1', kind: 'highlights', title: 'Event highlights', detail: 'Annual gala · 3 min', due: iso(0), step: 'review', editor: 'meera', progress: { done: 9, total: 10 } },
    ],
    functions: [{ id: 'n1', name: 'Annual gala', date: iso(-6), start: '18:00', end: '22:00', venue: 'Taj West End', crew: ['vik'], wrap: { cards: 3, backedUp: true, editor: 'meera' } }],
  },
  {
    id: 'aarav',
    client: 'Aarav turns 1',
    type: 'Birthday',
    city: 'Bengaluru',
    status: 'inquiry',
    pricePaise: 25_000_00,
    paidPaise: 0,
    clientContact: { name: 'Divya', role: 'Mother', phone: '+91 99450 24601' },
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

// What the sample studio spent and paid, so the money screens have something to show.
const riya = bookings.find((b) => b.id === 'riya')!;
riya.expenses = [
  { id: 'e1', category: 'travel', label: 'Cab to Leela Palace', amountPaise: 1_800_00, spent: iso(-2) },
  { id: 'e2', category: 'equipment', label: '70-200mm lens rent', amountPaise: 3_500_00, spent: iso(-1) },
  { id: 'e3', category: 'food', label: 'Crew dinner', amountPaise: 1_200_00, spent: iso(-1) },
];
riya.crewFees = { kiran: 18_000_00, vik: 15_000_00 };
const meeraRohan = bookings.find((b) => b.id === 'meera-rohan')!;
meeraRohan.expenses = [{ id: 'e4', category: 'printing', label: 'Album printing', amountPaise: 9_000_00, spent: iso(-6) }];
meeraRohan.crewFees = { kiran: 8_000_00, meera: 12_000_00 };

export const crewPayments: CrewPayment[] = [
  { id: 'cp1', member: 'kiran', booking: 'riya', amountPaise: 10_000_00, paidOn: iso(-3), method: 'UPI' },
  { id: 'cp2', member: 'kiran', booking: 'meera-rohan', amountPaise: 8_000_00, paidOn: iso(-12), method: 'UPI' },
  { id: 'cp3', member: 'meera', booking: 'meera-rohan', amountPaise: 6_000_00, paidOn: iso(-5), method: 'Cash' },
  { id: 'cp4', member: 'vik', amountPaise: 2_000_00, paidOn: iso(-8), method: 'Cash', note: 'Advance' },
];

export const booking = (id: string) => bookings.find((b) => b.id === id);
export const findFunction = (fnId: string) => {
  for (const b of bookings) {
    const fn = b.functions.find((f) => f.id === fnId);
    if (fn) return { booking: b, fn };
  }
  return undefined;
};

/** Package templates: a new booking fills price, split and deliverables from one. */
export type Package = { id: string; name: string; pricePaise: number; summary: string; split: { label: string; pct: number }[]; includes: string[] };
export const packages: Package[] = [
  {
    id: 'wed-full',
    name: 'Wedding · Full',
    pricePaise: 4_50_000_00,
    summary: '3 functions · 2 photo, 1 video',
    split: [
      { label: 'Advance', pct: 33 },
      { label: 'Wedding day', pct: 45 },
      { label: 'Delivery', pct: 22 },
    ],
    includes: ['500 edited photos', '40-spread album', '4 min film'],
  },
  {
    id: 'wed-day',
    name: 'Wedding · Day only',
    pricePaise: 1_80_000_00,
    summary: '1 function · 2 photo',
    split: [
      { label: 'Advance', pct: 50 },
      { label: 'Delivery', pct: 50 },
    ],
    includes: ['300 edited photos', 'Online gallery'],
  },
  {
    id: 'prewed',
    name: 'Pre-wedding',
    pricePaise: 90_000_00,
    summary: '1 session · 1 photo, 1 video',
    split: [
      { label: 'Advance', pct: 50 },
      { label: 'Delivery', pct: 50 },
    ],
    includes: ['60 edited photos', '1 min reel'],
  },
  {
    id: 'portraits',
    name: 'Portraits · 2 hours',
    pricePaise: 30_000_00,
    summary: 'Family, maternity, birthday',
    split: [{ label: 'Full on booking', pct: 100 }],
    includes: ['40 edited photos'],
  },
];

/** Money collected per month, oldest first, for the Revenue chart. */
export const collectedByMonth: { month: string; paise: number }[] = [
  { month: 'Jul', paise: 2_10_000_00 },
  { month: 'Aug', paise: 1_40_000_00 },
  { month: 'Sep', paise: 3_20_000_00 },
  { month: 'Oct', paise: 4_60_000_00 },
  { month: 'Nov', paise: 3_80_000_00 },
];

/** People who used an invite code and are waiting for the owner. */
export type JoinRequest = { id: string; name: string; role: Role; requestedOn: string };
export const joinRequests: JoinRequest[] = [{ id: 'jr1', name: 'Rahul Nair', role: 'editor', requestedOn: iso(0) }];

/** What the team did. Newest first. */
export type ActivityKind = 'shot' | 'editing' | 'delivered' | 'payment' | 'shotlist' | 'reminder' | 'booking';
export type Activity = {
  id: string;
  at: string; // local date-time, YYYY-MM-DDTHH:MM
  kind: ActivityKind;
  actor?: string; // member id; none for system reminders
  text: string; // follows the actor's name
  unread: boolean;
};

const at = (offset: number, hhmm: string) => `${iso(offset)}T${hhmm}`;

export const activity: Activity[] = [
  { id: 'a1', at: at(0, '12:40'), kind: 'shot', actor: 'kiran', text: 'marked Riya & Arjun · Haldi as shot', unread: true },
  { id: 'a2', at: at(0, '12:35'), kind: 'shotlist', actor: 'kiran', text: 'ticked 8 of 8 shots on the Haldi list', unread: true },
  { id: 'a3', at: at(0, '10:05'), kind: 'editing', actor: 'meera', text: 'started editing Meera & Rohan · Album', unread: true },
  { id: 'a4', at: at(-1, '20:00'), kind: 'reminder', text: 'Riya & Arjun · Haldi and Sangeet are tomorrow', unread: false },
  { id: 'a5', at: at(-1, '16:20'), kind: 'delivered', actor: 'meera', text: 'delivered the Zoya & Kabir gallery', unread: false },
  { id: 'a6', at: at(-1, '11:00'), kind: 'payment', actor: 'asha', text: 'recorded ₹40,000 from Kapoor family', unread: false },
  { id: 'a7', at: at(-3, '18:45'), kind: 'booking', actor: 'asha', text: 'booked Priya Menon · Maternity', unread: false },
  { id: 'a8', at: at(-6, '22:30'), kind: 'shot', actor: 'vik', text: 'marked Northwind Labs · Annual gala as shot', unread: false },
];
