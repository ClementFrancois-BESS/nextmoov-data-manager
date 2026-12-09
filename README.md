# NEXTMOOV Data Manager

Outil interne de NEXTMOOV pour importer, trier, qualifier et exporter les contacts produits par le scraper de clubs de football. Le scraper reste indépendant : il produit des CSV, l'outil les traite.

## Fonctionnement

1. Connexion par lien email, réservée aux adresses de la table `allowed_users`.
2. Import d'un CSV : prévisualisation dans le navigateur, puis envoi du fichier brut dans le stockage privé Supabase (`raw-csv`), jamais modifié ni supprimé.
3. Traitement côté serveur (`/api/imports/[id]/process`) : lecture du CSV stocké, règles de tri, enregistrement des contacts par lots.
4. Validation dans l'interface : corrections, statuts, fusions de doublons. Chaque changement est enregistré avec son historique (`contact_history`).
5. Export CSV au format Nextmoov, avec les références conservées pour actualiser plutôt que dupliquer.

## Architecture

| Élément | Rôle |
|---|---|
| `lib/rules.js` | Règles de tri partagées serveur et navigateur : fonctions, catégories, coordonnées, score, doublons |
| `ui/index.html` | Interface (servie par `app/route.js` après contrôle de la session) |
| `app/api/*` | Routes serveur : données, imports, sauvegarde, suppression |
| `middleware.js` | Redirige vers `/login` toute requête sans session |
| Supabase | Base Postgres avec règles d'accès (RLS), authentification, stockage des CSV bruts |

## Variables d'environnement (Vercel)

Fournies par l'intégration Supabase : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`.
Ajoutée à la main : `ANTHROPIC_API_KEY` (phase 4, pas encore utilisée).

## Ajouter un utilisateur

```sql
insert into public.allowed_users (email) values ('prenom.nom@exemple.fr');
```

## Reste à faire

- Phase 4 : qualification IA (Claude Haiku, recherche internet par club, traitement différé).
- Phase 6 : simulation d'import contre la vraie base Nextmoov.
- Phase 7 : pagination serveur et tests à 50 000 contacts.
