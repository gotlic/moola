import Link from "next/link";
import { Logo } from "@/components/logo";
import { LogoutButton } from "@/components/logout-button";
import { requireUser } from "@/lib/session";

const NAV = [
  { href: "/app", label: "Accueil", icon: "🏡" },
  { href: "/app/lignes", label: "Lignes", icon: "🧾" },
  { href: "/app/comptes", label: "Comptes", icon: "🏦" },
  { href: "/app/categories", label: "Catégories", icon: "🗂️" },
];

export default async function AppLayout({ children }: LayoutProps<"/app">) {
  const user = await requireUser();
  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-40 border-b border-violet-100 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Logo />
          <nav className="flex items-center gap-1">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="rounded-full px-3 py-2 font-bold text-slate-600 transition hover:bg-violet-100 hover:text-violet-700">
                <span className="mr-1">{n.icon}</span>
                <span className="hidden sm:inline">{n.label}</span>
              </Link>
            ))}
            <span className="ml-2 hidden text-sm text-slate-400 md:inline">{user.name}</span>
            <LogoutButton />
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 p-4 sm:p-6">{children}</main>
    </div>
  );
}
