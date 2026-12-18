"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Download,
  FileText,
  Fuel,
  Package,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import type {
  BlJetA1DTO,
  BlJetA1Statut,
  JetA1StockSummary,
} from "@/shared/schema";
import {
  deleteBlJetA1Action,
  toggleBlJetA1TraiteAction,
  updateBlJetA1StatusAction,
} from "@/actions/bl-jet-a1";
import { ProtectedNav } from "@/components/protected-nav";
import { SearchInput } from "@/components/search-input";
import { StatCard } from "@/components/stat-card";
import { BlJetA1FormDialog } from "@/components/bl-jet-a1-form-dialog";
import { BlGenerateDialog } from "@/components/bl-generate-dialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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

interface BlJetA1ClientProps {
  initialItems: BlJetA1DTO[];
  initialStock: JetA1StockSummary;
  username: string;
}

const fmtNum = (val: string | number, decimals = 0) => {
  const n = typeof val === "string" ? parseFloat(val) : val;
  if (!Number.isFinite(n)) return "0";
  return n.toLocaleString("fr-FR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
};

const fmtDate = (val: string) => {
  if (!val) return "—";
  const d = new Date(`${val.slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? val : d.toLocaleDateString("fr-FR");
};

const statusBadgeClass = (statut: BlJetA1Statut) => {
  return statut === "Livré"
    ? "bg-green-600 text-white hover:bg-green-700"
    : "bg-amber-500 text-white hover:bg-amber-600";
};

export function BlJetA1Client({
  initialItems,
  initialStock,
  username,
}: BlJetA1ClientProps) {
  const { toast } = useToast();
  const router = useRouter();
  const [items, setItems] = useState<BlJetA1DTO[]>(initialItems);
  const [stock, setStock] = useState<JetA1StockSummary>(initialStock);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  useEffect(() => {
    setStock(initialStock);
  }, [initialStock]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<BlJetA1DTO | undefined>();
  const [generateTarget, setGenerateTarget] = useState<BlJetA1DTO | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BlJetA1DTO | null>(null);

  const [search, setSearch] = useState("");
  const [filterStatut, setFilterStatut] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(4);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const matchSearch =
        q === "" ||
        item.code.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.camions.toLowerCase().includes(q) ||
        item.numeroBordereau.toLowerCase().includes(q) ||
        item.numeroBc.toLowerCase().includes(q);
      const matchStatut =
        filterStatut === "all" || item.statut === filterStatut;
      return matchSearch && matchStatut;
    });
  }, [items, search, filterStatut]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = useMemo(
    () => filtered.slice((page - 1) * pageSize, page * pageSize),
    [filtered, page, pageSize],
  );

  useEffect(() => {
    setPage(1);
  }, [search, filterStatut]);

  const stats = useMemo(() => {
    const totalLivree = filtered.reduce(
      (s, i) => s + (parseFloat(i.quantite) || 0),
      0,
    );
    const enAttenteCount = filtered.filter(
      (i) => i.statut === "En attente",
    ).length;
    const generatedCount = filtered.filter((i) => i.blGenerated).length;
    const traiteCount = filtered.filter((i) => i.traite).length;

    return {
      totalDocs: filtered.length,
      totalLivree,
      enAttenteCount,
      generatedCount,
      traiteCount,
    };
  }, [filtered]);

  const handleStatusChange = (item: BlJetA1DTO, newStatut: BlJetA1Statut) => {
    setItems((prev) =>
      prev.map((x) => (x.id === item.id ? { ...x, statut: newStatut } : x)),
    );

    startTransition(async () => {
      const result = await updateBlJetA1StatusAction(item.id, newStatut);
      if (!result.ok) {
        setItems((prev) => prev.map((x) => (x.id === item.id ? item : x)));
        toast({
          title: "Erreur",
          description: result.error,
          variant: "destructive",
        });
        return;
      }
      router.refresh();
    });
  };

  const handleTraiteToggle = (item: BlJetA1DTO) => {
    const nextTraite = !item.traite;
    setItems((prev) =>
      prev.map((x) => (x.id === item.id ? { ...x, traite: nextTraite } : x)),
    );

    startTransition(async () => {
      const result = await toggleBlJetA1TraiteAction(item.id, nextTraite);
      if (!result.ok) {
        setItems((prev) => prev.map((x) => (x.id === item.id ? item : x)));
        toast({
          title: "Erreur",
          description: result.error,
          variant: "destructive",
        });
        return;
      }
      router.refresh();
    });
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);

    startTransition(async () => {
      const result = await deleteBlJetA1Action(target.id);
      if (!result.ok) {
        toast({
          title: "Erreur",
          description: result.error,
          variant: "destructive",
        });
        return;
      }
      setItems((prev) => prev.filter((x) => x.id !== target.id));
      toast({
        title: "Enregistrement supprimé",
        description: `${fmtNum(target.quantite)} L restitués au stock Supply JET A1.`,
      });
      router.refresh();
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/5 via-background to-accent/5">
      <ProtectedNav
        username={username}
        title="BL JET A1 — Bordereaux de livraison"
        subtitle="Suivi du stock Supply JET A1 (FIFO) et génération des bordereaux MRS"
        icon={<Fuel className="h-5 w-5 text-primary" />}
      />

      <main className="container mx-auto max-w-screen-2xl px-6 py-8 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Quantité totale JET A1 disponible"
            value={`${fmtNum(stock.totalDisponible)} L`}
            icon={Fuel}
            description={`${stock.lotsCount} bon(s) Supply actif(s)`}
            tone="blue"
          />
          <StatCard
            title="Enregistrements BL JET A1"
            value={stats.totalDocs}
            icon={Package}
            description={`${stats.enAttenteCount} en attente`}
            tone="orange"
          />
          <StatCard
            title="Quantité JET A1 enregistrée"
            value={`${fmtNum(stats.totalLivree)} L`}
            icon={FileText}
            description="Cumul des bordereaux listés"
            tone="brown"
          />
          <StatCard
            title="Bordereaux générés"
            value={stats.generatedCount}
            icon={Check}
            description={`${stats.traiteCount} marqué(s) Traité`}
            tone="green"
          />
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <CardTitle>Bordereaux de livraison JET A1</CardTitle>
                <CardDescription>
                  Chaque nouvel enregistrement déduit automatiquement la
                  quantité du reste à livrer Supply (en priorité sur l'ancien
                  reliquat) et passe le bon à « Traité » dès qu'il atteint 0.
                </CardDescription>
              </div>
              <Button
                size="sm"
                onClick={() => {
                  setEditingItem(undefined);
                  setDialogOpen(true);
                }}
              >
                <Plus className="mr-2 h-4 w-4" />
                Nouveau
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="flex flex-col md:flex-row gap-3">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Rechercher par code, description, camion, N° bordereau ou BC..."
                className="flex-1"
              />
              <Select value={filterStatut} onValueChange={setFilterStatut}>
                <SelectTrigger className="w-full md:w-[180px]">
                  <SelectValue placeholder="Statut" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les statuts</SelectItem>
                  <SelectItem value="En attente">En attente</SelectItem>
                  <SelectItem value="Livré">Livré</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="border rounded-lg overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-[115px]">Date</TableHead>
                    <TableHead className="min-w-[80px]">Code</TableHead>
                    <TableHead className="min-w-[150px]">Description</TableHead>
                    <TableHead className="min-w-[130px] text-right">
                      Quantité
                    </TableHead>
                    <TableHead className="min-w-[210px]">Camions</TableHead>
                    <TableHead className="min-w-[145px]">Statut</TableHead>
                    <TableHead className="min-w-[80px] text-center">
                      Traité
                    </TableHead>
                    <TableHead className="min-w-[180px] text-center">
                      Bordereau BL
                    </TableHead>
                    <TableHead className="min-w-[95px] text-center">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginated.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={9}
                        className="text-center py-8 text-muted-foreground"
                      >
                        Aucun enregistrement BL JET A1. Cliquez sur « Nouveau »
                        pour en créer un.
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginated.map((item) => (
                      <TableRow
                        key={item.id}
                        className={
                          item.traite
                            ? "bg-green-50/40 dark:bg-green-950/20"
                            : ""
                        }
                      >
                        <TableCell>{fmtDate(item.dateBl)}</TableCell>
                        <TableCell className="font-mono font-semibold">
                          {item.code}
                        </TableCell>
                        <TableCell className="font-medium">
                          {item.description}
                        </TableCell>
                        <TableCell className="text-right tabular-nums font-semibold">
                          {fmtNum(item.quantite)} L
                        </TableCell>
                        <TableCell className="font-mono text-xs sm:text-sm">
                          {item.camions}
                        </TableCell>
                        <TableCell>
                          <Select
                            value={item.statut}
                            onValueChange={(val) =>
                              handleStatusChange(item, val as BlJetA1Statut)
                            }
                            disabled={isPending}
                          >
                            <SelectTrigger className="h-8 w-[130px] text-xs">
                              <Badge className={statusBadgeClass(item.statut)}>
                                {item.statut}
                              </Badge>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="En attente">
                                En attente
                              </SelectItem>
                              <SelectItem value="Livré">Livré</SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="text-center">
                          <button
                            type="button"
                            onClick={() => handleTraiteToggle(item)}
                            disabled={isPending}
                            className={`h-6 w-6 rounded border inline-flex items-center justify-center transition-colors cursor-pointer ${
                              item.traite
                                ? "bg-green-600 border-green-600 text-white"
                                : "bg-background border-gray-300 hover:border-gray-400"
                            }`}
                            title={item.traite ? "Traité" : "Non traité"}
                          >
                            {item.traite && <Check className="h-4 w-4" />}
                          </button>
                        </TableCell>
                        <TableCell className="text-center">
                          {item.blGenerated ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1.5 border-green-600 text-green-700 hover:bg-green-50 dark:text-green-400"
                              onClick={() =>
                                window.open(
                                  `/bl-jet-a1/${item.id}/bordereau`,
                                  "_blank",
                                  "noopener,noreferrer",
                                )
                              }
                              title={`BL N° ${item.numeroBordereau} / BC N° ${item.numeroBc}`}
                            >
                              <Download className="h-3.5 w-3.5" />
                              Télécharger
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="default"
                              className="gap-1.5"
                              onClick={() => setGenerateTarget(item)}
                              disabled={isPending}
                            >
                              <FileText className="h-3.5 w-3.5" />
                              Générer BL
                            </Button>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setEditingItem(item);
                                setDialogOpen(true);
                              }}
                              title="Modifier (permet aussi de régénérer le BL)"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setDeleteTarget(item)}
                              title="Supprimer"
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
              <div className="text-sm text-muted-foreground">
                Page {page} sur {totalPages} • {filtered.length}{" "}
                enregistrement(s)
              </div>
              <div className="flex items-center gap-2">
                <Select
                  value={String(pageSize)}
                  onValueChange={(v) => {
                    setPageSize(Number(v));
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-[120px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="4">4 / page</SelectItem>
                    <SelectItem value="10">10 / page</SelectItem>
                    <SelectItem value="15">15 / page</SelectItem>
                    <SelectItem value="30">30 / page</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                >
                  Précédent
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                >
                  Suivant
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </main>

      <BlJetA1FormDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditingItem(undefined);
        }}
        item={editingItem}
        availableStock={stock.totalDisponible}
        onSaved={(saved) => {
          setItems((prev) => {
            const exists = prev.some((x) => x.id === saved.id);
            return exists
              ? prev.map((x) => (x.id === saved.id ? saved : x))
              : [saved, ...prev];
          });
        }}
      />

      <BlGenerateDialog
        open={!!generateTarget}
        onOpenChange={(open) => {
          if (!open) setGenerateTarget(null);
        }}
        item={generateTarget}
        onGenerated={(updated) => {
          setItems((prev) =>
            prev.map((x) => (x.id === updated.id ? updated : x)),
          );
        }}
      />

      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmer la suppression</AlertDialogTitle>
            <AlertDialogDescription>
              Voulez-vous vraiment supprimer cet enregistrement JET A1 de{" "}
              <strong>{fmtNum(deleteTarget?.quantite ?? 0)} L</strong> ? La
              quantité sera restituée au reste à livrer Supply.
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
