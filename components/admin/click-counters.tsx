import { shortDate, timeOf } from "@/lib/format";

export interface ClickTotal {
  button: string;
  clicks: number;
  people: number;
  today: number;
  people_today: number;
  movil: number;
  escritorio: number;
  last_at: string | null;
}

export interface ClickDay {
  day: string;
  button: string;
  clicks: number;
  people: number;
}

/** The two buttons of the featured event, in the order they appear on the home page. */
const BUTTONS: { key: string; label: string; hint: string }[] = [
  { key: "marejada-compra-segura", label: "Compra segura", hint: "con comisión" },
  { key: "marejada-segura-si", label: "«Sí, la compraría»", hint: "después de ver el total con comisión" },
  { key: "marejada-vender", label: "Vender", hint: "publicar una entrada" },
];

const n = (v: number) => v.toLocaleString("es-CL");

/** Admin → how many people tapped "Comprar" and "Vender" of the featured event, in total and per day. */
export function ClickCounters({ totals, daily }: { totals: ClickTotal[]; daily: ClickDay[] }) {
  const byKey = new Map(totals.map((t) => [t.button, t]));
  const days = [...new Set(daily.map((d) => d.day))].sort().reverse().slice(0, 14);
  const cell = (day: string, key: string) => daily.find((d) => d.day === day && d.button === key);
  const max = Math.max(1, ...daily.filter((d) => BUTTONS.some((b) => b.key === d.button)).map((d) => d.people));

  return (
    <section aria-labelledby="contadores">
      <h2 id="contadores" className="display text-2xl text-ultramar sm:text-3xl">
        Botones de Marejada
      </h2>
      <p className="mt-1 text-sm font-semibold text-tinta">Prueba terminada: Marejada salió del sitio el 7 de diciembre. Los números quedan como registro.</p>
      <p className="mt-1 text-sm text-tinta-suave">
        Cuántas personas tocaron Compra segura (con comisión), cuántas de ellas confirmaron «Sí, la compraría» después de ver el total, y cuántas quieren vender. «Personas» cuenta cada teléfono o computador una vez; los toques seguidos del mismo botón cuentan como uno.
      </p>
      <dl className="mt-4 grid gap-3 sm:grid-cols-2">
        {BUTTONS.map((b) => {
          const t = byKey.get(b.key);
          return (
            <div key={b.key} className="rounded-control bg-blanco p-5">
              <dt className="text-sm font-bold uppercase tracking-[0.08em] text-tinta-suave">
                {b.label} <span className="font-semibold normal-case tracking-normal">· {b.hint}</span>
              </dt>
              <dd className="mt-1 flex items-baseline gap-2">
                <span className="display-condensada text-5xl text-ultramar">{n(t?.people ?? 0)}</span>
                <span className="text-tinta-suave">{(t?.people ?? 0) === 1 ? "persona" : "personas"}</span>
              </dd>
              <dd className="mt-2 grid grid-cols-3 gap-2 text-sm">
                <span>
                  <span className="block font-bold">{n(t?.clicks ?? 0)}</span>
                  <span className="text-tinta-suave">toques</span>
                </span>
                <span>
                  <span className="block font-bold">{n(t?.people_today ?? 0)}</span>
                  <span className="text-tinta-suave">personas hoy</span>
                </span>
                <span>
                  <span className="block font-bold">{t && t.clicks > 0 ? `${Math.round((t.movil * 100) / t.clicks)}%` : "—"}</span>
                  <span className="text-tinta-suave">desde celular</span>
                </span>
              </dd>
              {t?.last_at && (
                <dd className="mt-2 text-xs text-tinta-suave">
                  Último toque: <span className="first-letter:uppercase">{shortDate(t.last_at)}</span>, {timeOf(t.last_at)} h
                </dd>
              )}
            </div>
          );
        })}
      </dl>

      {days.length > 0 ? (
        <div className="mt-3 rounded-control bg-blanco p-5">
          <h3 className="font-bold">Personas por día</h3>
          <div className="carril overflow-x-auto">
          <table className="mt-3 w-full min-w-[26rem] text-left text-sm">
            <caption className="sr-only">Personas que tocaron cada botón, por día, últimos 14 días</caption>
            <thead className="text-tinta-suave">
              <tr>
                <th scope="col" className="py-1.5 pr-3 font-semibold">Día</th>
                {BUTTONS.map((b) => (
                  <th key={b.key} scope="col" className="py-1.5 pr-3 font-semibold">
                    {b.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-linea border-t border-linea">
              {days.map((day) => (
                <tr key={day}>
                  <th scope="row" className="py-2 pr-3 font-semibold first-letter:uppercase">
                    {shortDate(`${day}T12:00:00-03:00`)}
                  </th>
                  {BUTTONS.map((b, i) => {
                    const c = cell(day, b.key);
                    return (
                      <td key={b.key} className="py-2 pr-3">
                        <span className="flex items-center gap-2">
                          <span aria-hidden="true" className={`h-2.5 rounded-full ${["bg-ultramar", "bg-verde", "bg-rosa"][i]}`} style={{ width: `${Math.max(4, ((c?.people ?? 0) / max) * 100)}%`, maxWidth: "8rem" }} />
                          <span className="font-bold">{n(c?.people ?? 0)}</span>
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      ) : (
        <p className="mt-3 rounded-control bg-blanco p-5 text-sm">Todavía nadie toca los botones. Los números aparecen aquí apenas alguien lo haga.</p>
      )}
    </section>
  );
}
