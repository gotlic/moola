import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { normalize, searchableLabel } from "@/lib/brain/clean";

// « C'est quoi ? » : Claude cherche sur Internet à quel commerce correspond un libellé bancaire.
// Seuls le libellé nettoyé (sans date, numéro de carte ni nom du titulaire), le sens et le montant
// arrondi sortent de Moola. Rien d'autre : ni compte, ni IBAN, ni identité.

export type Identification = {
  found: boolean;
  name: string | null;
  what: string;
  categoryName: string | null;
  confidence: "high" | "medium" | "low";
  sources: { title: string; url: string }[];
};

export type IdentifyResult = { ok: true; result: Identification } | { ok: false; reason: "not_configured" | "error" };

const MODEL = "claude-opus-5-5";

const REPORT_TOOL: Anthropic.Beta.BetaTool = {
  name: "report_merchant",
  description: "Donne la réponse finale : quel commerce ou organisme se cache derrière le libellé bancaire.",
  strict: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["found", "name", "what", "categoryName", "confidence", "sources"],
    properties: {
      found: { type: "boolean", description: "true si tu as une piste sérieuse" },
      name: { type: ["string", "null"], description: "Nom propre du commerce, tel qu'on l'écrit (ex. « L'Atelier d'Amaya »)" },
      what: { type: "string", description: "Une phrase en français : ce que c'est et pourquoi tu le penses" },
      categoryName: { type: ["string", "null"], description: "Une catégorie EXACTEMENT parmi la liste donnée, ou null" },
      confidence: { type: "string", enum: ["high", "medium", "low"] },
      sources: {
        type: "array",
        description: "Une à trois pages qui appuient la réponse",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["title", "url"],
          properties: { title: { type: "string" }, url: { type: "string" } },
        },
      },
    },
  },
};

const SYSTEM = `Tu aides une personne en France à reconnaître les lignes de son relevé bancaire.
On te donne un libellé de paiement tel que la banque l'affiche, souvent abrégé ou tronqué
(ex. « L ATELIER D AMAY2 » pour « L'Atelier d'Amaya », chiffre final ajouté par le terminal de paiement).
Cherche sur le web le commerce, la marque ou l'organisme le plus probable, en tenant compte du montant.
Ne devine pas sans indice : si rien ne colle, dis-le (found=false).
Termine toujours en appelant report_merchant, une seule fois.`;

const cache = new Map<string, { at: number; result: Identification }>();
const TTL = 24 * 3600_000;

export function isIdentifyConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE || process.env.MOOLA_IDENTIFY === "on");
}

export async function identifyMerchant(rawLabel: string, amountCents: number, categoryNames: string[]): Promise<IdentifyResult> {
  if (!isIdentifyConfigured()) return { ok: false, reason: "not_configured" };
  const label = searchableLabel(rawLabel);
  const key = normalize(label);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return { ok: true, result: hit.result };

  const amount = Math.round(Math.abs(amountCents) / 100);
  const client = new Anthropic();
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: "user",
      content: `Libellé : « ${label} »\nSens : ${amountCents < 0 ? "paiement (débit)" : "rentrée d'argent (crédit)"} d'environ ${amount} €\nCatégories possibles : ${categoryNames.join(", ")}`,
    },
  ];

  try {
    for (let turn = 0; turn < 4; turn++) {
      const res = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low" },
        system: SYSTEM,
        tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 4, user_location: { type: "approximate", country: "FR" } }, REPORT_TOOL],
        tool_choice: { type: "auto" },
        messages,
      });
      const report = res.content.find((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use" && b.name === "report_merchant");
      if (report) {
        const r = report.input as Identification;
        const result: Identification = {
          found: Boolean(r.found),
          name: r.name?.trim() || null,
          what: String(r.what ?? ""),
          categoryName: r.categoryName && categoryNames.includes(r.categoryName) ? r.categoryName : null,
          confidence: ["high", "medium", "low"].includes(r.confidence) ? r.confidence : "low",
          sources: (Array.isArray(r.sources) ? r.sources : []).filter((s) => /^https:\/\//.test(s?.url ?? "")).slice(0, 3),
        };
        cache.set(key, { at: Date.now(), result });
        return { ok: true, result };
      }
      if (res.stop_reason === "pause_turn") {
        messages.push({ role: "assistant", content: res.content });
        continue;
      }
      if (res.stop_reason === "refusal") break;
      // Fin sans rapport : on demande la réponse finale une fois.
      messages.push({ role: "assistant", content: res.content });
      messages.push({ role: "user", content: "Donne maintenant ta réponse avec report_merchant." });
    }
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return { ok: false, reason: "not_configured" };
    console.error("[identify]", e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : e);
    return { ok: false, reason: "error" };
  }
  return { ok: false, reason: "error" };
}
