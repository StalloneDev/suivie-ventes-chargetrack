"use server";

import { asc, desc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, ensureDatabaseReady } from "@/db";
import { blJetA1, supply } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { serializeBlJetA1 } from "@/lib/serializers";
import {
  blJetA1InputSchema,
  blJetA1StatutEnum,
  generateBlSchema,
  type BlJetA1DTO,
  type BlJetA1Input,
  type BlJetA1Statut,
  type GenerateBlInput,
  type JetA1StockSummary,
} from "@/shared/schema";
import type { ActionResult } from "./auth";

const JET_A1_SQL_CONDITION = sql`regexp_replace(upper(${supply.designation}), '[^A-Z0-9]', '', 'g') LIKE '%JETA1%'`;

function isJetA1Designation(designation: string): boolean {
  return designation
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .includes("JETA1");
}

export async function fetchAllBlJetA1(): Promise<BlJetA1DTO[]> {
  await ensureDatabaseReady();
  const rows = await db
    .select()
    .from(blJetA1)
    .orderBy(desc(blJetA1.dateBl), desc(blJetA1.createdAt));
  return rows.map(serializeBlJetA1);
}

export async function fetchBlJetA1ById(
  id: string,
): Promise<BlJetA1DTO | null> {
  await ensureDatabaseReady();
  const rows = await db
    .select()
    .from(blJetA1)
    .where(eq(blJetA1.id, id))
    .limit(1);
  return rows[0] ? serializeBlJetA1(rows[0]) : null;
}

