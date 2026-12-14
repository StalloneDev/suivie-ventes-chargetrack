import type {
  CamionRecord,
  DeliveryRecord,
  SupplyRecord,
  TransporterRecord,
} from "@/db/schema";
import type {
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
    dateFacture: String(row.dateFacture),
    dateSaisie: row.dateSaisie ? String(row.dateSaisie) : null,
    dateReelleMs: row.dateReelleMs ? String(row.dateReelleMs) : null,
    typeFacture: row.typeFacture,
    designationFacture: row.designationFacture,
    facture: row.facture,
    livraison: row.livraison,
    poste: row.poste,
    article: row.article,
    designationArticle: row.designationArticle,
    canalDistribution: row.canalDistribution,
    libelleCanal: row.libelleCanal,
    categorieProduit: row.categorieProduit,
    qteFactureeUgs: String(row.qteFactureeUgs),
    codeClient: row.codeClient,
    nomClient: row.nomClient,
    ville: row.ville,
    uniteQteBase: row.uniteQteBase,
    creditPrix: String(row.creditPrix),
    valeurNette: String(row.valeurNette),
    montantHt: String(row.montantHt),
    montantTaxe: String(row.montantTaxe),
    qteFactureeBase: String(row.qteFactureeBase),
    uniteBase2: row.uniteBase2,
    devise: row.devise,
    conditionsPaiement: row.conditionsPaiement,
    dateEcheance: row.dateEcheance ? String(row.dateEcheance) : null,
    groupeClients: row.groupeClients,
    designationGroupe: row.designationGroupe,
    secteurActivite: row.secteurActivite,
    zoneDistribution: row.zoneDistribution,
    designationZone: row.designationZone,
    depot: row.depot,
    pointExpedition: row.pointExpedition,
    uniteVente: row.uniteVente,
    denominateur: Number(row.denominateur),
    compteur: Number(row.compteur),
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
