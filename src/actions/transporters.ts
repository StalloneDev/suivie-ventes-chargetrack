"use server";

import { asc, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, ensureDatabaseReady } from "@/db";
import { camions, delivery, transporters } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { serializeCamion, serializeTransporter } from "@/lib/serializers";
import {
  transporterInputSchema,
  type CamionDTO,
  type TransporterDTO,
  type TransporterInput,
} from "@/shared/schema";
import type { ActionResult } from "./auth";

function normalizeMatricule(raw: string): string {
  return raw.trim().toUpperCase();
}

export async function fetchAllTransporters(): Promise<TransporterDTO[]> {
  await ensureDatabaseReady();
  const [tRows, cRows] = await Promise.all([
    db.select().from(transporters).orderBy(asc(transporters.nom)),
    db.select().from(camions).orderBy(asc(camions.matricule)),
  ]);

  const byTransporter = new Map<string, typeof cRows>();
  for (const c of cRows) {
    const list = byTransporter.get(c.transporterId) ?? [];
    list.push(c);
    byTransporter.set(c.transporterId, list);
  }

  return tRows.map((t) =>
    serializeTransporter(t, byTransporter.get(t.id) ?? []),
  );
}

export async function createTransporterAction(
  input: TransporterInput,
): Promise<ActionResult<TransporterDTO>> {
  try {
    await requireAuth();
    const parsed = transporterInputSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.errors.map((e) => e.message).join(", "),
      };
    }

    await ensureDatabaseReady();
    const nom = parsed.data.nom.trim();
    const telephone = parsed.data.telephone?.trim() ?? "";
    const normalizedMatricules = Array.from(
      new Set(
        parsed.data.matricules.map(normalizeMatricule).filter(Boolean),
      ),
    );

    if (normalizedMatricules.length === 0) {
      return {
        ok: false,
        error: "Veuillez saisir au moins un matricule de camion valide.",
      };
    }

    const existingTransporter = await db
      .select({ id: transporters.id })
      .from(transporters)
      .where(eq(transporters.nom, nom))
      .limit(1);

    if (existingTransporter[0]) {
      return {
        ok: false,
        error: `Le transporteur "${nom}" existe déjà.`,
      };
    }

    const existingCamions = await db
      .select({
        matricule: camions.matricule,
        transporterNom: transporters.nom,
      })
      .from(camions)
      .innerJoin(transporters, eq(camions.transporterId, transporters.id))
      .where(inArray(camions.matricule, normalizedMatricules));

    if (existingCamions.length > 0) {
      const conflict = existingCamions[0]!;
      return {
        ok: false,
        error: `Le camion "${conflict.matricule}" est déjà attribué au transporteur "${conflict.transporterNom}". Un camion ne peut avoir qu'un seul transporteur.`,
      };
    }

    const created = await db.transaction(async (tx) => {
      const tRows = await tx
        .insert(transporters)
        .values({ nom, telephone })
        .returning();
      const transporter = tRows[0]!;

      const cRows = await tx
        .insert(camions)
        .values(
          normalizedMatricules.map((matricule) => ({
            transporterId: transporter.id,
            matricule,
          })),
        )
        .returning();

      return serializeTransporter(transporter, cRows);
    });

    revalidatePath("/transporter");
    revalidatePath("/delivery");
    return { ok: true, data: created };
  } catch (error: any) {
    console.error("createTransporterAction error:", error);
    return {
      ok: false,
      error:
        error?.message || "Erreur lors de la création du transporteur",
    };
  }
}

