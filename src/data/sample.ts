/**
 * The app's types, and the studio's data as this phone holds it. Every list
 * starts empty; src/data/remote.ts fills them from Supabase after sign-in and
 * empties them again on sign-out, so every screen reads the same arrays.
 * Money is integer paise, as in the database.
 */

export type Status = 'inquiry' | 'booked' | 'shot' | 'editing' | 'delivered' | 'cancelled';
export type Role = 'owner' | 'shooter' | 'editor';

export type Away = { from: string; to: string; reason: string };
/** `usesApp` is false for crew the owner added by hand: assigned and paid, but never signed in. */
export type Member = { id: string; name: string; role: Role; phone: string; joined: string; away: Away[]; usesApp: boolean };

export type Shot = { id: string; title: string; doneBy?: string; doneAt?: string /* HH:MM */ };
export type Moment = { time: string; title: string };
export type Contact = { name: string; role: string; phone: string };
/** Someone to reach about a booking. The main one is who Call and WhatsApp at the top reach. */
export type BookingContact = { id: string; name: string; phone: string; relation: string; main: boolean };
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
  /** Main contact first. */
  contacts?: BookingContact[];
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

/** The studio's own details, filled after sign-in. */
export const STUDIO = { id: '', name: '', owner: '', city: '', upi: '' };

export const team: Member[] = [];

/** People who have left the team; their names stay on past shoots and activity. */
export const former: { id: string; name: string }[] = [];

export const memberName = (id: string) => team.find((m) => m.id === id)?.name ?? former.find((m) => m.id === id)?.name ?? 'Former member';
export const member = (id: string) => team.find((m) => m.id === id);

export const bookings: Booking[] = [];

/** Owner only. Money handed to team members. */
export const crewPayments: CrewPayment[] = [];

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
export const packages: Package[] = [];

/** Money collected per month, oldest first, for the Revenue chart. */
export const collectedByMonth: { month: string; paise: number }[] = [];

/** People who used an invite code and are waiting for the owner. */
export type JoinRequest = { id: string; name: string; role: Role; requestedOn: string };
export const joinRequests: JoinRequest[] = [];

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

export const activity: Activity[] = [];
