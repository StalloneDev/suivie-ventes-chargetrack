"use server";

import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, ensureDatabaseReady, numericTextDesc } from "@/db";
import { camions, delivery, transporters } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { serializeDelivery } from "@/lib/serializers";
import {
  deliveryInputSchema,
  deliveryStatutEnum,
  type DeliveryDTO,
  type DeliveryInput,
  type DeliveryStatut,
} from "@/shared/schema";
import type { ActionResult } from "./auth";

export async function fetchAllDelivery(): Promise<DeliveryDTO[]> {
  await ensureDatabaseReady();
  const rows = await db
    .select()
    .from(delivery)
    .orderBy(
      ...numericTextDesc(delivery.livraison),
      desc(delivery.dateFacture),
      desc(delivery.createdAt),
    );
  return rows.map(serializeDelivery);
}

async function resolveTransporterAndCamion(
  transporterId: string | null | undefined,
  camionId: string | null | undefined,
): Promise<{
  transporterId: string | null;
  transporterNom: string;
  camionId: string | null;
  camionMatricule: string;
}> {
  if (!transporterId) {
    return {
      transporterId: null,
      transporterNom: "",
      camionId: null,
      camionMatricule: "",
    };
  }

  const tRows = await db
    .select()
    .from(transporters)
    .where(eq(transporters.id, transporterId))
    .limit(1);
  const t = tRows[0];
  if (!t) {
    throw new Error("Transporteur sélectionné introuvable");
  }

  if (!camionId) {
    return {
      transporterId: t.id,
      transporterNom: t.nom,
      camionId: null,
      camionMatricule: "",
    };
  }

  const cRows = await db
    .select()
    .from(camions)
    .where(and(eq(camions.id, camionId), eq(camions.transporterId, t.id)))
    .limit(1);
  const c = cRows[0];
  if (!c) {
    throw new Error(
      "Le camion sélectionné n'appartient pas à ce transporteur",
    );
  }

  return {
    transporterId: t.id,
    transporterNom: t.nom,
    camionId: c.id,
    camionMatricule: c.matricule,
  };
}

export async function createDeliveryAction(
  input: DeliveryInput,
): Promise<ActionResult<DeliveryDTO>> {
  try {
    await requireAuth();
    const parsed = deliveryInputSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.errors.map((e) => e.message).join(", "),
      };
    }

    await ensureDatabaseReady();
    const data = parsed.data;

    if (data.statut !== "Livré" && data.ecartType !== 0) {
      return {
        ok: false,
        error:
          "L'écart-type ne peut être saisi que lorsque le statut est « Livré ».",
      };
    }

    const existing = await db
      .select({ id: delivery.id })
      .from(delivery)
      .where(
        and(
          eq(delivery.nomClient, data.nomClient),
          eq(delivery.designationArticle, data.designationArticle),
          eq(delivery.livraison, data.livraison),
        ),
      )
      .limit(1);

    if (existing[0]) {
      return {
        ok: false,
        error: `Une ligne existe déjà pour ${data.nomClient} / ${data.designationArticle} / BL ${data.livraison}.`,
      };
    }

    const assignment = await resolveTransporterAndCamion(
      data.transporterId,
      data.camionId,
    );
    const ecartTypeVal = data.statut === "Livré" ? data.ecartType : 0;

    const rows = await db
      .insert(delivery)
      .values({
        dateFacture: data.dateFacture,
        dateSaisie: data.dateSaisie || null,
        dateReelleMs: data.dateReelleMs || null,
        typeFacture: data.typeFacture,
        designationFacture: data.designationFacture,
        facture: data.facture,
        livraison: data.livraison,
        poste: data.poste,
        article: data.article,
        designationArticle: data.designationArticle,
        canalDistribution: data.canalDistribution,
        libelleCanal: data.libelleCanal,
        categorieProduit: data.categorieProduit,
        qteFactureeUgs: data.qteFactureeUgs.toFixed(3),
        codeClient: data.codeClient,
        nomClient: data.nomClient,
        ville: data.ville,
        uniteQteBase: data.uniteQteBase,
        creditPrix: data.creditPrix.toFixed(2),
        valeurNette: data.valeurNette.toFixed(2),
        montantHt: data.montantHt.toFixed(2),
        montantTaxe: data.montantTaxe.toFixed(2),
        qteFactureeBase: data.qteFactureeBase.toFixed(3),
        uniteBase2: data.uniteBase2,
        devise: data.devise,
        conditionsPaiement: data.conditionsPaiement,
        dateEcheance: data.dateEcheance || null,
        groupeClients: data.groupeClients,
        designationGroupe: data.designationGroupe,
        secteurActivite: data.secteurActivite,
        zoneDistribution: data.zoneDistribution,
        designationZone: data.designationZone,
        depot: data.depot,
        pointExpedition: data.pointExpedition,
        uniteVente: data.uniteVente,
        denominateur: data.denominateur,
        compteur: data.compteur,
        transporterId: assignment.transporterId,
        transporterNom: assignment.transporterNom,
        camionId: assignment.camionId,
        camionMatricule: assignment.camionMatricule,
        statut: data.statut,
        ecartType: ecartTypeVal.toFixed(3),
      })
      .returning();

    revalidatePath("/delivery");
    revalidatePath("/dashboard");
    return { ok: true, data: serializeDelivery(rows[0]!) };
  } catch (error: any) {
    console.error("createDeliveryAction error:", error);
    return {
      ok: false,
      error: error?.message || "Erreur lors de la création du bon de livraison",
    };
  }
}

