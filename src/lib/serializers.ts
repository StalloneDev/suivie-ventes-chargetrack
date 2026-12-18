import type {
  BlJetA1Record,
  CamionRecord,
  DeliveryRecord,
  SupplyRecord,
  TransporterRecord,
} from "@/db/schema";
import type {
  BlJetA1DTO,
  BlJetA1Statut,
  CamionDTO,
  DeliveryDTO,
  DeliveryStatut,
  SupplyDTO,
  SupplyStatut,
  TransporterDTO,
} from "@/shared/schema";

export function serializeCamion(row: CamionRecord): CamionDTO {
  return {
    id: row.id,
    transporterId: row.transporterId,
    matricule: row.matricule,
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
  };
}

export function serializeTransporter(
  row: TransporterRecord,
  camionRows: CamionRecord[],
): TransporterDTO {
  return {
    id: row.id,
    nom: row.nom,
    telephone: row.telephone,
    camions: camionRows.map(serializeCamion),
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
    updatedAt:
      row.updatedAt instanceof Date
        ? row.updatedAt.toISOString()
        : String(row.updatedAt),
  };
}

export function serializeSupply(row: SupplyRecord): SupplyDTO {
  return {
    id: row.id,
    documentAchat: row.documentAchat,
    dateDocument: String(row.dateDocument),
    article: row.article,
    designation: row.designation,
    quantiteCommande: String(row.quantiteCommande),
    resteALivrerQte: String(row.resteALivrerQte),
    resteAFacturerQte: String(row.resteAFacturerQte),
    resteAFacturerVal: String(row.resteAFacturerVal),
    resteALivrerVal: String(row.resteALivrerVal),
    prixNet: String(row.prixNet),
    organisationAchats: row.organisationAchats,
    fournisseur: row.fournisseur,
    division: row.division,
    statut: row.statut as SupplyStatut,
    migo: Boolean(row.migo),
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
    updatedAt:
      row.updatedAt instanceof Date
        ? row.updatedAt.toISOString()
        : String(row.updatedAt),
  };
}

export function serializeDelivery(row: DeliveryRecord): DeliveryDTO {
  return {
    id: row.id,
    livraison: row.livraison,
    poste: row.poste,
    receptionnaireCode: row.receptionnaireCode,
    article: row.article,
    designationArticle: row.designationArticle,
    quantiteLivraison: String(row.quantiteLivraison),
    dateMiseADispo: String(row.dateMiseADispo),
    volume: String(row.volume),
    nomClient: row.nomClient,
    transporterId: row.transporterId ?? null,
    transporterNom: row.transporterNom ?? "",
    camionId: row.camionId ?? null,
    camionMatricule: row.camionMatricule ?? "",
    statut: row.statut as DeliveryStatut,
    ecartType: String(row.ecartType),
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
    updatedAt:
      row.updatedAt instanceof Date
        ? row.updatedAt.toISOString()
        : String(row.updatedAt),
  };
}

export function serializeBlJetA1(row: BlJetA1Record): BlJetA1DTO {
  return {
    id: row.id,
    dateBl: String(row.dateBl),
    code: row.code,
    description: row.description,
    quantite: String(row.quantite),
    camions: row.camions,
    statut: row.statut as BlJetA1Statut,
    traite: Boolean(row.traite),
    numeroBordereau: row.numeroBordereau ?? "",
    numeroBc: row.numeroBc ?? "",
    blGenerated: Boolean(row.blGenerated),
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
    updatedAt:
      row.updatedAt instanceof Date
        ? row.updatedAt.toISOString()
        : String(row.updatedAt),
  };
}
