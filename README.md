# ChargeTrackPro — Suivi Supply & Delivery

Application web **Next.js 15 (App Router + Server Actions)** connectée à **Neon PostgreSQL (Drizzle ORM)** pour le suivi des approvisionnements (**Supply**) et des ventes / livraisons (**Delivery**).

## Fonctionnalités principales

- **Authentification sécurisée (`/login`)** : cookie HTTP-only signé HMAC-SHA256, protection middleware et vérification côté serveur dans chaque Server Action.
- **Dashboard (`/dashboard`)** :
  - Indicateurs globaux Supply & Delivery (bons de commande, MIGO validés, volumes, chiffre d'affaires, écart-type cumulé).
  - Graphique **Évolution des ventes** (par jour, par semaine ou par mois : Volume en L & Chiffre d'affaires en XOF).
  - Comparatif Supply vs Delivery par produit, statuts opérationnels et Top Clients.
- **Supply (`/supply`)** :
  - Import Excel SAP (**Bon de commande**) avec filtrage automatique des lignes de totaux et ignore des doublons sur `Document d'achat`.
  - Statuts `Déposé`, `En attente` (par défaut à l'import), `Traité` avec coche automatique de **MIGO** quand `Statut = Traité`.
  - Export Excel stylé multi-onglets (`Résumé Supply` + `Bons de commande`).
- **Delivery (`/delivery`)** :
  - Import Excel SAP (**Bon de livraison**) avec clé d'unicité `(Nom 1, Désignation article, Livraison)`, ignore des doublons et statut initial `En attente`.
  - Ajout/modification manuelle avec **Statut** (`Livré`, `Chargé`, `En cours`, `En attente`) et **Écart-type** numérique en litres.
  - Export de **rapports de ventes Excel professionnels** par **jour**, **semaine**, **mois** ou filtres actifs (`Résumé des ventes` + `Détail des ventes`).

## Stack technique

- **Framework** : Next.js 15 (App Router, Server Components, Server Actions)
- **Base de données** : PostgreSQL (Neon) + Drizzle ORM
- **UI** : Tailwind CSS + Radix UI (shadcn/ui) + Recharts
- **Import / Export Excel** : `xlsx` & `xlsx-js-style`

## Installation & Démarrage

1. Copier `env.example` vers `.env` et renseigner `DATABASE_URL` et `SESSION_SECRET`.
2. Installer les dépendances et pousser le schéma :
```bash
npm install
npm run db:push
```
3. Lancer l'application :
```bash
npm run dev
# ou en production :
npm run build
npm run start
```
Accès local : `http://localhost:5000` (compte initial : `Superadmin` / `Administrator`).