export async function importDeliveryAction(
  items: DeliveryInput[],
): Promise<ActionResult<{ inserted: number; skipped: number }>> {
  try {
    await requireAuth();
    if (!Array.isArray(items) || items.length === 0) {
      return { ok: false, error: "Aucune ligne valide trouvée dans le fichier" };
    }

    const validated = items.map((item, idx) => {
      const parsed = deliveryInputSchema.safeParse(item);
      if (!parsed.success) {
        throw new Error(
          `Ligne ${idx + 1}: ${parsed.error.errors.map((e) => e.message).join(", ")}`,
        );
      }
      return parsed.data;
    });

    await ensureDatabaseReady();
    let inserted = 0;

    await db.transaction(async (tx) => {
      const values = validated.map((data) => ({
        dateFacture: data.dateFacture,
        dateSaisie: data.dateSaisie || null,
        dateReelleMs: data.dateReelleMs || null,
        typeFacture: data.typeFacture,
        designationFacture: data.designationFacture,
        facture: data.facture,
        livraison: data.livraison,
        poste: data.poste,
        article: data.article,
        designationArticle: data.designationArticle,
        canalDistribution: data.canalDistribution,
        libelleCanal: data.libelleCanal,
        categorieProduit: data.categorieProduit,
        qteFactureeUgs: data.qteFactureeUgs.toFixed(3),
        codeClient: data.codeClient,
        nomClient: data.nomClient,
        ville: data.ville,
        uniteQteBase: data.uniteQteBase,
        creditPrix: data.creditPrix.toFixed(2),
        valeurNette: data.valeurNette.toFixed(2),
        montantHt: data.montantHt.toFixed(2),
        montantTaxe: data.montantTaxe.toFixed(2),
        qteFactureeBase: data.qteFactureeBase.toFixed(3),
        uniteBase2: data.uniteBase2,
        devise: data.devise,
        conditionsPaiement: data.conditionsPaiement,
        dateEcheance: data.dateEcheance || null,
        groupeClients: data.groupeClients,
        designationGroupe: data.designationGroupe,
        secteurActivite: data.secteurActivite,
        zoneDistribution: data.zoneDistribution,
        designationZone: data.designationZone,
        depot: data.depot,
        pointExpedition: data.pointExpedition,
        uniteVente: data.uniteVente,
        denominateur: data.denominateur,
        compteur: data.compteur,
        transporterId: null,
        transporterNom: "",
        camionId: null,
        camionMatricule: "",
        statut: "En attente" as const,
        ecartType: "0.000",
      }));

      const res = await tx
        .insert(delivery)
        .values(values)
        .onConflictDoNothing({
          target: [
            delivery.nomClient,
            delivery.designationArticle,
            delivery.livraison,
          ],
        })
        .returning({ id: delivery.id });

      inserted = res.length;
    });

    const skipped = validated.length - inserted;
    revalidatePath("/delivery");
    revalidatePath("/dashboard");
    return { ok: true, data: { inserted, skipped } };
  } catch (error: any) {
    console.error("importDeliveryAction error:", error);
    return {
      ok: false,
      error: error?.message || "Erreur lors de l'import du fichier Delivery",
    };
  }
}

