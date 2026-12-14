"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Truck,
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Phone,
  Loader2,
} from "lucide-react";
import type { TransporterDTO } from "@/shared/schema";
import {
  addCamionAction,
  createTransporterAction,
  deleteCamionAction,
  deleteTransporterAction,
  updateTransporterAction,
} from "@/actions/transporters";
import { ProtectedNav } from "@/components/protected-nav";
import { StatCard } from "@/components/stat-card";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";

interface TransporterClientProps {
  initialTransporters: TransporterDTO[];
  username: string;
}

export function TransporterClient({
  initialTransporters,
  username,
}: TransporterClientProps) {
  const { toast } = useToast();
  const router = useRouter();
  const [transportersList, setTransportersList] =
    useState<TransporterDTO[]>(initialTransporters);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setTransportersList(initialTransporters);
  }, [initialTransporters]);

  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<TransporterDTO | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TransporterDTO | null>(null);

  const [formNom, setFormNom] = useState("");
  const [formTelephone, setFormTelephone] = useState("");
  const [formMatricules, setFormMatricules] = useState<string[]>([""]);

  const [newCamionInputs, setNewCamionInputs] = useState<
    Record<string, string>
  >({});

  const openCreate = () => {
    setEditing(null);
    setFormNom("");
    setFormTelephone("");
    setFormMatricules([""]);
    setDialogOpen(true);
  };

  const openEdit = (t: TransporterDTO) => {
    setEditing(t);
    setFormNom(t.nom);
    setFormTelephone(t.telephone);
    setFormMatricules([]);
    setDialogOpen(true);
  };

  const handleSaveTransporter = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      if (editing) {
        const res = await updateTransporterAction(editing.id, {
          nom: formNom,
          telephone: formTelephone,
        });
        if (!res.ok) {
          toast({
            title: "Erreur",
            description: res.error,
            variant: "destructive",
          });
          return;
        }
        setTransportersList((prev) =>
          prev.map((x) => (x.id === res.data.id ? res.data : x)),
        );
        toast({
          title: "Transporteur modifié",
          description: `"${res.data.nom}" mis à jour.`,
        });
        setDialogOpen(false);
        router.refresh();
      } else {
        const cleaned = formMatricules
          .map((m) => m.trim().toUpperCase())
          .filter(Boolean);
        if (cleaned.length === 0) {
          toast({
            title: "Matricule requis",
            description: "Ajoutez au moins un numéro de matricule camion.",
            variant: "destructive",
          });
          return;
        }
        const res = await createTransporterAction({
          nom: formNom,
          telephone: formTelephone,
          matricules: cleaned,
        });
        if (!res.ok) {
          toast({
            title: "Erreur",
            description: res.error,
            variant: "destructive",
          });
          return;
        }
        setTransportersList((prev) =>
          [...prev, res.data].sort((a, b) => a.nom.localeCompare(b.nom)),
        );
        toast({
          title: "Transporteur ajouté",
          description: `"${res.data.nom}" enregistré avec ${res.data.camions.length} camion(s).`,
        });
        setDialogOpen(false);
        router.refresh();
      }
    });
  };

  const handleAddCamion = (transporterId: string) => {
    const raw = (newCamionInputs[transporterId] || "").trim().toUpperCase();
    if (!raw) return;

    startTransition(async () => {
      const res = await addCamionAction({ transporterId, matricule: raw });
      if (!res.ok) {
        toast({
          title: "Matricule refusé",
          description: res.error,
          variant: "destructive",
        });
        return;
      }

      setTransportersList((prev) =>
        prev.map((t) =>
          t.id === transporterId
            ? {
                ...t,
                camions: [...t.camions, res.data].sort((a, b) =>
                  a.matricule.localeCompare(b.matricule),
                ),
              }
            : t,
        ),
      );
      setNewCamionInputs((prev) => ({ ...prev, [transporterId]: "" }));
      toast({
        title: "Camion ajouté",
        description: `Matricule ${res.data.matricule} ajouté.`,
      });
      router.refresh();
    });
  };

  const handleRemoveCamion = (transporterId: string, camionId: string) => {
    startTransition(async () => {
      const res = await deleteCamionAction(camionId);
      if (!res.ok) {
        toast({
          title: "Erreur",
          description: res.error,
          variant: "destructive",
        });
        return;
      }
      setTransportersList((prev) =>
        prev.map((t) =>
          t.id === transporterId
            ? { ...t, camions: t.camions.filter((c) => c.id !== camionId) }
            : t,
        ),
      );
      toast({
        title: "Camion retiré",
        description: "Le matricule a été supprimé.",
      });
      router.refresh();
    });
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);

    startTransition(async () => {
      const res = await deleteTransporterAction(target.id);
      if (!res.ok) {
        toast({
          title: "Erreur",
          description: res.error,
          variant: "destructive",
        });
        return;
      }
      setTransportersList((prev) => prev.filter((t) => t.id !== target.id));
      toast({
        title: "Transporteur supprimé",
        description: `"${target.nom}" a été supprimé.`,
      });
      router.refresh();
    });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return transportersList;
    return transportersList.filter(
      (t) =>
        t.nom.toLowerCase().includes(q) ||
        t.telephone.toLowerCase().includes(q) ||
        t.camions.some((c) => c.matricule.toLowerCase().includes(q)),
    );
  }, [transportersList, search]);

  const totalCamions = useMemo(
    () => transportersList.reduce((sum, t) => sum + t.camions.length, 0),
    [transportersList],
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/5 via-background to-accent/5">
      <ProtectedNav
        username={username}
        title="Transporter — Transporteurs & Camions"
        subtitle="Un transporteur peut avoir plusieurs camions ; chaque matricule est unique"
        icon={<Truck className="h-5 w-5 text-primary" />}
      />

      <main className="container mx-auto max-w-screen-2xl px-6 py-8 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard
            title="Transporteurs"
            value={transportersList.length}
            icon={Truck}
            description="Transporteurs enregistrés"
            tone="orange"
          />
          <StatCard
            title="Camions (Matricules)"
            value={totalCamions}
            icon={Truck}
            description="Matricules uniques en flotte"
            tone="blue"
          />
          <StatCard
            title="Moyenne camions / transporteur"
            value={
              transportersList.length > 0
                ? (totalCamions / transportersList.length).toFixed(1)
                : "0"
            }
            icon={Truck}
            description="Capacité moyenne"
            tone="green"
          />
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <CardTitle>Répertoire des Transporteurs &amp; Camions</CardTitle>
                <CardDescription>
                  Ces transporteurs et matricules sont directement sélectionnables
                  sur chaque ligne du menu Delivery.
                </CardDescription>
              </div>
              <Button size="sm" onClick={openCreate}>
                <Plus className="mr-2 h-4 w-4" />
                Nouveau Transporter
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="relative max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Rechercher par nom ou matricule camion..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>

            {filtered.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground border rounded-lg">
                Aucun transporteur trouvé. Cliquez sur « Nouveau Transporter »
                pour en ajouter un avec ses camions.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filtered.map((t) => (
                  <Card key={t.id} className="flex flex-col justify-between">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <CardTitle className="text-base">{t.nom}</CardTitle>
                          {t.telephone && (
                            <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                              <Phone className="h-3 w-3" />
                              {t.telephone}
                            </p>
                          )}
                        </div>
                        <div className="flex gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEdit(t)}
                            title="Modifier"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeleteTarget(t)}
                            title="Supprimer"
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground mb-2">
                          Camions ({t.camions.length})
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {t.camions.length === 0 ? (
                            <span className="text-xs text-muted-foreground">
                              Aucun camion associé
                            </span>
                          ) : (
                            t.camions.map((c) => (
                              <Badge
                                key={c.id}
                                variant="secondary"
                                className="font-mono gap-1.5 pr-1"
                              >
                                {c.matricule}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRemoveCamion(t.id, c.id)
                                  }
                                  disabled={isPending}
                                  className="rounded-full hover:bg-destructive/20 p-0.5"
                                  title="Retirer ce camion"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </Badge>
                            ))
                          )}
                        </div>
                      </div>

                      <div className="flex gap-2 pt-2 border-t">
                        <Input
                          placeholder="Nouveau matricule (ex: AB-1234-RB)"
                          value={newCamionInputs[t.id] ?? ""}
                          onChange={(e) =>
                            setNewCamionInputs((prev) => ({
                              ...prev,
                              [t.id]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleAddCamion(t.id);
                            }
                          }}
                          className="h-8 text-xs font-mono uppercase"
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 px-3"
                          disabled={
                            isPending || !(newCamionInputs[t.id] || "").trim()
                          }
                          onClick={() => handleAddCamion(t.id)}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </main>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Modifier le transporteur" : "Nouveau Transporteur"}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? "Modifiez le nom ou le contact du transporteur. Les camions se gèrent directement sur sa fiche."
                : "Ajoutez le transporteur et ses numéros de matricule camions (chaque matricule doit être unique)."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveTransporter} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Nom du transporteur *</Label>
              <Input
                value={formNom}
                onChange={(e) => setFormNom(e.target.value)}
                placeholder="Ex: TRANS BENIN SARL"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>Téléphone (optionnel)</Label>
              <Input
                value={formTelephone}
                onChange={(e) => setFormTelephone(e.target.value)}
                placeholder="Ex: +229 01 97 00 00 00"
              />
            </div>

            {!editing && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Numéros de matricule des camions *</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setFormMatricules((prev) => [...prev, ""])}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    Ajouter un camion
                  </Button>
                </div>
                <div className="space-y-2">
                  {formMatricules.map((m, idx) => (
                    <div key={idx} className="flex gap-2">
                      <Input
                        value={m}
                        onChange={(e) =>
                          setFormMatricules((prev) =>
                            prev.map((val, i) =>
                              i === idx ? e.target.value : val,
                            ),
                          )
                        }
                        placeholder={`Matricule camion #${idx + 1} (ex: BJ-4521-RB)`}
                        className="font-mono uppercase"
                      />
                      {formMatricules.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            setFormMatricules((prev) =>
                              prev.filter((_, i) => i !== idx),
                            )
                          }
                        >
                          <X className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={isPending}
              >
                Annuler
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                {editing ? "Enregistrer" : "Créer"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer ce transporteur ?</AlertDialogTitle>
            <AlertDialogDescription>
              Le transporteur <strong>{deleteTarget?.nom}</strong> et ses{" "}
              {deleteTarget?.camions.length ?? 0} camion(s) seront supprimés.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
