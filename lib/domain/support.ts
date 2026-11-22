/**
 * Help centre content and the offline answer finder. The same entries feed the /ayuda page, the
 * assistant without AI (AI_MODE=mock) and, as its only source of truth, the assistant with AI.
 * Keep every answer true to what the site does today: payments are still a test and nothing is
 * charged; only Marejada is a real event.
 */
import { normalize } from "@/lib/domain/search";

export interface Faq {
  id: string;
  group: "Comprar" | "Vender" | "Pago y garantía" | "Marejada" | "Tu cuenta";
  question: string;
  answer: string;
  /** Words (without accents) that point to this entry. */
  keywords: string[];
  /** Where to send the person, if a page solves it. */
  link?: { href: string; label: string };
}

export const FAQS: Faq[] = [
  {
    id: "como-comprar",
    group: "Comprar",
    question: "¿Cómo compro una entrada?",
    answer:
      "Entra al evento, elige una entrada y toca Comprar. Siempre ves el total final antes de pagar: el precio de la entrada más la tarifa de servicio, sin cargos después. Necesitas una cuenta, que se crea con tu correo en un minuto.",
    keywords: ["comprar", "compro", "como compro", "quiero comprar"],
    link: { href: "/buscar", label: "Buscar eventos" },
  },
  {
    id: "ofertas",
    group: "Comprar",
    question: "¿Puedo ofrecer menos que el precio publicado?",
    answer:
      "Sí. En cada entrada puedes tocar Ofrecer y escribir tu monto (desde el 30% del precio). El vendedor tiene 2 horas para aceptar, rechazar o proponerte otro monto. Si acepta, tienes 15 minutos para pagar; después la entrada vuelve a estar a la venta. Ves tus ofertas en Mi perfil.",
    keywords: ["oferta", "ofertar", "ofrecer", "rebaja", "descuento", "negociar", "contraoferta", "mas barato", "regatear"],
    link: { href: "/mi-perfil#ofertas", label: "Ver mis ofertas" },
  },
  {
    id: "lista-espera",
    group: "Comprar",
    question: "No hay entradas para el evento que quiero. ¿Qué hago?",
    answer:
      "En la página del evento toca «Avísame cuando haya entradas». Puedes poner un precio máximo. Apenas alguien publique una, te avisamos en Mi perfil y, con cuenta real, también a tu correo.",
    keywords: ["no hay", "agotado", "agotadas", "lista de espera", "avisame", "avisar", "alerta", "sin entradas"],
  },
  {
    id: "entrada-falsa",
    group: "Comprar",
    question: "¿Cómo sé que la entrada no es falsa o repetida?",
    answer:
      "Cada entrada se revisa antes de publicarse: leemos su código, comprobamos que no esté publicada dos veces y que corresponda al evento, y las dudosas las revisa una persona. Además tu pago queda retenido: si la entrada no te sirve para entrar, lo reportas en Mis entradas y te devolvemos el total.",
    keywords: ["falsa", "falso", "estafa", "duplicada", "repetida", "verificada", "verificacion", "segura", "seguro", "confiar", "confianza"],
  },
  {
    id: "problema",
    group: "Pago y garantía",
    question: "Tengo un problema con mi compra. ¿Qué hago?",
    answer:
      "Abre Mis entradas y en esa entrada toca «Tengo un problema con esta entrada». Cuéntanos qué pasó. Tu plata queda retenida mientras lo revisamos: al vendedor no se le paga hasta que se resuelva, y si corresponde te devolvemos el total.",
    keywords: ["problema", "reclamo", "reclamar", "no me llego", "no funciona", "no pude entrar", "reembolso", "devolucion", "devolver", "disputa"],
    link: { href: "/mis-entradas", label: "Ir a Mis entradas" },
  },
  {
    id: "garantia",
    group: "Pago y garantía",
    question: "¿Qué pasa con mi plata después de pagar?",
    answer:
      "Queda retenida: el vendedor no recibe nada al pagar. Si el evento trabaja con Revent, la productora emite la entrada de nuevo a tu nombre y la anterior deja de servir. En los demás eventos el vendedor te la transfiere. El pago se libera al vendedor 24 horas después del evento, solo si no reportaste problemas.",
    keywords: ["plata", "dinero", "retenido", "retenida", "garantia", "protegido", "protegida", "cuando le pagan", "escrow"],
  },
  {
    id: "tarifa",
    group: "Pago y garantía",
    question: "¿Cuánto cobra Revent?",
    answer:
      "La tarifa de servicio es $2.990 o el 8% del precio de la entrada, lo que sea mayor. La paga quien compra y siempre está incluida en el total que ves desde el principio. Vender no tiene costo. En Marejada, por ejemplo, la entrada de $25.000 queda en $27.990 con la compra segura.",
    keywords: ["tarifa", "comision", "cobran", "cobra", "cuanto cuesta", "cargo", "cargos", "fee", "costo"],
  },
  {
    id: "pago-real",
    group: "Pago y garantía",
    question: "¿Ya se cobra dinero de verdad?",
    answer:
      "Todavía no. Los pagos dentro de Revent son de prueba: no se cobra ni se transfiere dinero real, y las entradas marcadas «Ejemplo» son de demostración. El único evento real hoy es Marejada; su compra segura abre muy pronto y, por ahora, no se cobra nada.",
    keywords: ["de verdad", "real", "demo", "demostracion", "ejemplo", "prueba", "tarjeta", "mercado pago", "webpay", "medios de pago"],
  },
  {
    id: "como-vender",
    group: "Vender",
    question: "¿Cómo vendo mi entrada?",
    answer:
      "Toca Vender, elige el evento y el tipo de entrada, di cuánto pagaste y a cuánto la vendes, y sube el PDF o una captura. La verificamos en segundos y queda publicada. Te avisamos cuando alguien oferte o la compre.",
    keywords: ["vender", "vendo", "publicar", "publico", "subir", "revender"],
    link: { href: "/vender", label: "Publicar una entrada" },
  },
  {
    id: "tope",
    group: "Vender",
    question: "¿Por qué no puedo poner el precio que quiero?",
    answer:
      "Cada evento tiene un tope de reventa: lo que pagaste más un porcentaje que define la productora (10% si no dice otra cosa). En fútbol profesional el máximo es el precio oficial, por la Ley 19.327. El formulario te muestra tu máximo antes de publicar.",
    keywords: ["tope", "maximo", "precio maximo", "precio que quiero", "poner el precio", "subir el precio", "sobreprecio", "mas caro", "limite", "ley 19327", "futbol"],
  },
  {
    id: "cuando-cobro",
    group: "Vender",
    question: "¿Cuándo recibo mi plata si vendo?",
    answer:
      "El pago del comprador queda retenido y se te libera 24 horas después del evento si el comprador no reportó problemas. Lo ves en Mi perfil, en Mis ventas y en la Billetera. Mientras los pagos sean de prueba no se transfiere dinero real.",
    keywords: ["cuando cobro", "cobro", "cobrar", "me pagan", "recibo", "liberan", "billetera", "transferir a mi banco"],
    link: { href: "/mi-perfil#billetera", label: "Ver mi billetera" },
  },
  {
    id: "marejada",
    group: "Marejada",
    question: "¿Cómo compro o vendo una entrada para Marejada?",
    answer:
      "Marejada es la fiesta del 5 de diciembre en Aguas Claras 651, evento oficial con compra segura: $27.990 en total (entrada $25.000 + comisión $2.990). Te conectamos con quien vende, tu plata queda retenida hasta que entras y si la entrada no funciona te devolvemos el 100%. La compra segura abre muy pronto: hoy todavía no se cobra nada. Para vender tu entrada, toca «Vender mi entrada» en la portada.",
    keywords: ["marejada", "para marejada", "aguas claras", "la fiesta", "fiesta", "compro o vendo", "traspasar", "traspaso", "whatsapp", "trato directo", "transferencia", "reservar", "reserva"],
    link: { href: "/evento/marejada-aguas-claras", label: "Ver Marejada" },
  },
  {
    id: "cuenta",
    group: "Tu cuenta",
    question: "¿Cómo creo mi cuenta o entro?",
    answer:
      "Con tu correo: te mandamos un código y lo escribes en el sitio. No hay contraseña. Si abriste Revent desde Instagram, TikTok o Gmail y no te deja entrar, ábrelo en Safari o Chrome.",
    keywords: ["cuenta", "entrar", "ingresar", "codigo", "login", "registrar", "registro", "contrasena", "no me llega el codigo", "correo"],
    link: { href: "/entrar", label: "Entrar" },
  },
  {
    id: "datos",
    group: "Tu cuenta",
    question: "¿Quién ve mis datos?",
    answer:
      "Otros usuarios solo ven tu nombre. Tu correo y tu teléfono nunca se muestran; en el chat de una compra ocultamos los datos de contacto. La única excepción es un trato directo, donde tú aceptas compartir tu celular con la otra persona para coordinar por WhatsApp.",
    keywords: ["datos", "privacidad", "telefono", "celular", "mi numero", "quien ve", "personales"],
  },
  {
    id: "productoras",
    group: "Tu cuenta",
    question: "Soy de una productora. ¿Qué gano con Revent?",
    answer:
      "Un panel donde fijas el tope de reventa de tus eventos, ves cuántas entradas se revenden y a qué precio, sabes quién tiene cada entrada antes de abrir puertas y cuánta gente quedó esperando. Hay un panel de ejemplo que puedes mirar sin cuenta.",
    keywords: ["productora", "organizador", "organizo", "evento propio", "panel", "trazabilidad", "ticketera"],
    link: { href: "/organizador", label: "Ver el panel para productoras" },
  },
];

