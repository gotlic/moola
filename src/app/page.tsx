import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { getOptionalUser } from "@/lib/session";

export default async function Home() {
  if (await getOptionalUser()) redirect("/app");

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 p-6 text-center">
      <Logo size="text-5xl" />
      <p className="max-w-md text-lg text-slate-600">
        Tes dépenses se rangent toutes seules. Toi, tu valides d&apos;un geste. 🎯
      </p>
      <div className="flex gap-3">
        <Link href="/signup" className="rounded-2xl bg-violet-600 px-6 py-3 font-bold text-white shadow-lg shadow-violet-200 transition hover:scale-105">
          Créer mon compte
        </Link>
        <Link href="/login" className="rounded-2xl bg-white px-6 py-3 font-bold text-violet-700 shadow transition hover:scale-105">
          Me connecter
        </Link>
      </div>
    </main>
  );
}
