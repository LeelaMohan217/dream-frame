import { Linking, Platform } from 'react-native';

import { whatsappUrl } from '@/lib/whatsapp';

export { whatsappUrl };

export const call = (phone: string) => Linking.openURL(`tel:${phone.replace(/\s/g, '')}`);
export const whatsapp = (phone: string, text?: string) => Linking.openURL(whatsappUrl(phone, text));

export function directions(place: string) {
  const q = encodeURIComponent(place);
  return Linking.openURL(Platform.OS === 'ios' ? `maps://?q=${q}` : `https://www.google.com/maps/search/?api=1&query=${q}`);
}

/** WhatsApp with a message and no recipient: the person picks the chat. */
export const whatsappShare = (text: string) => Linking.openURL(`https://wa.me/?text=${encodeURIComponent(text)}`);
