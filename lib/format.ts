const TZ = "America/Santiago";

const fecha = new Intl.DateTimeFormat("es-CL", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });
const fechaLarga = new Intl.DateTimeFormat("es-CL", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ });
const hora = new Intl.DateTimeFormat("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ });
const mes = new Intl.DateTimeFormat("es-CL", { month: "long", year: "numeric", timeZone: TZ });
const diaNum = new Intl.DateTimeFormat("es-CL", { day: "numeric", timeZone: TZ });
const mesCorto = new Intl.DateTimeFormat("es-CL", { month: "short", timeZone: TZ });

const clean = (s: string) => s.replace(/\./g, "");

/** "sáb 12 dic" */
export const shortDate = (iso: string) => clean(fecha.format(new Date(iso)));
/** "sábado, 12 de diciembre de 2026" */
export const longDate = (iso: string) => fechaLarga.format(new Date(iso));
/** "21:00" */
export const timeOf = (iso: string) => hora.format(new Date(iso));
/** "diciembre de 2026" */
export const monthKey = (iso: string) => mes.format(new Date(iso));
export const dayNumber = (iso: string) => diaNum.format(new Date(iso));
export const monthShort = (iso: string) => clean(mesCorto.format(new Date(iso)));

export function memberSince(iso: string): string {
  return mes.format(new Date(iso));
}

export function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString("es-CL")} ${n === 1 ? one : many}`;
}

export const categoryLabel: Record<string, string> = {
  festival: "Festival",
  concierto: "Concierto",
  fiesta: "Fiesta",
  electronica: "Electrónica",
  comedia: "Comedia",
  clasica: "Música clásica",
  deporte: "Deportes",
};
