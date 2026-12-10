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

## Sécurité et isolation des données

- Chaque table métier porte un `user_id`, et toutes les fonctions de `src/data/` exigent l'id de l'utilisateur connecté.
- `src/lib/session.ts` (`requireUser`) est la seule porte d'entrée pour connaître l'utilisateur courant.
- `pnpm test` vérifie qu'un utilisateur ne peut ni voir, ni modifier, ni supprimer les données d'un autre.

## Feuille de route

1. ✅ Socle : comptes utilisateurs, isolation, catégories avec icônes
2. Import des lignes via Enable Banking (+ CSV en secours)
3. Tiers, suggestions « ce ne serait pas un achat chez… ? » et règles
4. Expérience ludique : tri façon swipe, récap du mois, défis