export async function updateDeliveryAction(
  id: string,
  input: DeliveryInput,
): Promise<ActionResult<DeliveryDTO>> {
  try {
    await requireAuth();
    const parsed = deliveryInputSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.errors.map((e) => e.message).join(", "),
      };
    }

    await ensureDatabaseReady();
    const data = parsed.data;

    if (data.statut !== "Livré" && data.ecartType !== 0) {
      return {
        ok: false,
        error:
          "L'écart-type ne peut être saisi que lorsque le statut est « Livré ».",
      };
    }

    const assignment = await resolveTransporterAndCamion(
      data.transporterId,
      data.camionId,
    );
    const ecartTypeVal = data.statut === "Livré" ? data.ecartType : 0;

    const rows = await db
      .update(delivery)
      .set({
        dateFacture: data.dateFacture,
        dateSaisie: data.dateSaisie || null,
        dateReelleMs: data.dateReelleMs || null,
        typeFacture: data.typeFacture,
        designationFacture: data.designationFacture,
        facture: data.facture,
        livraison: data.livraison,
        poste: data.poste,
        article: data.article,
        designationArticle: data.designationArticle,
        canalDistribution: data.canalDistribution,
        libelleCanal: data.libelleCanal,
        categorieProduit: data.categorieProduit,
        qteFactureeUgs: data.qteFactureeUgs.toFixed(3),
        codeClient: data.codeClient,
        nomClient: data.nomClient,
        ville: data.ville,
        uniteQteBase: data.uniteQteBase,
        creditPrix: data.creditPrix.toFixed(2),
        valeurNette: data.valeurNette.toFixed(2),
        montantHt: data.montantHt.toFixed(2),
        montantTaxe: data.montantTaxe.toFixed(2),
        qteFactureeBase: data.qteFactureeBase.toFixed(3),
        uniteBase2: data.uniteBase2,
        devise: data.devise,
        conditionsPaiement: data.conditionsPaiement,
        dateEcheance: data.dateEcheance || null,
        groupeClients: data.groupeClients,
        designationGroupe: data.designationGroupe,
        secteurActivite: data.secteurActivite,
        zoneDistribution: data.zoneDistribution,
        designationZone: data.designationZone,
        depot: data.depot,
        pointExpedition: data.pointExpedition,
        uniteVente: data.uniteVente,
        denominateur: data.denominateur,
        compteur: data.compteur,
        transporterId: assignment.transporterId,
        transporterNom: assignment.transporterNom,
        camionId: assignment.camionId,
        camionMatricule: assignment.camionMatricule,
        statut: data.statut,
        ecartType: ecartTypeVal.toFixed(3),
        updatedAt: new Date(),
      })
      .where(eq(delivery.id, id))
      .returning();

    if (!rows[0]) {
      return { ok: false, error: "Bon de livraison introuvable" };
    }

    revalidatePath("/delivery");
    revalidatePath("/dashboard");
    return { ok: true, data: serializeDelivery(rows[0]) };
  } catch (error: any) {
    console.error("updateDeliveryAction error:", error);
    return {
      ok: false,
      error: error?.message || "Erreur lors de la mise à jour",
    };
  }
}

export async function updateDeliveryStatusAction(
  id: string,
  statut: DeliveryStatut,
): Promise<ActionResult<DeliveryDTO>> {
  try {
    await requireAuth();
    const parsed = deliveryStatutEnum.safeParse(statut);
    if (!parsed.success) {
      return { ok: false, error: "Statut invalide" };
    }

    await ensureDatabaseReady();
    const updatePayload: Record<string, unknown> = {
      statut: parsed.data,
      updatedAt: new Date(),
    };
    if (parsed.data !== "Livré") {
      updatePayload.ecartType = "0.000";
    }

    const rows = await db
      .update(delivery)
      .set(updatePayload)
      .where(eq(delivery.id, id))
      .returning();

    if (!rows[0]) {
      return { ok: false, error: "Bon de livraison introuvable" };
    }

    revalidatePath("/delivery");
    revalidatePath("/dashboard");
    return { ok: true, data: serializeDelivery(rows[0]) };
  } catch (error: any) {
    console.error("updateDeliveryStatusAction error:", error);
    return {
      ok: false,
      error: error?.message || "Impossible de mettre à jour le statut",
    };
  }
}

export async function assignDeliveryTransporterAction(
  id: string,
  input: { transporterId: string | null; camionId: string | null },
): Promise<ActionResult<DeliveryDTO>> {
  try {
    await requireAuth();
    await ensureDatabaseReady();

    const assignment = await resolveTransporterAndCamion(
      input.transporterId,
      input.camionId,
    );

    const rows = await db
      .update(delivery)
      .set({
        transporterId: assignment.transporterId,
        transporterNom: assignment.transporterNom,
        camionId: assignment.camionId,
        camionMatricule: assignment.camionMatricule,
        updatedAt: new Date(),
      })
      .where(eq(delivery.id, id))
      .returning();

    if (!rows[0]) {
      return { ok: false, error: "Bon de livraison introuvable" };
    }

    revalidatePath("/delivery");
    return { ok: true, data: serializeDelivery(rows[0]) };
  } catch (error: any) {
    console.error("assignDeliveryTransporterAction error:", error);
    return {
      ok: false,
      error: error?.message || "Impossible d'assigner le transporteur",
    };
  }
}

export async function deleteDeliveryAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireAuth();
    await ensureDatabaseReady();
    const rows = await db
      .delete(delivery)
      .where(eq(delivery.id, id))
      .returning({ id: delivery.id });

    if (rows.length === 0) {
      return { ok: false, error: "Bon de livraison introuvable" };
    }

    revalidatePath("/delivery");
    revalidatePath("/dashboard");
    return { ok: true, data: { id } };
  } catch (error: any) {
    console.error("deleteDeliveryAction error:", error);
    return {
      ok: false,
      error: error?.message || "Erreur lors de la suppression",
    };
  }
}
