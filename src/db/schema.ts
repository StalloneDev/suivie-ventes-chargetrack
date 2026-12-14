import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  varchar,
  decimal,
  timestamp,
  date as pgDate,
  integer,
  boolean,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const transporters = pgTable("transporters", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  nom: text("nom").notNull().unique(),
  telephone: text("telephone").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type TransporterRecord = typeof transporters.$inferSelect;
export type InsertTransporterRecord = typeof transporters.$inferInsert;

export const camions = pgTable("camions", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  transporterId: varchar("transporter_id")
    .notNull()
    .references(() => transporters.id, { onDelete: "cascade" }),
  matricule: text("matricule").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type CamionRecord = typeof camions.$inferSelect;
export type InsertCamionRecord = typeof camions.$inferInsert;

export const supply = pgTable("supply", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  documentAchat: text("document_achat").notNull().unique(),
  dateDocument: pgDate("date_document").notNull(),
  article: text("article").notNull(),
  designation: text("designation").notNull(),
  quantiteCommande: decimal("quantite_commande", {
    precision: 14,
    scale: 3,
  }).notNull(),
  resteALivrerQte: decimal("reste_a_livrer_qte", {
    precision: 14,
    scale: 3,
  })
    .notNull()
    .default("0"),
  resteAFacturerQte: decimal("reste_a_facturer_qte", {
    precision: 14,
    scale: 3,
  })
    .notNull()
    .default("0"),
  resteAFacturerVal: decimal("reste_a_facturer_val", {
    precision: 16,
    scale: 2,
  })
    .notNull()
    .default("0"),
  resteALivrerVal: decimal("reste_a_livrer_val", {
    precision: 16,
    scale: 2,
  })
    .notNull()
    .default("0"),
  prixNet: decimal("prix_net", { precision: 12, scale: 2 })
    .notNull()
    .default("0"),
  organisationAchats: text("organisation_achats").notNull().default(""),
  fournisseur: text("fournisseur").notNull().default(""),
  division: text("division").notNull().default(""),
  statut: text("statut").notNull().default("En attente"),
  migo: boolean("migo").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type SupplyRecord = typeof supply.$inferSelect;
export type InsertSupplyRecord = typeof supply.$inferInsert;

export const delivery = pgTable(
  "delivery",
  {
    id: varchar("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    dateFacture: pgDate("date_facture").notNull(),
    dateSaisie: pgDate("date_saisie"),
    dateReelleMs: pgDate("date_reelle_ms"),
    typeFacture: text("type_facture").notNull().default(""),
    designationFacture: text("designation_facture").notNull().default(""),
    facture: text("facture").notNull().default(""),
    livraison: text("livraison").notNull(),
    poste: text("poste").notNull().default(""),
    article: text("article").notNull().default(""),
    designationArticle: text("designation_article").notNull(),
    canalDistribution: text("canal_distribution").notNull().default(""),
    libelleCanal: text("libelle_canal").notNull().default(""),
    categorieProduit: text("categorie_produit").notNull().default(""),
    qteFactureeUgs: decimal("qte_facturee_ugs", {
      precision: 14,
      scale: 3,
    })
      .notNull()
      .default("0"),
    codeClient: text("code_client").notNull().default(""),
    nomClient: text("nom_client").notNull(),
    ville: text("ville").notNull().default(""),
    uniteQteBase: text("unite_qte_base").notNull().default("L"),
    creditPrix: decimal("credit_prix", { precision: 14, scale: 2 })
      .notNull()
      .default("0"),
    valeurNette: decimal("valeur_nette", { precision: 16, scale: 2 })
      .notNull()
      .default("0"),
    montantHt: decimal("montant_ht", { precision: 16, scale: 2 })
      .notNull()
      .default("0"),
    montantTaxe: decimal("montant_taxe", { precision: 16, scale: 2 })
      .notNull()
      .default("0"),
    qteFactureeBase: decimal("qte_facturee_base", {
      precision: 14,
      scale: 3,
    })
      .notNull()
      .default("0"),
    uniteBase2: text("unite_base_2").notNull().default("L"),
    devise: text("devise").notNull().default("XOF"),
    conditionsPaiement: text("conditions_paiement").notNull().default(""),
    dateEcheance: pgDate("date_echeance"),
    groupeClients: text("groupe_clients").notNull().default(""),
    designationGroupe: text("designation_groupe").notNull().default(""),
    secteurActivite: text("secteur_activite").notNull().default(""),
    zoneDistribution: text("zone_distribution").notNull().default(""),
    designationZone: text("designation_zone").notNull().default(""),
    depot: text("depot").notNull().default(""),
    pointExpedition: text("point_expedition").notNull().default(""),
    uniteVente: text("unite_vente").notNull().default("L"),
    denominateur: integer("denominateur").notNull().default(1),
    compteur: integer("compteur").notNull().default(1),
    transporterId: varchar("transporter_id").references(
      () => transporters.id,
      { onDelete: "set null" },
    ),
    transporterNom: text("transporter_nom").notNull().default(""),
    camionId: varchar("camion_id").references(() => camions.id, {
      onDelete: "set null",
    }),
    camionMatricule: text("camion_matricule").notNull().default(""),
    statut: text("statut").notNull().default("En attente"),
    ecartType: decimal("ecart_type", { precision: 14, scale: 3 })
      .notNull()
      .default("0"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("delivery_unique_ligne_idx").on(
      table.nomClient,
      table.designationArticle,
      table.livraison,
    ),
  ],
);

export type DeliveryRecord = typeof delivery.$inferSelect;
export type InsertDeliveryRecord = typeof delivery.$inferInsert;
