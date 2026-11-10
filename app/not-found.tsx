import Link from "next/link";

export default function NotFound() {
  return (
    <div className="noche">
      <div className="mx-auto max-w-xl px-4 py-20">
        <h1 className="display text-4xl">Esta página no existe</h1>
        <p className="mt-4 text-bruma">Puede que el evento ya haya pasado o que el enlace esté incompleto.</p>
        <Link href="/buscar" className="mt-6 inline-flex h-12 items-center rounded-control bg-rosa px-5 font-bold text-ultramar">
          Buscar eventos
        </Link>
      </div>
    </div>
  );
}
