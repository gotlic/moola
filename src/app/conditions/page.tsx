import { LegalPage } from "@/components/legal-page";

export const metadata = { title: "Conditions d'utilisation · Moola" };

export default function Conditions() {
  return (
    <LegalPage title="Conditions d'utilisation">
      <p>Moola est un outil personnel et gratuit de suivi des dépenses, réservé à son propriétaire et aux personnes qu&apos;il invite.</p>
      <h2>Usage</h2>
      <p>L&apos;application affiche les comptes et opérations que chaque utilisateur connecte lui-même, en lecture seule. Elle ne permet aucun paiement ni virement.</p>
      <h2>Responsabilité</h2>
      <p>Les informations affichées proviennent des banques via Enable Banking. Elles sont fournies à titre indicatif : en cas de doute, le relevé de la banque fait foi.</p>
      <h2>Compte</h2>
      <p>Chaque utilisateur est responsable de la confidentialité de son mot de passe. Il peut déconnecter ses banques et supprimer son compte à tout moment.</p>
    </LegalPage>
  );
}
