import type { Metadata } from "next";
import Link from "next/link";
import { SupportChat } from "@/components/support-chat";
import { FAQS, type Faq } from "@/lib/domain/support";

export const metadata: Metadata = {
  title: "Ayuda",
  description: "Cómo comprar y vender entradas en Revent, qué pasa con tu plata, la tarifa, la Gala Comercial UC y qué hacer si algo falla.",
};

const GROUPS: Faq["group"][] = ["Comprar", "Pago y garantía", "Vender", "Gala Comercial UC", "Tu cuenta"];

export default function HelpPage() {
  // FAQ rich results: the same questions and answers that are visible on the page.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
  };
  return (
    <div className="calma">
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="display text-[2rem] text-ultramar sm:text-5xl">Ayuda</h1>
        <p className="mt-3 text-tinta-suave">Lo que más nos preguntan, y un asistente para lo demás.</p>

        <div className="mt-8">
          <SupportChat />
        </div>

        {GROUPS.map((group, i) => (
          <section key={group} className="mt-10" aria-labelledby={`ayuda-grupo-${i}`}>
            <h2 id={`ayuda-grupo-${i}`} className="display text-2xl text-ultramar">
              {group}
            </h2>
            <div className="mt-3 divide-y divide-linea rounded-control bg-blanco">
              {FAQS.filter((f) => f.group === group).map((f) => (
                <details key={f.id} id={f.id} className="group scroll-mt-24 px-5">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 font-bold [&::-webkit-details-marker]:hidden">
                    {f.question}
                    <svg aria-hidden="true" className="shrink-0 text-ultramar transition-transform group-open:rotate-180" width="16" height="16" viewBox="0 0 16 16" fill="none">
                      <path d="m3 6 5 5 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </summary>
                  <div className="pb-4">
                    <p className="text-tinta-suave">{f.answer}</p>
                    {f.link && (
                      <Link href={f.link.href} className="mt-2 inline-flex min-h-11 items-center font-semibold text-ultramar underline underline-offset-4">
                        {f.link.label}
                      </Link>
                    )}
                  </div>
                </details>
              ))}
            </div>
          </section>
        ))}

        <section className="mt-10 rounded-control bg-blanco p-5" aria-labelledby="ayuda-problema">
          <h2 id="ayuda-problema" className="text-lg font-bold">
            ¿Un problema con una compra?
          </h2>
          <p className="mt-1 text-tinta-suave">Repórtalo desde la misma entrada: tu plata queda retenida y lo revisa una persona del equipo.</p>
          <Link href="/mis-entradas" className="mt-3 inline-grid h-12 place-items-center rounded-control bg-ultramar px-5 font-bold text-blanco">
            Ir a Mis entradas
          </Link>
        </section>
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </div>
  );
}
