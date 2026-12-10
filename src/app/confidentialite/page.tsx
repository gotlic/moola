import { LegalPage } from "@/components/legal-page";

export const metadata = { title: "Confidentialité · Moola" };

export default function Confidentialite() {
  return (
    <LegalPage title="Politique de confidentialité">
      <p>Moola est une application personnelle de suivi des dépenses, utilisée par son propriétaire et, sur invitation, par les membres de sa famille. Elle n&apos;est pas commercialisée.</p>
      <h2>Données traitées</h2>
      <p>Pour chaque utilisateur : son nom, son adresse email, un mot de passe chiffré (haché), et les données bancaires qu&apos;il choisit de connecter : liste des comptes, soldes et opérations, en lecture seule.</p>
      <h2>Finalité</h2>
      <p>Ces données servent uniquement à afficher et ranger les dépenses de l&apos;utilisateur. Elles ne sont ni vendues, ni partagées, ni utilisées à des fins publicitaires.</p>
      <h2>Accès bancaire</h2>
      <p>L&apos;accès aux comptes passe par Enable Banking, prestataire agréé. L&apos;utilisateur donne son accord directement auprès de sa banque ; Moola ne voit jamais ses identifiants bancaires. L&apos;accord expire automatiquement (90 à 180 jours selon la banque) et peut être retiré à tout moment.</p>
      <h2>Cloisonnement et conservation</h2>
      <p>Chaque utilisateur ne voit que ses propres données. Elles sont conservées tant que le compte existe et supprimées avec lui.</p>
      <h2>Vos droits</h2>
      <p>Chaque utilisateur peut demander l&apos;accès, la correction ou la suppression de ses données auprès du propriétaire de l&apos;application.</p>
    </LegalPage>
  );
}
