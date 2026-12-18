"use server";

import { desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, ensureDatabaseReady, numericTextDesc } from "@/db";
import { supply } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { serializeSupply } from "@/lib/serializers";
import {
  supplyInputSchema,
  supplyStatutEnum,
  type SupplyDTO,
  type SupplyInput,
  type SupplyStatut,
} from "@/shared/schema";
import type { ActionResult } from "./auth";

export async function fetchAllSupply(): Promise<SupplyDTO[]> {
  await ensureDatabaseReady();
  const rows = await db
    .select()
    .from(supply)
    .orderBy(
      ...numericTextDesc(supply.documentAchat),
      desc(supply.dateDocument),
      desc(supply.createdAt),
    );
  return rows.map(serializeSupply);
}

export async function createSupplyAction(
  input: SupplyInput,
): Promise<ActionResult<SupplyDTO>> {
  try {
    await requireAuth();
    const parsed = supplyInputSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.errors.map((e) => e.message).join(", "),
      };
    }

    await ensureDatabaseReady();
    const data = parsed.data;
    const migo = data.statut === "Traité" ? true : Boolean(data.migo);
    const effectiveResteQte =
      data.statut === "Traité"
        ? 0
        : data.resteALivrerQte === 0 && data.quantiteCommande > 0
          ? data.quantiteCommande
          : data.resteALivrerQte;

    const existing = await db
      .select({ id: supply.id })
      .from(supply)
      .where(eq(supply.documentAchat, data.documentAchat))
      .limit(1);

    if (existing[0]) {
      return {
        ok: false,
        error: `Le document d'achat ${data.documentAchat} existe déjà.`,
      };
    }

    const rows = await db
      .insert(supply)
      .values({
        documentAchat: data.documentAchat,
        dateDocument: data.dateDocument,
        article: data.article,
        designation: data.designation,
        quantiteCommande: data.quantiteCommande.toFixed(3),
        resteALivrerQte: effectiveResteQte.toFixed(3),
        resteAFacturerQte: data.resteAFacturerQte.toFixed(3),
        resteAFacturerVal: data.resteAFacturerVal.toFixed(2),
        resteALivrerVal: data.resteALivrerVal.toFixed(2),
        prixNet: data.prixNet.toFixed(2),
        organisationAchats: data.organisationAchats,
        fournisseur: data.fournisseur,
        division: data.division,
        statut: data.statut,
        migo,
      })
      .returning();

    revalidatePath("/supply");
    revalidatePath("/dashboard");
    return { ok: true, data: serializeSupply(rows[0]!) };
  } catch (error: any) {
    console.error("createSupplyAction error:", error);
    return {
      ok: false,
      error: error?.message || "Erreur lors de la création du bon de commande",
    };
  }
}

export async function importSupplyAction(
  items: SupplyInput[],
): Promise<ActionResult<{ inserted: number; skipped: number }>> {
  try {
    await requireAuth();
    if (!Array.isArray(items) || items.length === 0) {
      return { ok: false, error: "Aucune ligne valide trouvée dans le fichier" };
    }

    const validated = items.map((item, idx) => {
      const parsed = supplyInputSchema.safeParse(item);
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
        documentAchat: data.documentAchat,
        dateDocument: data.dateDocument,
        article: data.article,
        designation: data.designation,
        quantiteCommande: data.quantiteCommande.toFixed(3),
        resteALivrerQte: data.resteALivrerQte.toFixed(3),
        resteAFacturerQte: data.resteAFacturerQte.toFixed(3),
        resteAFacturerVal: data.resteAFacturerVal.toFixed(2),
        resteALivrerVal: data.resteALivrerVal.toFixed(2),
        prixNet: data.prixNet.toFixed(2),
        organisationAchats: data.organisationAchats,
        fournisseur: data.fournisseur,
        division: data.division,
        statut: "En attente" as const,
        migo: false,
      }));

      const res = await tx
        .insert(supply)
        .values(values)
        .onConflictDoNothing({ target: supply.documentAchat })
        .returning({ id: supply.id });

      inserted = res.length;
    });

    const skipped = validated.length - inserted;
    revalidatePath("/supply");
    revalidatePath("/dashboard");
    return { ok: true, data: { inserted, skipped } };
  } catch (error: any) {
    console.error("importSupplyAction error:", error);
    return {
      ok: false,
      error: error?.message || "Erreur lors de l'import du fichier Supply",
    };
  }
}

