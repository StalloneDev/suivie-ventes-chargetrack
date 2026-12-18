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
    livraison: text("livraison").notNull(),
    poste: text("poste").notNull().default("10"),
    receptionnaireCode: text("receptionnaire_code").notNull().default(""),
    article: text("article").notNull().default(""),
    designationArticle: text("designation_article").notNull(),
    quantiteLivraison: decimal("quantite_livraison", {
      precision: 14,
      scale: 3,
    })
      .notNull()
      .default("0"),
    dateMiseADispo: pgDate("date_mise_a_dispo").notNull(),
    volume: decimal("volume", {
      precision: 14,
      scale: 3,
    })
      .notNull()
      .default("0"),
    nomClient: text("nom_client").notNull(),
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

export const blJetA1 = pgTable("bl_jet_a1", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  dateBl: pgDate("date_bl").notNull(),
  code: text("code").notNull().default("21"),
  description: text("description").notNull().default("JET A1"),
  quantite: decimal("quantite", { precision: 14, scale: 3 })
    .notNull()
    .default("32000"),
  camions: text("camions").notNull().default("BB 7229/AF 0336 RB"),
  statut: text("statut").notNull().default("En attente"),
  traite: boolean("traite").notNull().default(false),
  numeroBordereau: text("numero_bordereau").notNull().default(""),
  numeroBc: text("numero_bc").notNull().default(""),
  blGenerated: boolean("bl_generated").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type BlJetA1Record = typeof blJetA1.$inferSelect;
export type InsertBlJetA1Record = typeof blJetA1.$inferInsert;
