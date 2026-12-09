/** Pure WhatsApp helpers (no React Native), so they can be unit tested. */

/** Digits only, with India's 91 in front when a 10-digit number is given. */
export function waNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length === 10 ? `91${digits}` : digits;
}

/** wa.me link: opens WhatsApp with the chat and the message ready to send. */
export const whatsappUrl = (phone: string, text?: string) =>
  `https://wa.me/${waNumber(phone)}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

export type ReminderTone = 'friendly' | 'today' | 'overdue';

/** The payment reminder, in the tone that fits how late it is. */
export function reminderText(o: { name: string; amount: string; due: string; tone: ReminderTone; what: string; upi: string; from: string }): string {
  const opening =
    o.tone === 'overdue'
      ? `Hi ${o.name}, the payment of ${o.amount} for ${o.what} was due on ${o.due} and is still pending.`
      : o.tone === 'today'
        ? `Hi ${o.name}, a reminder that the payment of ${o.amount} for ${o.what} is due today.`
        : `Hi ${o.name}, a gentle reminder that the payment of ${o.amount} for ${o.what} is due on ${o.due}.`;
  return `${opening}\n\nUPI: ${o.upi}\n\nThank you, ${o.from}`;
}
