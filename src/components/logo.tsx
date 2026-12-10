import Link from "next/link";

export function Logo({ size = "text-2xl" }: { size?: string }) {
  return (
    <Link href="/" className={`${size} font-black tracking-tight inline-flex items-center gap-2`}>
      <span className="hover-wiggle inline-block">🤑</span>
      <span className="bg-gradient-to-r from-violet-600 to-fuchsia-500 bg-clip-text text-transparent">
        Moola
      </span>
    </Link>
  );
}
