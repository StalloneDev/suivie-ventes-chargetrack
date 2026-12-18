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
  CheckCircle2,
  Loader2,
  Calendar,
} from "lucide-react";
import {
  endOfWeek,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { fr } from "date-fns/locale";
import type { SupplyDTO, SupplyStatut } from "@/shared/schema";
import {
  deleteSupplyAction,
  importSupplyAction,
  toggleSupplyMigoAction,
  updateSupplyStatusAction,
} from "@/actions/supply";
import { parseBonDeCommandeWorkbook } from "@/lib/excel-parsers";
import { exportSupplyExcel } from "@/lib/excel-export";
import {
  compareDocNumberDesc,
  extractMonthOptions,
  formatMonthOptionLabel,
  getCurrentMonthKey,
} from "@/lib/utils";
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
import { Input } from "@/components/ui/input";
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

type SupplyReportMode = "month" | "period" | "week" | "day" | "all";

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
  const [filterMonth, setFilterMonth] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(4);

  const [reportMode, setReportMode] = useState<SupplyReportMode>("month");
  const [reportMonth, setReportMonth] = useState(() =>
    format(new Date(), "yyyy-MM"),
  );
  const [reportDate, setReportDate] = useState(() =>
    format(new Date(), "yyyy-MM-dd"),
  );
  const [reportStartDate, setReportStartDate] = useState(() =>
    format(startOfMonth(new Date()), "yyyy-MM-dd"),
  );
  const [reportEndDate, setReportEndDate] = useState(() =>
    format(new Date(), "yyyy-MM-dd"),
  );

  const currentMonth = useMemo(() => getCurrentMonthKey(), []);
  const monthOptions = useMemo(
    () =>
      extractMonthOptions(
        items.map((i) => i.dateDocument),
        currentMonth,
      ),
    [items, currentMonth],
  );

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
        const matchMonth =
          filterMonth === "all" ||
          item.dateDocument.slice(0, 7) === filterMonth;
        return (
          matchSearch &&
          matchDocAchat &&
          matchStatut &&
          matchProduit &&
          matchMonth
        );
      })
      .sort((a, b) => compareDocNumberDesc(a.documentAchat, b.documentAchat));
  }, [
    items,
    search,
    filterDocumentAchat,
    filterStatut,
    filterProduit,
    filterMonth,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = useMemo(
    () => filtered.slice((page - 1) * pageSize, page * pageSize),
    [filtered, page, pageSize],
  );

  useEffect(() => {
    setPage(1);
  }, [search, filterDocumentAchat, filterStatut, filterProduit, filterMonth]);

  const stats = useMemo(() => {
    const totalQte = filtered.reduce(
      (s, i) => s + (parseFloat(i.quantiteCommande) || 0),
      0,
    );
    const quantiteTraitee = filtered.reduce(
      (s, i) =>
        s +
        (i.statut === "Déposé" || i.statut === "Traité"
          ? parseFloat(i.quantiteCommande) || 0
          : 0),
      0,
    );
    const resteALivrer = Math.max(0, totalQte - quantiteTraitee);
    const deposeOuTraiteCount = filtered.filter(
      (i) => i.statut === "Déposé" || i.statut === "Traité",
    ).length;
    const migoCount = filtered.filter((i) => i.migo).length;
    const enAttenteCount = filtered.filter(
      (i) => i.statut === "En attente",
    ).length;

    return {
      totalDocs: filtered.length,
      totalQte,
      quantiteTraitee,
      deposeOuTraiteCount,
      resteALivrer,
      migoCount,
      enAttenteCount,
    };
  }, [filtered]);

  const reportRangePreview = useMemo(() => {
    if (reportMode === "all") return "Tous les bons de commande filtrés";
    if (reportMode === "day") {
      const d = parseISO(reportDate);
      return Number.isNaN(d.getTime())
        ? reportDate
        : `Journée du ${format(d, "dd MMMM yyyy", { locale: fr })}`;
    }
    if (reportMode === "week") {
      const d = parseISO(reportDate);
      if (Number.isNaN(d.getTime())) return reportDate;
      const wStart = startOfWeek(d, { weekStartsOn: 1 });
      const wEnd = endOfWeek(d, { weekStartsOn: 1 });
      return `Semaine du ${format(wStart, "dd/MM/yyyy")} au ${format(wEnd, "dd/MM/yyyy")}`;
    }
    if (reportMode === "period") {
      const fromLabel = reportStartDate ? fmtDate(reportStartDate) : "Début";
      const toLabel = reportEndDate ? fmtDate(reportEndDate) : "Aujourd'hui";
      return `Période du ${fromLabel} au ${toLabel}`;
    }
    const mDate = parseISO(`${reportMonth}-01`);
    return Number.isNaN(mDate.getTime())
      ? reportMonth
      : `Mois de ${format(mDate, "MMMM yyyy", { locale: fr })}`;
  }, [
    reportMode,
    reportMonth,
    reportDate,
    reportStartDate,
    reportEndDate,
  ]);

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

  const buildFilterSummary = (extra?: string) => {
    const parts: string[] = [];
    if (extra) parts.push(extra);
    if (filterMonth !== "all") {
      parts.push(`Mois: ${formatMonthOptionLabel(filterMonth, currentMonth)}`);
    }
    if (filterDocumentAchat.trim())
      parts.push(`Document d'achat: "${filterDocumentAchat.trim()}"`);
    if (filterStatut !== "all") parts.push(`Statut: ${filterStatut}`);
    if (filterProduit !== "all") parts.push(`Produit: ${filterProduit}`);
    if (search.trim()) parts.push(`Recherche: "${search.trim()}"`);
    return parts.length > 0 ? parts.join(" • ") : "Tous les bons de commande";
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportSupplyExcel(filtered, buildFilterSummary());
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

  const handleExportReport = async () => {
    setExporting(true);
    try {
      let reportItems = filtered;
      let filename = `rapport_supply_complet_${format(new Date(), "yyyy-MM-dd")}.xlsx`;

      if (reportMode === "period") {
        if (
          reportStartDate &&
          reportEndDate &&
          reportStartDate > reportEndDate
        ) {
          toast({
            title: "Période invalide",
            description:
              "La date de début doit être antérieure ou égale à la date de fin.",
            variant: "destructive",
          });
          return;
        }
        reportItems = filtered.filter((i) => {
          const dt = i.dateDocument.slice(0, 10);
          if (reportStartDate && dt < reportStartDate) return false;
          if (reportEndDate && dt > reportEndDate) return false;
          return true;
        });
        filename = `rapport_supply_periode_${reportStartDate || "debut"}_au_${reportEndDate || "fin"}.xlsx`;
      } else if (reportMode === "month") {
        reportItems = filtered.filter(
          (i) => i.dateDocument.slice(0, 7) === reportMonth,
        );
        filename = `rapport_supply_mois_${reportMonth}.xlsx`;
      } else if (reportMode === "week") {
        const d = parseISO(reportDate);
        const start = format(
          startOfWeek(d, { weekStartsOn: 1 }),
          "yyyy-MM-dd",
        );
        const end = format(endOfWeek(d, { weekStartsOn: 1 }), "yyyy-MM-dd");
        reportItems = filtered.filter((i) => {
          const dt = i.dateDocument.slice(0, 10);
          return dt >= start && dt <= end;
        });
        filename = `rapport_supply_semaine_${start}_au_${end}.xlsx`;
      } else if (reportMode === "day") {
        reportItems = filtered.filter(
          (i) => i.dateDocument.slice(0, 10) === reportDate,
        );
        filename = `rapport_supply_jour_${reportDate}.xlsx`;
      }

      if (reportItems.length === 0) {
        toast({
          title: "Aucun bon de commande sur cette sélection",
          description: `Aucune ligne trouvée pour : ${reportRangePreview}.`,
          variant: "destructive",
        });
        return;
      }

      await exportSupplyExcel(
        reportItems,
        buildFilterSummary(reportRangePreview),
        filename,
      );

      toast({
        title: "Rapport Supply Excel généré",
        description: `${reportItems.length} bon(s) exporté(s) (${reportRangePreview}).`,
      });
    } catch (err: any) {
      toast({
        title: "Erreur d'export",
        description: err?.message || "Impossible de générer le rapport Excel",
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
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
            title="Quantité traitée"
            value={`${fmtNum(stats.quantiteTraitee)} L`}
            icon={CheckCircle2}
            description={`Qté déposée ou traitée (${stats.deposeOuTraiteCount} bon(s))`}
            tone="green"
          />
          <StatCard
            title="Reste à livrer"
            value={`${fmtNum(stats.resteALivrer)} L`}
            icon={Package}
            description="Commandée − Traitée"
            tone="brown"
          />
          <StatCard
            title="MIGO validés"
            value={stats.migoCount}
            icon={Check}
            description="Réceptions traitées"
            tone="black"
          />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Calendar className="h-4 w-4 text-primary" />
              Export Rapport Supply Excel (Période / Mois)
            </CardTitle>
            <CardDescription>
              Exporte un classeur Excel professionnel (Synthèse + Détail des
              bons de commande) filtré par mois ou sur une plage de dates.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground block">
                  Mode d'export
                </label>
                <Select
                  value={reportMode}
                  onValueChange={(v) => setReportMode(v as SupplyReportMode)}
                >
                  <SelectTrigger className="w-[195px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="month">Par mois</SelectItem>
                    <SelectItem value="period">Par période (Du / Au)</SelectItem>
                    <SelectItem value="week">Par semaine</SelectItem>
                    <SelectItem value="day">Par jour</SelectItem>
                    <SelectItem value="all">Tout (filtres actuels)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {reportMode === "month" && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground block">
                    Mois
                  </label>
                  <Input
                    type="month"
                    value={reportMonth}
                    onChange={(e) => setReportMonth(e.target.value)}
                    className="w-[180px]"
                  />
                </div>
              )}

              {reportMode === "period" && (
                <>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground block">
                      Du
                    </label>
                    <Input
                      type="date"
                      value={reportStartDate}
                      onChange={(e) => setReportStartDate(e.target.value)}
                      className="w-[165px]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground block">
                      Au
                    </label>
                    <Input
                      type="date"
                      value={reportEndDate}
                      onChange={(e) => setReportEndDate(e.target.value)}
                      className="w-[165px]"
                    />
                  </div>
                </>
              )}

              {(reportMode === "day" || reportMode === "week") && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground block">
                    {reportMode === "day"
                      ? "Date"
                      : "Date incluse dans la semaine"}
                  </label>
                  <Input
                    type="date"
                    value={reportDate}
                    onChange={(e) => setReportDate(e.target.value)}
                    className="w-[180px]"
                  />
                </div>
              )}

              <Button
                onClick={handleExportReport}
                disabled={items.length === 0 || exporting}
                className="gap-2"
              >
                {exporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-4 w-4" />
                )}
                {exporting ? "Génération..." : "Exporter Rapport Excel"}
              </Button>

              <p className="text-xs text-muted-foreground pb-2">
                Sélection : <strong>{reportRangePreview}</strong>
              </p>
            </div>
          </CardContent>
        </Card>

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
                <SelectTrigger className="w-full md:w-[165px]">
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
                <SelectTrigger className="w-full md:w-[205px]">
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
              <Select value={filterMonth} onValueChange={setFilterMonth}>
                <SelectTrigger
                  className="w-full md:w-[225px]"
                  aria-label="Filtrer par mois"
                >
                  <SelectValue placeholder="Mois" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les mois</SelectItem>
                  {monthOptions.map((ym) => (
                    <SelectItem key={ym} value={ym}>
                      {formatMonthOptionLabel(ym, currentMonth)}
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
                    <SelectItem value="4">4 / page</SelectItem>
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
