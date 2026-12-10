import { headers } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import * as data from "@/data/banking";
import { auth } from "@/lib/auth";
import { getProvider } from "@/lib/banking";

// Retour de la banque après que l'utilisateur a donné son accord.
export async function GET(req: NextRequest) {
  const back = (q: string) => NextResponse.redirect(new URL(`/app/comptes?${q}`, req.url));
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.redirect(new URL("/login", req.url));

  const state = req.nextUrl.searchParams.get("state");
  const code = req.nextUrl.searchParams.get("code");
  const provider = getProvider();
  if (!state || !provider) return back("bank=error");

  // Le state doit correspondre à une demande lancée par CET utilisateur (protection CSRF).
  const conn = await data.findPendingConnection(session.user.id, state);
  if (!conn) return back("bank=error");
  if (!code) {
    await data.failConnection(session.user.id, conn.id, req.nextUrl.searchParams.get("error") ?? "Autorisation refusée");
    return back("bank=cancelled");
  }

  try {
    const s = await provider.completeAuth(code);
    await data.activateConnection(session.user.id, conn.id, s.sessionId, s.validUntil, conn.bankName, s.accounts);
    // Logo officiel tout de suite, sans attendre un passage sur la page Comptes.
    await provider.listBanks(conn.bankCountry).then((banks) => data.fillBankLogos(session.user.id, banks)).catch(() => {});
    const added = await data.syncUser(session.user.id, provider);
    return back(`bank=ok&added=${added}`);
  } catch (e) {
    await data.failConnection(session.user.id, conn.id, (e as Error).message);
    return back("bank=error");
  }
}
