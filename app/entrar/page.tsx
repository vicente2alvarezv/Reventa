import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Entrar", robots: { index: false } };

export default function LoginPage() {
  return (
    <div className="calma">
      <div className="mx-auto max-w-md px-4 py-10 sm:py-14">
        <h1 className="display text-[2rem] text-ultramar sm:text-5xl">Entra a Revent</h1>
        <p className="mt-3 text-tinta-suave">Con tu correo y un código que te llega al instante. Sin contraseñas. Si es tu primera vez, la cuenta se crea sola.</p>
        <div className="mt-8">
          {/* Reads ?next= on the client: the page itself stays static. */}
          <Suspense fallback={<div className="h-48 rounded-control bg-blanco" aria-busy="true" />}>
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
