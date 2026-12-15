import { z } from "zod";

export const supplyStatutEnum = z.enum(["Déposé", "En attente", "Traité"]);
export type SupplyStatut = z.infer<typeof supplyStatutEnum>;

export const deliveryStatutEnum = z.enum([
  "Livré",
  "En attente",
  "Chargé",
  "En cours",
]);
export type DeliveryStatut = z.infer<typeof deliveryStatutEnum>;

const dateStringSchema = z
  .string({ required_error: "La date est requise" })
  .refine((v) => !Number.isNaN(Date.parse(v)), "Date invalide");

export const transporterInputSchema = z.object({
  nom: z.string().trim().min(1, "Le nom du transporteur est requis"),
  telephone: z.string().trim().optional().default(""),
  matricules: z
    .array(z.string().trim().min(1))
    .min(1, "Au moins un matricule de camion est requis"),
});

export type TransporterInput = z.infer<typeof transporterInputSchema>;

export interface CamionDTO {
  id: string;
  transporterId: string;
  matricule: string;
  createdAt: string;
}

export interface TransporterDTO {
  id: string;
  nom: string;
  telephone: string;
  camions: CamionDTO[];
  createdAt: string;
  updatedAt: string;
}

export const supplyInputSchema = z.object({
  documentAchat: z.string().min(1, "Le document d'achat est requis"),
  dateDocument: dateStringSchema,
  article: z.string().min(1, "L'article est requis"),
  designation: z.string().min(1, "La désignation est requise"),
  quantiteCommande: z.coerce
    .number()
    .nonnegative("La quantité doit être positive ou nulle"),
  resteALivrerQte: z.coerce.number().nonnegative().default(0),
  resteAFacturerQte: z.coerce.number().nonnegative().default(0),
  resteAFacturerVal: z.coerce.number().nonnegative().default(0),
  resteALivrerVal: z.coerce.number().nonnegative().default(0),
  prixNet: z.coerce.number().nonnegative().default(0),
  organisationAchats: z.string().default(""),
  fournisseur: z.string().default(""),
  division: z.string().default(""),
  statut: supplyStatutEnum.default("En attente"),
  migo: z.boolean().default(false),
});

export type SupplyInput = z.infer<typeof supplyInputSchema>;

export interface SupplyDTO {
  id: string;
  documentAchat: string;
  dateDocument: string;
  article: string;
  designation: string;
  quantiteCommande: string;
  resteALivrerQte: string;
  resteAFacturerQte: string;
  resteAFacturerVal: string;
  resteALivrerVal: string;
  prixNet: string;
  organisationAchats: string;
  fournisseur: string;
  division: string;
  statut: SupplyStatut;
  migo: boolean;
  createdAt: string;
  updatedAt: string;
}

export const deliveryInputSchema = z.object({
  livraison: z.string().min(1, "Le numéro de livraison est requis"),
  poste: z.string().default("10"),
  receptionnaireCode: z.string().default(""),
  article: z.string().default(""),
  designationArticle: z.string().min(1, "La désignation article est requise"),
  quantiteLivraison: z.coerce
    .number()
    .nonnegative("La quantité livraison doit être positive ou nulle")
    .default(0),
  dateMiseADispo: dateStringSchema,
  volume: z.coerce
    .number()
    .nonnegative("Le volume doit être positif ou nul")
    .default(0),
  nomClient: z
    .string()
    .min(1, "Le nom du réceptionnaire des marchandises est requis"),
  transporterId: z.string().nullable().optional().default(null),
  transporterNom: z.string().optional().default(""),
  camionId: z.string().nullable().optional().default(null),
  camionMatricule: z.string().optional().default(""),
  statut: deliveryStatutEnum.default("En attente"),
  ecartType: z.coerce.number().default(0),
});

export type DeliveryInput = z.infer<typeof deliveryInputSchema>;

export interface DeliveryDTO {
  id: string;
  livraison: string;
  poste: string;
  receptionnaireCode: string;
  article: string;
  designationArticle: string;
  quantiteLivraison: string;
  dateMiseADispo: string;
  volume: string;
  nomClient: string;
  transporterId: string | null;
  transporterNom: string;
  camionId: string | null;
  camionMatricule: string;
  statut: DeliveryStatut;
  ecartType: string;
  createdAt: string;
  updatedAt: string;
}

export const loginSchema = z.object({
  username: z.string().min(1, "L'utilisateur est requis"),
  password: z.string().min(1, "Le mot de passe est requis"),
});

export type LoginInput = z.infer<typeof loginSchema>;
