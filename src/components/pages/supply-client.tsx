"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Package,
  Plus,
  Upload,
  FileSpreadsheet,
  Pencil,
  Trash2,
  Check,
  Loader2,
} from "lucide-react";
import type { SupplyDTO, SupplyStatut } from "@/shared/schema";
import {
  deleteSupplyAction,
  importSupplyAction,
  toggleSupplyMigoAction,
  updateSupplyStatusAction,
} from "@/actions/supply";
import { parseBonDeCommandeWorkbook } from "@/lib/excel-parsers";
import { exportSupplyExcel } from "@/lib/excel-export";
import { compareDocNumberDesc } from "@/lib/utils";
import { ProtectedNav } from "@/components/protected-nav";
import { SearchInput } from "@/components/search-input";
import { StatCard } from "@/components/stat-card";
import { SupplyFormDialog } from "@/components/supply-form-dialog";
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

interface SupplyClientProps {
  initialItems: SupplyDTO[];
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

const statusBadgeClass = (statut: SupplyStatut) => {
  switch (statut) {
    case "Traité":
      return "bg-green-600 text-white hover:bg-green-700";
    case "Déposé":
      return "bg-blue-600 text-white hover:bg-blue-700";
    default:
      return "bg-amber-500 text-white hover:bg-amber-600";
  }
};

export function SupplyClient({ initialItems, username }: SupplyClientProps) {
  const { toast } = useToast();
  const router = useRouter();
  const [items, setItems] = useState<SupplyDTO[]>(initialItems);
  const [isPending, startTransition] = useTransition();
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<SupplyDTO | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<SupplyDTO | null>(null);

  const [search, setSearch] = useState("");
  const [filterDocumentAchat, setFilterDocumentAchat] = useState("");
  const [filterStatut, setFilterStatut] = useState("all");
  const [filterProduit, setFilterProduit] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const designations = useMemo(
    () => Array.from(new Set(items.map((i) => i.designation))).sort(),
    [items],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const docQ = filterDocumentAchat.trim().toLowerCase();
    return items
      .filter((item) => {
        const matchSearch =
          q === "" ||
          item.documentAchat.toLowerCase().includes(q) ||
          item.article.toLowerCase().includes(q) ||
          item.designation.toLowerCase().includes(q) ||
          item.fournisseur.toLowerCase().includes(q);
        const matchDocAchat =
          docQ === "" || item.documentAchat.toLowerCase().includes(docQ);
        const matchStatut =
          filterStatut === "all" || item.statut === filterStatut;
        const matchProduit =
          filterProduit === "all" || item.designation === filterProduit;
        return matchSearch && matchDocAchat && matchStatut && matchProduit;
      })
      .sort((a, b) => compareDocNumberDesc(a.documentAchat, b.documentAchat));
  }, [items, search, filterDocumentAchat, filterStatut, filterProduit]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = useMemo(
    () => filtered.slice((page - 1) * pageSize, page * pageSize),
    [filtered, page, pageSize],
  );

  useEffect(() => {
    setPage(1);
  }, [search, filterDocumentAchat, filterStatut, filterProduit]);

  const stats = useMemo(() => {
    const totalQte = filtered.reduce(
      (s, i) => s + (parseFloat(i.quantiteCommande) || 0),
      0,
    );
    const resteALivrer = filtered.reduce(
      (s, i) =>
        s +
        (i.statut === "Traité" || i.migo
          ? 0
          : parseFloat(i.resteALivrerQte) || 0),
      0,
    );
    const migoCount = filtered.filter((i) => i.migo).length;
    const enAttenteCount = filtered.filter(
      (i) => i.statut === "En attente",
    ).length;

    return {
      totalDocs: filtered.length,
      totalQte,
      resteALivrer,
      migoCount,
      enAttenteCount,
    };
  }, [filtered]);

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    try {
      const buffer = await file.arrayBuffer();
      const parsedItems = parseBonDeCommandeWorkbook(buffer);

      if (parsedItems.length === 0) {
        toast({
          title: "Fichier vide",
          description:
            "Aucune ligne de bon de commande valide trouvée dans le fichier.",
          variant: "destructive",
        });
        return;
      }

      const result = await importSupplyAction(parsedItems);
      if (!result.ok) {
        throw new Error(result.error);
      }

      toast({
        title: "Import Bon de commande terminé",
        description: `${result.data.inserted} importée(s), ${result.data.skipped} doublon(s) ignoré(s).`,
      });
      router.refresh();
    } catch (err: any) {
      toast({
        title: "Erreur d'import",
        description:
          err?.message || "Impossible de lire le fichier Bon de commande",
        variant: "destructive",
      });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const parts: string[] = [];
      if (filterDocumentAchat.trim())
        parts.push(`Document d'achat: "${filterDocumentAchat.trim()}"`);
      if (filterStatut !== "all") parts.push(`Statut: ${filterStatut}`);
      if (filterProduit !== "all") parts.push(`Produit: ${filterProduit}`);
      if (search.trim()) parts.push(`Recherche: "${search.trim()}"`);

      await exportSupplyExcel(
        filtered,
        parts.length > 0 ? parts.join(" • ") : "Tous les bons de commande",
      );
      toast({
        title: "Export Excel généré",
        description: "Rapport Supply (2 onglets) téléchargé.",
      });
    } catch (err: any) {
      toast({
        title: "Erreur d'export",
        description: err?.message || "Impossible de générer le fichier Excel",
        variant: "destructive",
      });
    } finally {
      setExporting(false);
    }
  };

