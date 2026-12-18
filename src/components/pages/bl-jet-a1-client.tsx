"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Check,
  Download,
  FileSpreadsheet,
  FileText,
  Fuel,
  Loader2,
  Package,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  endOfWeek,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { fr } from "date-fns/locale";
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
import { exportBlJetA1ReportExcel } from "@/lib/excel-export";
import {
  extractMonthOptions,
  formatMonthOptionLabel,
  getCurrentMonthKey,
} from "@/lib/utils";
import { ProtectedNav } from "@/components/protected-nav";
import { SearchInput } from "@/components/search-input";
import { StatCard } from "@/components/stat-card";
import { BlJetA1FormDialog } from "@/components/bl-jet-a1-form-dialog";
import { BlGenerateDialog } from "@/components/bl-generate-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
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

type BlReportMode = "month" | "period" | "week" | "day" | "all";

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
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  useEffect(() => {
    setStock(initialStock);
  }, [initialStock]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<BlJetA1DTO | undefined>();
  const [generateTargets, setGenerateTargets] = useState<BlJetA1DTO[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<BlJetA1DTO | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [search, setSearch] = useState("");
  const [filterBc, setFilterBc] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [filterMonth, setFilterMonth] = useState("all");
  const [filterStatut, setFilterStatut] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(4);

  const [reportMode, setReportMode] = useState<BlReportMode>("month");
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
        items.map((i) => i.dateBl),
        currentMonth,
      ),
    [items, currentMonth],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const bcQ = filterBc.trim().toLowerCase();
    return items.filter((item) => {
      const matchSearch =
        q === "" ||
        item.code.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.camions.toLowerCase().includes(q) ||
        item.numeroBordereau.toLowerCase().includes(q) ||
        item.numeroBc.toLowerCase().includes(q);
      const matchBc =
        bcQ === "" || item.numeroBc.toLowerCase().includes(bcQ);
      const matchDate =
        filterDate === "" || item.dateBl.slice(0, 10) === filterDate;
      const matchMonth =
        filterMonth === "all" || item.dateBl.slice(0, 7) === filterMonth;
      const matchStatut =
        filterStatut === "all" || item.statut === filterStatut;
      return matchSearch && matchBc && matchDate && matchMonth && matchStatut;
    });
  }, [items, search, filterBc, filterDate, filterMonth, filterStatut]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = useMemo(
    () => filtered.slice((page - 1) * pageSize, page * pageSize),
    [filtered, page, pageSize],
  );

  useEffect(() => {
    setPage(1);
  }, [search, filterBc, filterDate, filterMonth, filterStatut]);

  // Prune selection if items disappear
  useEffect(() => {
    const idSet = new Set(items.map((x) => x.id));
    setSelectedIds((prev) => prev.filter((id) => idSet.has(id)));
  }, [items]);

  const selectedItems = useMemo(() => {
    const set = new Set(selectedIds);
    return items.filter((i) => set.has(i.id));
  }, [items, selectedIds]);

  const selectedPendingBl = useMemo(
    () => selectedItems.filter((i) => !i.blGenerated),
    [selectedItems],
  );
  const selectedGeneratedBl = useMemo(
    () => selectedItems.filter((i) => i.blGenerated),
    [selectedItems],
  );

  const stats = useMemo(() => {
    const totalEnregistree = filtered.reduce(
      (s, i) => s + (parseFloat(i.quantite) || 0),
      0,
    );
    const quantiteLivree = filtered.reduce(
      (s, i) =>
        s +
        (i.statut === "Livré" || i.traite ? parseFloat(i.quantite) || 0 : 0),
      0,
    );
    const enAttenteCount = filtered.filter(
      (i) => i.statut === "En attente",
    ).length;
    const generatedCount = filtered.filter((i) => i.blGenerated).length;
    const traiteCount = filtered.filter(
      (i) => i.statut === "Livré" || i.traite,
    ).length;

    return {
      totalDocs: filtered.length,
      totalEnregistree,
      quantiteLivree,
      enAttenteCount,
      generatedCount,
      traiteCount,
    };
  }, [filtered]);

  const reportRangePreview = useMemo(() => {
    if (reportMode === "all") return "Tous les enregistrements filtrés";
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

  const handleExportReport = async () => {
    setExporting(true);
    try {
      let reportItems = filtered;
      let filename = `rapport_bl_jet_a1_complet_${format(new Date(), "yyyy-MM-dd")}.xlsx`;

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
          const dt = i.dateBl.slice(0, 10);
          if (reportStartDate && dt < reportStartDate) return false;
          if (reportEndDate && dt > reportEndDate) return false;
          return true;
        });
        filename = `rapport_bl_jet_a1_periode_${reportStartDate || "debut"}_au_${reportEndDate || "fin"}.xlsx`;
      } else if (reportMode === "month") {
        reportItems = filtered.filter(
          (i) => i.dateBl.slice(0, 7) === reportMonth,
        );
        filename = `rapport_bl_jet_a1_mois_${reportMonth}.xlsx`;
      } else if (reportMode === "week") {
        const d = parseISO(reportDate);
        const start = format(
          startOfWeek(d, { weekStartsOn: 1 }),
          "yyyy-MM-dd",
        );
        const end = format(endOfWeek(d, { weekStartsOn: 1 }), "yyyy-MM-dd");
        reportItems = filtered.filter((i) => {
          const dt = i.dateBl.slice(0, 10);
          return dt >= start && dt <= end;
        });
        filename = `rapport_bl_jet_a1_semaine_${start}_au_${end}.xlsx`;
      } else if (reportMode === "day") {
        reportItems = filtered.filter(
          (i) => i.dateBl.slice(0, 10) === reportDate,
        );
        filename = `rapport_bl_jet_a1_jour_${reportDate}.xlsx`;
      }

      if (reportItems.length === 0) {
        toast({
          title: "Aucun enregistrement sur cette sélection",
          description: `Aucune ligne trouvée pour : ${reportRangePreview}.`,
          variant: "destructive",
        });
        return;
      }

      await exportBlJetA1ReportExcel(reportItems, {
        periodLabel: reportRangePreview,
        availableStock: stock.totalDisponible,
        filename,
      });

      toast({
        title: "Rapport BL JET A1 généré",
        description: `${reportItems.length} ligne(s) exportée(s) (${reportRangePreview}).`,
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

  const handleStatusChange = (item: BlJetA1DTO, newStatut: BlJetA1Statut) => {
    const nextTraite = newStatut === "Livré";
    setItems((prev) =>
      prev.map((x) =>
        x.id === item.id ? { ...x, statut: newStatut, traite: nextTraite } : x,
      ),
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
    const nextStatut: BlJetA1Statut = nextTraite ? "Livré" : "En attente";
    setItems((prev) =>
      prev.map((x) =>
        x.id === item.id
          ? { ...x, traite: nextTraite, statut: nextStatut }
          : x,
      ),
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
      toast({
        title: nextTraite ? "BL marqué Traité & Livré" : "BL remis En attente",
        description: nextTraite
          ? `${fmtNum(item.quantite)} L déduits du stock Supply JET A1.`
          : `${fmtNum(item.quantite)} L restitués au stock Supply JET A1.`,
      });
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
        description: target.traite
          ? `${fmtNum(target.quantite)} L restitués au stock Supply JET A1.`
          : "Ligne supprimée avec succès.",
      });
      router.refresh();
    });
  };

  const allOnPageSelected =
    paginated.length > 0 && paginated.every((i) => selectedIds.includes(i.id));

  const toggleSelectAllOnPage = (checked: boolean) => {
    const pageIds = paginated.map((i) => i.id);
    if (checked) {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    } else {
      const pageSet = new Set(pageIds);
      setSelectedIds((prev) => prev.filter((id) => !pageSet.has(id)));
    }
  };

  const toggleSelectOne = (id: string, checked: boolean) => {
    if (checked) {
      setSelectedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    } else {
      setSelectedIds((prev) => prev.filter((x) => x !== id));
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/5 via-background to-accent/5">
      <ProtectedNav
        username={username}
        title="BL JET A1 — Bordereaux de livraison"
        subtitle="Suivi du stock Supply JET A1 (déduction au passage à Traité) et bordereaux MRS"
        icon={<Fuel className="h-5 w-5 text-primary" />}
      />

      <main className="container mx-auto max-w-screen-2xl px-6 py-8 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <StatCard
            title="Quantité totale JET A1 disponible"
            value={`${fmtNum(stock.totalDisponible)} L`}
            icon={Fuel}
            description={`${stock.lotsCount} bon(s) Supply actif(s) • BC ${stock.defaultNumeroBc || "—"}`}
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
            title="Quantité enregistrée"
            value={`${fmtNum(stats.totalEnregistree)} L`}
            icon={FileText}
            description="Cumul total des BL listés"
            tone="brown"
          />
          <StatCard
            title="Quantité livrée"
            value={`${fmtNum(stats.quantiteLivree)} L`}
            icon={Fuel}
            description={`${stats.traiteCount} bon(s) livré(s) / traité(s)`}
            tone="green"
          />
          <StatCard
            title="Bordereaux générés"
            value={stats.generatedCount}
            icon={Check}
            description={`${stats.traiteCount} marqué(s) Traité`}
            tone="black"
          />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Calendar className="h-4 w-4 text-primary" />
              Export Rapport BL JET A1 Excel (Période / Mois)
            </CardTitle>
            <CardDescription>
              Exporte un classeur Excel professionnel (Synthèse + Détail avec N°
              Bordereau, BC N°, Statut et Traité) selon la période choisie.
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
                  onValueChange={(v) => setReportMode(v as BlReportMode)}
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
                <CardTitle>Bordereaux de livraison JET A1</CardTitle>
                <CardDescription>
                  Statut « En attente » à la création. Cocher « Traité » passe
                  la ligne à « Livré » et déduit automatiquement la quantité du
                  reste à livrer Supply.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selectedPendingBl.length > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setGenerateTargets(selectedPendingBl)}
                    className="gap-1.5"
                  >
                    <FileText className="h-4 w-4" />
                    Générer sélection ({selectedPendingBl.length})
                  </Button>
                )}
                {selectedGeneratedBl.length > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const url =
                        selectedGeneratedBl.length === 1
                          ? `/bl-jet-a1/${selectedGeneratedBl[0]!.id}/bordereau`
                          : `/bl-jet-a1/bordereau?ids=${encodeURIComponent(selectedGeneratedBl.map((x) => x.id).join(","))}`;
                      window.open(url, "_blank", "noopener,noreferrer");
                    }}
                    className="gap-1.5 border-green-600 text-green-700 hover:bg-green-50 dark:text-green-400"
                  >
                    <Download className="h-4 w-4" />
                    Télécharger lot ({selectedGeneratedBl.length})
                  </Button>
                )}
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
                placeholder="Rechercher par N° bordereau, code, description, camion..."
                className="flex-1 min-w-[230px]"
              />
              <SearchInput
                value={filterBc}
                onChange={setFilterBc}
                placeholder="N° Bon de commande (BC N°)"
                ariaLabel="Filtrer par numéro de Bon de commande"
                className="w-full md:w-[225px]"
                monoWhenFilled
              />
              <div className="relative w-full md:w-[175px]">
                <Input
                  type="date"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                  aria-label="Filtrer par date"
                  className={filterDate ? "pr-8" : ""}
                />
                {filterDate && (
                  <button
                    type="button"
                    onClick={() => setFilterDate("")}
                    aria-label="Effacer le filtre date"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <Select value={filterMonth} onValueChange={setFilterMonth}>
                <SelectTrigger
                  className="w-full md:w-[220px]"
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
              <Select value={filterStatut} onValueChange={setFilterStatut}>
                <SelectTrigger className="w-full md:w-[160px]">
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
                    <TableHead className="w-[42px] text-center">
                      <Checkbox
                        checked={allOnPageSelected}
                        onCheckedChange={(c) => toggleSelectAllOnPage(!!c)}
                        aria-label="Tout sélectionner sur la page"
                      />
                    </TableHead>
                    <TableHead className="min-w-[105px]">Date</TableHead>
                    <TableHead className="min-w-[130px]">
                      N° Bordereau
                    </TableHead>
                    <TableHead className="min-w-[95px]">BC N°</TableHead>
                    <TableHead className="min-w-[70px]">Code</TableHead>
                    <TableHead className="min-w-[125px]">Description</TableHead>
                    <TableHead className="min-w-[115px] text-right">
                      Quantité
                    </TableHead>
                    <TableHead className="min-w-[195px]">Camions</TableHead>
                    <TableHead className="min-w-[140px]">Statut</TableHead>
                    <TableHead className="min-w-[75px] text-center">
                      Traité
                    </TableHead>
                    <TableHead className="min-w-[155px] text-center">
                      Bordereau BL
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
                        colSpan={12}
                        className="text-center py-8 text-muted-foreground"
                      >
                        Aucun enregistrement BL JET A1 trouvé. Cliquez sur «
                        Nouveau » pour créer un ou plusieurs bordereaux.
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
                        <TableCell className="text-center">
                          <Checkbox
                            checked={selectedIds.includes(item.id)}
                            onCheckedChange={(c) =>
                              toggleSelectOne(item.id, !!c)
                            }
                            aria-label={`Sélectionner ${item.numeroBordereau || item.id}`}
                          />
                        </TableCell>
                        <TableCell>{fmtDate(item.dateBl)}</TableCell>
                        <TableCell className="font-mono font-semibold">
                          {item.numeroBordereau || "—"}
                        </TableCell>
                        <TableCell className="font-mono">
                          {item.numeroBc || "—"}
                        </TableCell>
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
                            <SelectTrigger className="h-8 w-[125px] text-xs">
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
                            title={
                              item.traite
                                ? "Traité (cliquer pour remettre En attente et restituer le stock)"
                                : "Non traité (cliquer pour marquer Livré et déduire du stock)"
                            }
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
                              onClick={() => setGenerateTargets([item])}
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
                {selectedIds.length > 0 &&
                  ` • ${selectedIds.length} sélectionné(s)`}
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
        stock={stock}
        onSaved={(savedList) => {
          setItems((prev) => {
            const map = new Map(savedList.map((s) => [s.id, s]));
            const updatedExisting = prev.map((x) => map.get(x.id) ?? x);
            const existingIds = new Set(prev.map((x) => x.id));
            const newOnes = savedList.filter((s) => !existingIds.has(s.id));
            return [...newOnes, ...updatedExisting];
          });
        }}
      />

      <BlGenerateDialog
        open={generateTargets.length > 0}
        onOpenChange={(open) => {
          if (!open) setGenerateTargets([]);
        }}
        items={generateTargets}
        stock={stock}
        onGenerated={(updatedList) => {
          const map = new Map(updatedList.map((u) => [u.id, u]));
          setItems((prev) => prev.map((x) => map.get(x.id) ?? x));
          setSelectedIds([]);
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
              <strong>{fmtNum(deleteTarget?.quantite ?? 0)} L</strong> ?
              {deleteTarget?.traite
                ? " La quantité sera restituée au reste à livrer Supply."
                : ""}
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
