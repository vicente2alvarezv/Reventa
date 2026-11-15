"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/admin", label: "Resumen" },
  { href: "/admin/disputas", label: "Reclamos" },
  { href: "/admin/revision", label: "Revisión de entradas" },
  { href: "/admin/productoras", label: "Productoras" },
];

export function AdminNav() {
  const pathname = usePathname() ?? "";
  return (
    <nav aria-label="Administración" className="border-b border-linea bg-blanco">
      <ul className="carril mx-auto flex max-w-4xl gap-1 overflow-x-auto px-4 sm:px-6">
        {ITEMS.map((item) => {
          const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-12 items-center whitespace-nowrap border-b-[3px] px-3 text-sm font-bold ${
                  active ? "border-ultramar text-ultramar" : "border-transparent text-tinta-suave hover:text-ultramar"
                }`}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