  const handleStatusChange = (item: SupplyDTO, newStatut: SupplyStatut) => {
    const nextMigo = newStatut === "Traité";
    setItems((prev) =>
      prev.map((x) =>
        x.id === item.id ? { ...x, statut: newStatut, migo: nextMigo } : x,
      ),
    );

    startTransition(async () => {
      const result = await updateSupplyStatusAction(item.id, newStatut);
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

  const handleMigoToggle = (item: SupplyDTO) => {
    const nextMigo = !item.migo;
    setItems((prev) =>
      prev.map((x) => (x.id === item.id ? { ...x, migo: nextMigo } : x)),
    );

    startTransition(async () => {
      const result = await toggleSupplyMigoAction(item.id, nextMigo);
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
      const result = await deleteSupplyAction(target.id);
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
        title: "Supprimé",
        description: `Bon de commande ${target.documentAchat} supprimé.`,
      });
      router.refresh();
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/5 via-background to-accent/5">
      <ProtectedNav
        username={username}
        title="Supply — Bons de commande"
        subtitle="Import et suivi des achats SAP (Bon de commande & MIGO)"
        icon={<Package className="h-5 w-5 text-primary" />}
      />

      <main className="container mx-auto max-w-screen-2xl px-6 py-8 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Bons de commande"
            value={stats.totalDocs}
            icon={Package}
            description={`${stats.enAttenteCount} en attente`}
            tone="orange"
          />
          <StatCard
            title="Quantité commandée"
            value={`${fmtNum(stats.totalQte)} L`}
            icon={FileSpreadsheet}
            description="Volume total"
            tone="blue"
          />
          <StatCard
            title="Reste à livrer"
            value={`${fmtNum(stats.resteALivrer)} L`}
            icon={Package}
            description="Quantité restante"
            tone="brown"
          />
          <StatCard
            title="MIGO validés"
            value={stats.migoCount}
            icon={Check}
            description="Réceptions traitées"
            tone="green"
          />
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <CardTitle>Liste des Bons de commande (Supply)</CardTitle>
                <CardDescription>
                  Colonnes épurées (champs constants/redondants SAP ignorés).
                  Statut « En attente » par défaut à l'import ; « Traité » coche
                  automatiquement MIGO.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={importing}
                >
                  {importing ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="mr-2 h-4 w-4" />
                  )}
                  {importing ? "Import..." : "Importer Bon de commande"}
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleImport}
                  className="hidden"
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExport}
                  disabled={filtered.length === 0 || exporting}
                >
                  {exporting ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="mr-2 h-4 w-4" />
                  )}
                  Exporter Excel Pro
                </Button>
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
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="flex flex-col md:flex-row flex-wrap gap-3">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Rechercher par document d'achat, article, désignation, fournisseur..."
                className="flex-1 min-w-[240px]"
              />
              <SearchInput
                value={filterDocumentAchat}
                onChange={setFilterDocumentAchat}
                placeholder="N° Bon de commande (Doc. achat)"
                ariaLabel="Filtrer par numéro de Bon de commande (Document d'achat)"
                className="w-full md:w-[250px]"
                monoWhenFilled
              />
              <Select value={filterStatut} onValueChange={setFilterStatut}>
                <SelectTrigger className="w-full md:w-[180px]">
                  <SelectValue placeholder="Statut" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les statuts</SelectItem>
                  <SelectItem value="Déposé">Déposé</SelectItem>
                  <SelectItem value="En attente">En attente</SelectItem>
                  <SelectItem value="Traité">Traité</SelectItem>
                </SelectContent>
              </Select>
              <Select value={filterProduit} onValueChange={setFilterProduit}>
                <SelectTrigger className="w-full md:w-[220px]">
                  <SelectValue placeholder="Désignation" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes désignations</SelectItem>
                  {designations.map((d) => (
                    <SelectItem key={d} value={d}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="border rounded-lg overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-[130px]">
                      Document d'achat
                    </TableHead>
                    <TableHead className="min-w-[110px]">
                      Date document
                    </TableHead>
                    <TableHead className="min-w-[190px]">
                      Désignation / Article
                    </TableHead>
                    <TableHead className="min-w-[125px] text-right">
                      Qté commandée
                    </TableHead>
                    <TableHead className="min-w-[125px] text-right">
                      Reste à livrer
                    </TableHead>
                    <TableHead className="min-w-[135px] text-right">
                      Valeur à livrer
                    </TableHead>
                    <TableHead className="min-w-[100px] text-right">
                      Prix net
                    </TableHead>
                    <TableHead className="min-w-[140px]">Fournisseur</TableHead>
                    <TableHead className="min-w-[140px]">Statut</TableHead>
                    <TableHead className="min-w-[70px] text-center">
                      MIGO
                    </TableHead>
                    <TableHead className="min-w-[90px] text-center">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginated.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={11}
                        className="text-center py-8 text-muted-foreground"
                      >
                        Aucun bon de commande trouvé. Importez un fichier Excel
                        « Bon de commande » ou créez-en un manuellement.
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginated.map((item) => (
                      <TableRow
                        key={item.id}
                        className={
                          item.migo
                            ? "bg-green-50/40 dark:bg-green-950/20"
                            : ""
                        }
                      >
                        <TableCell className="font-mono font-semibold">
                          {item.documentAchat}
                        </TableCell>
                        <TableCell>{fmtDate(item.dateDocument)}</TableCell>
                        <TableCell>
                          <div className="font-medium">{item.designation}</div>
                          <div className="text-xs font-mono text-muted-foreground">
                            {item.article}
                          </div>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {fmtNum(item.quantiteCommande)} L
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {fmtNum(item.resteALivrerQte)} L
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {fmtNum(item.resteALivrerVal)} XOF
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {fmtNum(item.prixNet, 2)}
                        </TableCell>
                        <TableCell>{item.fournisseur || "—"}</TableCell>
                        <TableCell>
                          <Select
                            value={item.statut}
                            onValueChange={(val) =>
                              handleStatusChange(item, val as SupplyStatut)
                            }
                            disabled={isPending}
                          >
                            <SelectTrigger className="h-8 w-[125px] text-xs">
                              <Badge className={statusBadgeClass(item.statut)}>
                                {item.statut}
                              </Badge>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Déposé">Déposé</SelectItem>
                              <SelectItem value="En attente">
                                En attente
                              </SelectItem>
                              <SelectItem value="Traité">Traité</SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="text-center">
                          <button
                            type="button"
                            onClick={() => handleMigoToggle(item)}
                            disabled={item.statut === "Traité" || isPending}
                            className={`w-6 h-6 rounded border inline-flex items-center justify-center transition-colors ${
                              item.migo
                                ? "bg-green-600 border-green-600 text-white"
                                : "bg-background border-gray-300 hover:border-gray-400"
                            } ${item.statut === "Traité" ? "cursor-default" : "cursor-pointer"}`}
                            title={
                              item.migo ? "MIGO validé" : "MIGO non validé"
                            }
                          >
                            {item.migo && <Check className="h-4 w-4" />}
                          </button>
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
                              title="Modifier"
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
                Page {page} sur {totalPages} • {filtered.length} bon(s) de
                commande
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
                    <SelectItem value="10">10 / page</SelectItem>
                    <SelectItem value="15">15 / page</SelectItem>
                    <SelectItem value="30">30 / page</SelectItem>
                    <SelectItem value="50">50 / page</SelectItem>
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

      <SupplyFormDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditingItem(undefined);
        }}
        item={editingItem}
        onSaved={(saved) => {
          setItems((prev) => {
            const exists = prev.some((x) => x.id === saved.id);
            return exists
              ? prev.map((x) => (x.id === saved.id ? saved : x))
              : [saved, ...prev];
          });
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
              Voulez-vous vraiment supprimer le bon de commande{" "}
              <strong>{deleteTarget?.documentAchat}</strong> ?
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
