"use client";

export type Cat = { id: string; name: string; icon: string; color: string; kind: "expense" | "income" };

export function CategoryGrid({
  categories,
  onPick,
  highlight,
  disabled,
  showShortcuts,
  wide,
}: {
  categories: Cat[];
  onPick: (c: Cat) => void;
  highlight?: string | null;
  disabled?: boolean;
  showShortcuts?: boolean;
  wide?: boolean;
}) {
  return (
    <div className={`grid grid-cols-3 gap-2 sm:grid-cols-4 ${wide ? "xl:grid-cols-5" : ""}`}>
      {categories.map((c, i) => (
        <button
          key={c.id}
          disabled={disabled}
          onClick={() => onPick(c)}
          className={`relative flex flex-col items-center gap-1 rounded-2xl p-2 transition hover:-translate-y-0.5 hover:shadow-md active:scale-95 disabled:opacity-50 ${highlight === c.id ? "ring-2 ring-violet-500" : ""}`}
          style={{ backgroundColor: `${c.color}1f` }}
        >
          {showShortcuts && i < 9 && (
            <kbd className="absolute left-1.5 top-1 hidden text-[10px] font-bold text-slate-400 sm:block">{i + 1}</kbd>
          )}
          <span className="flex h-10 w-10 items-center justify-center rounded-xl text-2xl" style={{ backgroundColor: c.color }}>
            {c.icon}
          </span>
          <span className="text-center text-xs font-bold leading-tight">{c.name}</span>
        </button>
      ))}
    </div>
  );
}
