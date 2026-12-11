"use server";

import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, ensureDatabaseReady } from "@/db";
import { delivery } from "@/db/schema";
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
    .orderBy(desc(delivery.dateFacture), desc(delivery.createdAt));
  return rows.map(serializeDelivery);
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
        statut: data.statut,
        ecartType: data.ecartType.toFixed(3),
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
        statut: data.statut,
        ecartType: data.ecartType.toFixed(3),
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
    const rows = await db
      .update(delivery)
      .set({ statut: parsed.data, updatedAt: new Date() })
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