export const SUPPORT_FALLBACK =
  "No tengo una respuesta segura para eso. Revisa las preguntas frecuentes de esta página y, si es un problema con una compra, repórtalo desde Mis entradas: ahí lo ve una persona del equipo.";

/** Best matching entry for a free-text question, or null when nothing matches well enough. */
export function findFaq(question: string): Faq | null {
  const q = ` ${normalize(question).replace(/[^a-z0-9ñ ]+/g, " ").replace(/\s+/g, " ")} `;
  let best: { faq: Faq; score: number } | null = null;
  for (const faq of FAQS) {
    let score = 0;
    for (const k of faq.keywords) {
      // Longer phrases are stronger evidence than a single common word.
      if (q.includes(` ${k} `) || (k.length >= 6 && q.includes(k))) score += k.includes(" ") ? 3 : k.length >= 6 ? 2 : 1;
    }
    if (score > 0 && (!best || score > best.score)) best = { faq, score };
  }
  return best ? best.faq : null;
}

export interface SupportReply {
  text: string;
  link?: { href: string; label: string };
  /** "faq": answered from the help entries. "ia": written by the assistant. "nada": no answer found. */
  source: "faq" | "ia" | "nada";
}

export function answerFromFaq(question: string): SupportReply {
  const faq = findFaq(question);
  return faq ? { text: faq.answer, link: faq.link, source: "faq" } : { text: SUPPORT_FALLBACK, link: { href: "/mis-entradas", label: "Ir a Mis entradas" }, source: "nada" };
}
