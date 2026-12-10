"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Logo } from "./logo";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const isSignup = mode === "signup";

  async function onSubmit(formData: FormData) {
    setPending(true);
    setError(null);
    const email = String(formData.get("email"));
    const password = String(formData.get("password"));
    const { error } = isSignup
      ? await authClient.signUp.email({ email, password, name: String(formData.get("name")) })
      : await authClient.signIn.email({ email, password });
    setPending(false);
    if (error) {
      setError(
        error.status === 429
          ? "Trop de tentatives, réessaie dans une minute."
          : isSignup
            ? (error.message ?? "Impossible de créer le compte.")
            : "Email ou mot de passe incorrect.",
      );
      return;
    }
    router.push("/app");
    router.refresh();
  }

  const input = "w-full rounded-xl border-2 border-violet-100 bg-white px-4 py-3 outline-none focus:border-violet-500";

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <form action={onSubmit} className="animate-pop w-full max-w-sm space-y-4 rounded-3xl bg-white p-8 shadow-xl shadow-violet-100">
        <div className="text-center">
          <Logo size="text-3xl" />
          <p className="mt-2 text-slate-500">{isSignup ? "Bienvenue ! 👋" : "Content de te revoir 😊"}</p>
        </div>
        {isSignup && <input name="name" placeholder="Ton prénom" required className={input} />}
        <input name="email" type="email" placeholder="Email" required autoComplete="email" className={input} />
        <input
          name="password"
          type="password"
          placeholder={isSignup ? "Mot de passe (10 caractères min.)" : "Mot de passe"}
          minLength={isSignup ? 10 : undefined}
          required
          autoComplete={isSignup ? "new-password" : "current-password"}
          className={input}
        />
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}
        <button disabled={pending} className="w-full rounded-xl bg-violet-600 py-3 font-bold text-white transition hover:bg-violet-700 disabled:opacity-50">
          {pending ? "…" : isSignup ? "C'est parti 🚀" : "Entrer"}
        </button>
        <p className="text-center text-sm text-slate-500">
          {isSignup ? (
            <>Déjà un compte ? <Link href="/login" className="font-bold text-violet-600">Connexion</Link></>
          ) : (
            <>Pas encore de compte ? <Link href="/signup" className="font-bold text-violet-600">Inscription</Link></>
          )}
        </p>
      </form>
    </main>
  );
}