export async function fetchJetA1StockSummary(): Promise<JetA1StockSummary> {
  await ensureDatabaseReady();
  const rows = await db
    .select()
    .from(supply)
    .where(JET_A1_SQL_CONDITION)
    .orderBy(
      asc(supply.dateDocument),
      asc(supply.createdAt),
      asc(supply.documentAchat),
    );

  const activeLots = rows
    .filter((r) => isJetA1Designation(r.designation))
    .map((r) => ({
      id: r.id,
      documentAchat: r.documentAchat,
      dateDocument: String(r.dateDocument),
      quantiteCommande: Number(r.quantiteCommande) || 0,
      resteALivrerQte:
        r.statut === "Traité" ? 0 : Math.max(0, Number(r.resteALivrerQte) || 0),
      statut: r.statut,
    }));

  const availableLots = activeLots.filter((l) => l.resteALivrerQte > 0);
  const totalDisponible = availableLots.reduce(
    (sum, l) => sum + l.resteALivrerQte,
    0,
  );

  return {
    totalDisponible,
    lotsCount: availableLots.length,
    lots: activeLots,
  };
}

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function deductJetA1FromSupply(tx: DbTx, amountToDeduct: number) {
  if (amountToDeduct <= 0) return;

  const rows = await tx
    .select()
    .from(supply)
    .where(JET_A1_SQL_CONDITION)
    .orderBy(
      asc(supply.dateDocument),
      asc(supply.createdAt),
      asc(supply.documentAchat),
    );

  const eligible = rows.filter(
    (r) =>
      isJetA1Designation(r.designation) &&
      r.statut !== "Traité" &&
      (Number(r.resteALivrerQte) || 0) > 0,
  );

  const totalAvailable = eligible.reduce(
    (sum, r) => sum + (Number(r.resteALivrerQte) || 0),
    0,
  );

  if (amountToDeduct > totalAvailable + 0.001) {
    throw new Error(
      `Stock JET A1 insuffisant dans Supply (disponible : ${totalAvailable.toLocaleString("fr-FR")} L, demandé : ${amountToDeduct.toLocaleString("fr-FR")} L).`,
    );
  }

  let remaining = amountToDeduct;

  for (const lot of eligible) {
    if (remaining <= 0.0001) break;
    const currentReste = Number(lot.resteALivrerQte) || 0;
    if (currentReste <= 0) continue;

    const take = Math.min(currentReste, remaining);
    const nextReste = Math.max(0, currentReste - take);
    const isNowZero = nextReste <= 0.0005;

    await tx
      .update(supply)
      .set({
        resteALivrerQte: isNowZero ? "0.000" : nextReste.toFixed(3),
        ...(isNowZero
          ? {
              statut: "Traité",
              migo: true,
              resteALivrerVal: "0.00",
            }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(supply.id, lot.id));

    remaining -= take;
  }
}

async function restoreJetA1ToSupply(tx: DbTx, amountToRestore: number) {
  if (amountToRestore <= 0) return;

  const rows = await tx
    .select()
    .from(supply)
    .where(JET_A1_SQL_CONDITION)
    .orderBy(
      desc(supply.dateDocument),
      desc(supply.createdAt),
      desc(supply.documentAchat),
    );

  let remaining = amountToRestore;

  for (const lot of rows) {
    if (remaining <= 0.0001) break;
    if (!isJetA1Designation(lot.designation)) continue;

    const maxCmd = Number(lot.quantiteCommande) || 0;
    const currentReste = Number(lot.resteALivrerQte) || 0;
    const capacity = Math.max(0, maxCmd - currentReste);
    if (capacity <= 0) continue;

    const addBack = Math.min(capacity, remaining);
    const nextReste = currentReste + addBack;

    await tx
      .update(supply)
      .set({
        resteALivrerQte: nextReste.toFixed(3),
        ...(lot.statut === "Traité" && nextReste > 0
          ? { statut: "Déposé", migo: false }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(supply.id, lot.id));

    remaining -= addBack;
  }
}

export async function createBlJetA1Action(
  input: BlJetA1Input,
): Promise<ActionResult<BlJetA1DTO>> {
  try {
    await requireAuth();
    const parsed = blJetA1InputSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.errors.map((e) => e.message).join(", "),
      };
    }

    await ensureDatabaseReady();
    const data = parsed.data;

    const created = await db.transaction(async (tx) => {
      await deductJetA1FromSupply(tx, data.quantite);

      const rows = await tx
        .insert(blJetA1)
        .values({
          dateBl: data.dateBl,
          code: data.code,
          description: data.description,
          quantite: data.quantite.toFixed(3),
          camions: data.camions,
          statut: data.statut,
          traite: Boolean(data.traite),
          numeroBordereau: "",
          numeroBc: "",
          blGenerated: false,
        })
        .returning();

      return rows[0]!;
    });

    revalidatePath("/bl-jet-a1");
    revalidatePath("/supply");
    revalidatePath("/dashboard");
    return { ok: true, data: serializeBlJetA1(created) };
  } catch (error: any) {
    console.error("createBlJetA1Action error:", error);
    return {
      ok: false,
      error:
        error?.message || "Erreur lors de l'enregistrement du BL JET A1",
    };
  }
}

export async function updateBlJetA1Action(
  id: string,
  input: BlJetA1Input,
): Promise<ActionResult<BlJetA1DTO>> {
  try {
    await requireAuth();
    const parsed = blJetA1InputSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.errors.map((e) => e.message).join(", "),
      };
    }

    await ensureDatabaseReady();
    const data = parsed.data;

    const updated = await db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(blJetA1)
        .where(eq(blJetA1.id, id))
        .limit(1);
      const existing = existingRows[0];
      if (!existing) {
        throw new Error("Enregistrement BL JET A1 introuvable");
      }

      const oldQty = Number(existing.quantite) || 0;
      const delta = data.quantite - oldQty;
      if (delta > 0.0005) {
        await deductJetA1FromSupply(tx, delta);
      } else if (delta < -0.0005) {
        await restoreJetA1ToSupply(tx, Math.abs(delta));
      }

      const rows = await tx
        .update(blJetA1)
        .set({
          dateBl: data.dateBl,
          code: data.code,
          description: data.description,
          quantite: data.quantite.toFixed(3),
          camions: data.camions,
          statut: data.statut,
          traite: Boolean(data.traite),
          // Modifying the record unlocks BL regeneration once again
          blGenerated: false,
          updatedAt: new Date(),
        })
        .where(eq(blJetA1.id, id))
        .returning();

      return rows[0]!;
    });

    revalidatePath("/bl-jet-a1");
    revalidatePath(`/bl-jet-a1/${id}/bordereau`);
    revalidatePath("/supply");
    revalidatePath("/dashboard");
    return { ok: true, data: serializeBlJetA1(updated) };
  } catch (error: any) {
    console.error("updateBlJetA1Action error:", error);
    return {
      ok: false,
      error: error?.message || "Erreur lors de la modification",
    };
  }
}

