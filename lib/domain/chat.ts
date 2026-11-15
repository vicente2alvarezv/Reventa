/**
 * Private chat between the buyer and the seller of an order (PLAN §6, H7): contact data is hidden
 * so the deal stays where the guarantee can protect it. Same rules as public.mask_contact() in
 * 0012_waitlist_reviews_chat_panels.sql; a unit test compares both.
 */
export const MASK = "•••";

const RULES: RegExp[] = [
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, // e-mail
  /(https?:\/\/|www\.|wa\.me\/|instagram\.com\/|t\.me\/)\S*/gi, // links
  /@[A-Za-z0-9_.]{3,}/g, // social handles
  /\+?\d(?:[\s().-]*\d){7,}/g, // phone numbers (8 digits or more)
];

export function maskContact(text: string): string {
  return RULES.reduce((t, rule) => t.replace(rule, MASK), text);
}

export const hasContact = (text: string) => maskContact(text) !== text;

export const MASK_NOTICE = "Ocultamos los datos de contacto: si el trato sale de Revent, la garantía no puede protegerte.";

export interface ChatMessage {
  id: string;
  mine: boolean;
  body: string;
  /** Contact data was hidden in this message. */
  masked: boolean;
  at: number;
}
