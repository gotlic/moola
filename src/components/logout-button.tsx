"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function LogoutButton() {
  const router = useRouter();
  return (
    <button
      onClick={async () => {
        await authClient.signOut();
        router.push("/login");
        router.refresh();
      }}
      className="rounded-full p-2 text-slate-500 transition hover:bg-violet-100 hover:text-violet-700"
      aria-label="Se déconnecter"
      title="Se déconnecter"
    >
      <LogOut className="h-5 w-5" />
    </button>
  );
}