export async function updateBlJetA1StatusAction(
  id: string,
  statut: BlJetA1Statut,
): Promise<ActionResult<BlJetA1DTO>> {
  try {
    await requireAuth();
    const parsed = blJetA1StatutEnum.safeParse(statut);
    if (!parsed.success) {
      return { ok: false, error: "Statut invalide" };
    }

    await ensureDatabaseReady();
    const rows = await db
      .update(blJetA1)
      .set({ statut: parsed.data, updatedAt: new Date() })
      .where(eq(blJetA1.id, id))
      .returning();

    if (!rows[0]) {
      return { ok: false, error: "Enregistrement BL JET A1 introuvable" };
    }

    revalidatePath("/bl-jet-a1");
    return { ok: true, data: serializeBlJetA1(rows[0]) };
  } catch (error: any) {
    console.error("updateBlJetA1StatusAction error:", error);
    return {
      ok: false,
      error: error?.message || "Impossible de mettre à jour le statut",
    };
  }
}

export async function toggleBlJetA1TraiteAction(
  id: string,
  traite: boolean,
): Promise<ActionResult<BlJetA1DTO>> {
  try {
    await requireAuth();
    await ensureDatabaseReady();
    const rows = await db
      .update(blJetA1)
      .set({ traite: Boolean(traite), updatedAt: new Date() })
      .where(eq(blJetA1.id, id))
      .returning();

    if (!rows[0]) {
      return { ok: false, error: "Enregistrement BL JET A1 introuvable" };
    }

    revalidatePath("/bl-jet-a1");
    return { ok: true, data: serializeBlJetA1(rows[0]) };
  } catch (error: any) {
    console.error("toggleBlJetA1TraiteAction error:", error);
    return {
      ok: false,
      error: error?.message || "Impossible de mettre à jour Traité",
    };
  }
}

export async function generateBlJetA1Action(
  id: string,
  input: GenerateBlInput,
): Promise<ActionResult<BlJetA1DTO>> {
  try {
    await requireAuth();
    const parsed = generateBlSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.errors.map((e) => e.message).join(", "),
      };
    }

    await ensureDatabaseReady();

    const updated = await db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(blJetA1)
        .where(eq(blJetA1.id, id))
        .limit(1);
      const existing = existingRows[0];

      if (!existing) {
        throw new Error("Enregistrement BL JET A1 introuvable");
      }
      if (existing.blGenerated) {
        throw new Error(
          "Un bordereau a déjà été généré pour cet enregistrement. Modifiez d'abord la ligne pour pouvoir le régénérer.",
        );
      }

      const rows = await tx
        .update(blJetA1)
        .set({
          numeroBordereau: parsed.data.numeroBordereau,
          numeroBc: parsed.data.numeroBc,
          blGenerated: true,
          updatedAt: new Date(),
        })
        .where(eq(blJetA1.id, id))
        .returning();

      return rows[0]!;
    });

    revalidatePath("/bl-jet-a1");
    revalidatePath(`/bl-jet-a1/${id}/bordereau`);
    return { ok: true, data: serializeBlJetA1(updated) };
  } catch (error: any) {
    console.error("generateBlJetA1Action error:", error);
    return {
      ok: false,
      error: error?.message || "Impossible de générer le bordereau",
    };
  }
}

export async function deleteBlJetA1Action(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireAuth();
    await ensureDatabaseReady();

    await db.transaction(async (tx) => {
      const deletedRows = await tx
        .delete(blJetA1)
        .where(eq(blJetA1.id, id))
        .returning();
      const deleted = deletedRows[0];
      if (!deleted) {
        throw new Error("Enregistrement BL JET A1 introuvable");
      }

      const qty = Number(deleted.quantite) || 0;
      if (qty > 0) {
        await restoreJetA1ToSupply(tx, qty);
      }
    });

    revalidatePath("/bl-jet-a1");
    revalidatePath("/supply");
    revalidatePath("/dashboard");
    return { ok: true, data: { id } };
  } catch (error: any) {
    console.error("deleteBlJetA1Action error:", error);
    return {
      ok: false,
      error: error?.message || "Erreur lors de la suppression",
    };
  }
}