export async function updateTransporterAction(
  id: string,
  input: { nom: string; telephone?: string },
): Promise<ActionResult<TransporterDTO>> {
  try {
    await requireAuth();
    const nom = input.nom?.trim();
    if (!nom) {
      return { ok: false, error: "Le nom du transporteur est requis" };
    }
    const telephone = input.telephone?.trim() ?? "";

    await ensureDatabaseReady();

    const duplicate = await db
      .select({ id: transporters.id })
      .from(transporters)
      .where(eq(transporters.nom, nom))
      .limit(1);

    if (duplicate[0] && duplicate[0].id !== id) {
      return {
        ok: false,
        error: `Un autre transporteur porte déjà le nom "${nom}".`,
      };
    }

    const updated = await db.transaction(async (tx) => {
      const tRows = await tx
        .update(transporters)
        .set({ nom, telephone, updatedAt: new Date() })
        .where(eq(transporters.id, id))
        .returning();

      const t = tRows[0];
      if (!t) return null;

      await tx
        .update(delivery)
        .set({ transporterNom: nom, updatedAt: new Date() })
        .where(eq(delivery.transporterId, id));

      const cRows = await tx
        .select()
        .from(camions)
        .where(eq(camions.transporterId, id))
        .orderBy(asc(camions.matricule));

      return serializeTransporter(t, cRows);
    });

    if (!updated) {
      return { ok: false, error: "Transporteur introuvable" };
    }

    revalidatePath("/transporter");
    revalidatePath("/delivery");
    return { ok: true, data: updated };
  } catch (error: any) {
    console.error("updateTransporterAction error:", error);
    return {
      ok: false,
      error: error?.message || "Impossible de modifier le transporteur",
    };
  }
}

export async function deleteTransporterAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireAuth();
    await ensureDatabaseReady();

    const rows = await db
      .delete(transporters)
      .where(eq(transporters.id, id))
      .returning({ id: transporters.id });

    if (rows.length === 0) {
      return { ok: false, error: "Transporteur introuvable" };
    }

    revalidatePath("/transporter");
    revalidatePath("/delivery");
    return { ok: true, data: { id } };
  } catch (error: any) {
    console.error("deleteTransporterAction error:", error);
    return {
      ok: false,
      error: error?.message || "Impossible de supprimer le transporteur",
    };
  }
}

export async function addCamionAction(input: {
  transporterId: string;
  matricule: string;
}): Promise<ActionResult<CamionDTO>> {
  try {
    await requireAuth();
    const matricule = normalizeMatricule(input.matricule || "");
    if (!matricule) {
      return { ok: false, error: "Le matricule du camion est requis" };
    }

    await ensureDatabaseReady();

    const existing = await db
      .select({
        id: camions.id,
        transporterNom: transporters.nom,
      })
      .from(camions)
      .innerJoin(transporters, eq(camions.transporterId, transporters.id))
      .where(eq(camions.matricule, matricule))
      .limit(1);

    if (existing[0]) {
      return {
        ok: false,
        error: `Le matricule "${matricule}" existe déjà (attribué à "${existing[0].transporterNom}"). Un camion ne peut avoir qu'un seul matricule unique.`,
      };
    }

    const rows = await db
      .insert(camions)
      .values({
        transporterId: input.transporterId,
        matricule,
      })
      .returning();

    revalidatePath("/transporter");
    revalidatePath("/delivery");
    return { ok: true, data: serializeCamion(rows[0]!) };
  } catch (error: any) {
    console.error("addCamionAction error:", error);
    return {
      ok: false,
      error: error?.message || "Impossible d'ajouter ce camion",
    };
  }
}

export async function deleteCamionAction(
  camionId: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireAuth();
    await ensureDatabaseReady();

    const rows = await db
      .delete(camions)
      .where(eq(camions.id, camionId))
      .returning({ id: camions.id });

    if (rows.length === 0) {
      return { ok: false, error: "Camion introuvable" };
    }

    revalidatePath("/transporter");
    revalidatePath("/delivery");
    return { ok: true, data: { id: camionId } };
  } catch (error: any) {
    console.error("deleteCamionAction error:", error);
    return {
      ok: false,
      error: error?.message || "Impossible de supprimer ce camion",
    };
  }
}
