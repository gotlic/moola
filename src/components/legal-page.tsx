import { Logo } from "./logo";

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 p-6 sm:p-10">
      <Logo />
      <h1 className="text-3xl font-black">{title}</h1>
      <div className="space-y-4 leading-relaxed text-slate-700 [&_h2]:mt-6 [&_h2]:text-xl [&_h2]:font-black [&_h2]:text-slate-900">
        {children}
      </div>
    </main>
  );
}
