import Link from "next/link";
import { Logo } from "@/components/logo";
import { LogoutButton } from "@/components/logout-button";
import { countAlerts } from "@/data/alerts";
import { countReminders } from "@/data/reminders";
import { countToSort } from "@/data/brain";
import { requireUser } from "@/lib/session";

const NAV = [
  { href: "/app/trier", label: "À trier", icon: "📥", badge: true },
  { href: "/app/lignes", label: "Lignes", icon: "🧾", alerts: true },
  { href: "/app/comptes", label: "Comptes", icon: "🏦" },
  { href: "/app/categories", label: "Catégories", icon: "🗂️" },
  { href: "/app/tiers", label: "Tiers", icon: "🏪" },
  { href: "/app/regles", label: "Règles", icon: "⚙️" },
];

export default async function AppLayout({ children }: LayoutProps<"/app">) {
  const user = await requireUser();
  const [toSort, alertCount, reminders] = await Promise.all([countToSort(user.id), countAlerts(user.id), countReminders(user.id)]);
  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-40 border-b border-violet-100 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3">
          <Logo />
          <nav className="flex items-center gap-0.5 overflow-x-auto">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} title={n.label} className="relative shrink-0 rounded-full px-2.5 py-2 font-bold text-slate-600 transition hover:bg-violet-100 hover:text-violet-700">
                <span className="md:mr-1">{n.icon}</span>
                <span className="hidden md:inline">{n.label}</span>
                {"alerts" in n && alertCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-black text-white" title="Lignes à vérifier">
                    ⚠️
                  </span>
                )}
                {"alerts" in n && alertCount === 0 && reminders.late > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-black text-white" title="Rappels à faire">
                    🔔
                  </span>
                )}
                {"badge" in n && toSort > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-fuchsia-500 px-1 text-[10px] font-black text-white">
                    {toSort > 99 ? "99+" : toSort}
                  </span>
                )}
              </Link>
            ))}
            <LogoutButton />
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>
    </div>
  );
}