export async function updateSupplyAction(
  id: string,
  input: SupplyInput,
): Promise<ActionResult<SupplyDTO>> {
  try {
    await requireAuth();
    const parsed = supplyInputSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.errors.map((e) => e.message).join(", "),
      };
    }

    await ensureDatabaseReady();
    const data = parsed.data;
    const migo = data.statut === "Traité" ? true : Boolean(data.migo);

    const rows = await db
      .update(supply)
      .set({
        documentAchat: data.documentAchat,
        dateDocument: data.dateDocument,
        article: data.article,
        designation: data.designation,
        quantiteCommande: data.quantiteCommande.toFixed(3),
        resteALivrerQte: data.resteALivrerQte.toFixed(3),
        resteAFacturerQte: data.resteAFacturerQte.toFixed(3),
        resteAFacturerVal: data.resteAFacturerVal.toFixed(2),
        resteALivrerVal: data.resteALivrerVal.toFixed(2),
        prixNet: data.prixNet.toFixed(2),
        organisationAchats: data.organisationAchats,
        fournisseur: data.fournisseur,
        division: data.division,
        statut: data.statut,
        migo,
        updatedAt: new Date(),
      })
      .where(eq(supply.id, id))
      .returning();

    if (!rows[0]) {
      return { ok: false, error: "Bon de commande introuvable" };
    }

    revalidatePath("/supply");
    revalidatePath("/dashboard");
    return { ok: true, data: serializeSupply(rows[0]) };
  } catch (error: any) {
    console.error("updateSupplyAction error:", error);
    return {
      ok: false,
      error: error?.message || "Erreur lors de la mise à jour",
    };
  }
}

export async function updateSupplyStatusAction(
  id: string,
  statut: SupplyStatut,
): Promise<ActionResult<SupplyDTO>> {
  try {
    await requireAuth();
    const parsed = supplyStatutEnum.safeParse(statut);
    if (!parsed.success) {
      return { ok: false, error: "Statut invalide" };
    }

    await ensureDatabaseReady();
    const migo = parsed.data === "Traité";

    const rows = await db
      .update(supply)
      .set({
        statut: parsed.data,
        migo,
        updatedAt: new Date(),
      })
      .where(eq(supply.id, id))
      .returning();

    if (!rows[0]) {
      return { ok: false, error: "Bon de commande introuvable" };
    }

    revalidatePath("/supply");
    revalidatePath("/dashboard");
    return { ok: true, data: serializeSupply(rows[0]) };
  } catch (error: any) {
    console.error("updateSupplyStatusAction error:", error);
    return {
      ok: false,
      error: error?.message || "Impossible de mettre à jour le statut",
    };
  }
}

export async function toggleSupplyMigoAction(
  id: string,
  migo: boolean,
): Promise<ActionResult<SupplyDTO>> {
  try {
    await requireAuth();
    await ensureDatabaseReady();
    const rows = await db
      .update(supply)
      .set({ migo, updatedAt: new Date() })
      .where(eq(supply.id, id))
      .returning();

    if (!rows[0]) {
      return { ok: false, error: "Bon de commande introuvable" };
    }

    revalidatePath("/supply");
    revalidatePath("/dashboard");
    return { ok: true, data: serializeSupply(rows[0]) };
  } catch (error: any) {
    console.error("toggleSupplyMigoAction error:", error);
    return {
      ok: false,
      error: error?.message || "Impossible de mettre à jour MIGO",
    };
  }
}

export async function deleteSupplyAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireAuth();
    await ensureDatabaseReady();
    const rows = await db
      .delete(supply)
      .where(eq(supply.id, id))
      .returning({ id: supply.id });

    if (rows.length === 0) {
      return { ok: false, error: "Bon de commande introuvable" };
    }

    revalidatePath("/supply");
    revalidatePath("/dashboard");
    return { ok: true, data: { id } };
  } catch (error: any) {
    console.error("deleteSupplyAction error:", error);
    return {
      ok: false,
      error: error?.message || "Erreur lors de la suppression",
    };
  }
}
