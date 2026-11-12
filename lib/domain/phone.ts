/**
 * Chilean mobile numbers. Accepts the ways people actually type them
 * ("9 1234 5678", "+56 9 1234-5678", "(+56) 912345678", "56912345678")
 * and returns the E.164 form "+569XXXXXXXX", or null when it is not a Chilean mobile.
 */
export function normalizeChileanMobile(input: string): string | null {
  const compact = input.replace(/[\s\-().]/g, "");
  const m = /^(?:\+?56)?(9\d{8})$/.exec(compact);
  return m ? `+56${m[1]}` : null;
}

/** "+56912345678" → "+56 9 1234 5678" */
export function formatChileanMobile(e164: string): string {
  const m = /^\+56(9)(\d{4})(\d{4})$/.exec(e164);
  return m ? `+56 ${m[1]} ${m[2]} ${m[3]}` : e164;
}
