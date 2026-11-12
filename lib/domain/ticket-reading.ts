import { z } from "zod";

/**
 * What the vision model (or its mock) reads off a ticket image. Every field the model may not
 * find is nullable: a missing value is "unknown", never a guess. Validated with Zod at the
 * boundary because it comes from an external system.
 */
export const TicketReadingSchema = z.object({
  /** False when the image is not a ticket at all (a selfie, a flyer, a bank transfer receipt). */
  isTicket: z.boolean(),
  eventName: z.string().max(200).nullable(),
  /** Calendar date printed on the ticket, YYYY-MM-DD. */
  eventDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  venue: z.string().max(200).nullable(),
  ticketType: z.string().max(120).nullable(),
  holderName: z.string().max(120).nullable(),
  /** Face value printed on the ticket, CLP integer, if any. */
  price: z.number().int().nonnegative().nullable(),
  /** Ticketing company shown on the ticket (Passline, PuntoTicket, Ticketmaster…), if any. */
  issuer: z.string().max(80).nullable(),
  /**
   * Concrete signs of manipulation, each a short sentence in Spanish
   * ("el texto de la fecha usa otra tipografía", "el QR tiene un borde pegado encima").
   */
  editSignals: z.array(z.string().max(200)).max(10),
  /** 0..1, how sure the model is about the fields above. */
  confidence: z.number().min(0).max(1),
});

export type TicketReading = z.infer<typeof TicketReadingSchema>;
