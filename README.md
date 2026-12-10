# Moola 🤑

Suivre ses dépenses sans prise de tête : les lignes bancaires arrivent toutes seules, Moola les range, tu valides d'un geste.

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind
- PostgreSQL + Drizzle ORM
- Better Auth (email + mot de passe, mots de passe hachés, sessions en cookie httpOnly, limitation des tentatives)

## Démarrer en local

```bash
pnpm install
cp .env.example .env        # puis renseigne les valeurs
pnpm db:migrate
pnpm dev
```

## Connecter Enable Banking

1. Crée une application dans le Control Panel Enable Banking (Sandbox pour tester), avec l'URL de redirection `http://localhost:3000/api/banks/callback`.
2. Range le fichier `.pem` téléchargé hors du repo (ex : `~/.moola/enablebanking.pem`).
3. En Production, Enable Banking exige une URL de retour en https : utilise `https://localhost:3000/api/banks/callback`, lance `pnpm dev:https` et mets `BETTER_AUTH_URL=https://localhost:3000`.
4. Renseigne `ENABLEBANKING_APP_ID` et `ENABLEBANKING_PRIVATE_KEY_PATH` dans `.env`.

Le code bancaire passe par l'interface `BankProvider` (`src/lib/banking/types.ts`) : changer de fournisseur ne touche pas le reste de l'appli.

## Sécurité et isolation des données

- Chaque table métier porte un `user_id`, et toutes les fonctions de `src/data/` exigent l'id de l'utilisateur connecté.
- `src/lib/session.ts` (`requireUser`) est la seule porte d'entrée pour connaître l'utilisateur courant.
- `pnpm test` tourne sur une base séparée (`<base>_test`, créée automatiquement si le rôle Postgres a le droit CREATEDB ; sinon crée-la une fois à la main : `createdb -O moola moola_test`) et vérifie qu'un utilisateur ne peut ni voir, ni modifier, ni supprimer les données d'un autre.

## Feuille de route

1. ✅ Socle : comptes utilisateurs, isolation, catégories avec icônes
2. ✅ Import des lignes via Enable Banking (+ CSV en secours)
3. ✅ Tiers, suggestions « ce ne serait pas un achat chez… ? » et règles
4. Expérience ludique : tri façon swipe, récap du mois, défis
