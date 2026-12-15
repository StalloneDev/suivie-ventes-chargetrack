"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Truck,
  Plus,
  Upload,
  FileSpreadsheet,
  Pencil,
  Trash2,
  Loader2,
  DollarSign,
  Activity,
  Calendar,
} from "lucide-react";
import {
  endOfMonth,
  endOfWeek,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { fr } from "date-fns/locale";
import type {
  DeliveryDTO,
  DeliveryStatut,
  TransporterDTO,
} from "@/shared/schema";
import {
  assignDeliveryTransporterAction,
  deleteDeliveryAction,
  importDeliveryAction,
  updateDeliveryStatusAction,
} from "@/actions/delivery";
import { parseBonDeLivraisonWorkbook } from "@/lib/excel-parsers";
import { exportDeliveryReportExcel } from "@/lib/excel-export";
import {
  compareDocNumberDesc,
  extractMonthOptions,
  formatMonthOptionLabel,
  getCurrentMonthKey,
} from "@/lib/utils";
import { ProtectedNav } from "@/components/protected-nav";
import { SearchInput } from "@/components/search-input";
import { StatCard } from "@/components/stat-card";
import { DeliveryFormDialog } from "@/components/delivery-form-dialog";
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

interface DeliveryClientProps {
  initialItems: DeliveryDTO[];
  transporters: TransporterDTO[];
  username: string;
}

type ReportMode = "all" | "day" | "week" | "month";

const fmtNum = (val: string | number, decimals = 0) => {
  const n = typeof val === "string" ? parseFloat(val) : val;
  if (!Number.isFinite(n)) return "0";
  return n.toLocaleString("fr-FR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
};

const fmtDate = (val: string | null) => {
  if (!val) return "—";
  const d = new Date(`${val.slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? val : d.toLocaleDateString("fr-FR");
};

const statusBadgeClass = (statut: DeliveryStatut) => {
  switch (statut) {
    case "Livré":
      return "bg-green-600 text-white hover:bg-green-700";
    case "Chargé":
      return "bg-blue-600 text-white hover:bg-blue-700";
    case "En cours":
      return "bg-orange-600 text-white hover:bg-orange-700";
    default:
      return "bg-amber-500 text-white hover:bg-amber-600";
  }
};

export function DeliveryClient({
  initialItems,
  transporters,
  username,
}: DeliveryClientProps) {
  const { toast } = useToast();
  const router = useRouter();
  const [items, setItems] = useState<DeliveryDTO[]>(initialItems);
  const [isPending, startTransition] = useTransition();
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<DeliveryDTO | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<DeliveryDTO | null>(null);

  const [search, setSearch] = useState("");
  const [filterLivraison, setFilterLivraison] = useState("");
  const [filterStatut, setFilterStatut] = useState("all");
  const [filterProduit, setFilterProduit] = useState("all");
  const [filterCanal, setFilterCanal] = useState("all");
  const [filterMonth, setFilterMonth] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const [reportMode, setReportMode] = useState<ReportMode>("month");
  const [reportDate, setReportDate] = useState(() =>
    format(new Date(), "yyyy-MM-dd"),
  );
  const [reportMonth, setReportMonth] = useState(() =>
    format(new Date(), "yyyy-MM"),
  );

  const transportersMap = useMemo(() => {
    const map = new Map<string, TransporterDTO>();
    for (const t of transporters) map.set(t.id, t);
    return map;
  }, [transporters]);

  const currentMonth = useMemo(() => getCurrentMonthKey(), []);
  const monthOptions = useMemo(
    () =>
      extractMonthOptions(
        items.map((i) => i.dateFacture),
        currentMonth,
      ),
    [items, currentMonth],
  );

  const articles = useMemo(
    () => Array.from(new Set(items.map((i) => i.designationArticle))).sort(),
    [items],
  );
  const canaux = useMemo(
    () =>
      Array.from(
        new Set(items.map((i) => i.libelleCanal).filter(Boolean)),
      ).sort(),
    [items],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const livQ = filterLivraison.trim().toLowerCase();
    return items
      .filter((item) => {
        const matchSearch =
          q === "" ||
          item.nomClient.toLowerCase().includes(q) ||
          item.livraison.toLowerCase().includes(q) ||
          item.facture.toLowerCase().includes(q) ||
          item.designationArticle.toLowerCase().includes(q) ||
          item.codeClient.toLowerCase().includes(q) ||
          item.transporterNom.toLowerCase().includes(q) ||
          item.camionMatricule.toLowerCase().includes(q);
        const matchLivraison =
          livQ === "" || item.livraison.toLowerCase().includes(livQ);
        const matchStatut =
          filterStatut === "all" || item.statut === filterStatut;
        const matchProduit =
          filterProduit === "all" || item.designationArticle === filterProduit;
        const matchCanal =
          filterCanal === "all" || item.libelleCanal === filterCanal;
        const matchMonth =
          filterMonth === "all" ||
          item.dateFacture.slice(0, 7) === filterMonth;
        return (
          matchSearch &&
          matchLivraison &&
          matchStatut &&
          matchProduit &&
          matchCanal &&
          matchMonth
        );
      })
      .sort((a, b) => compareDocNumberDesc(a.livraison, b.livraison));
  }, [
    items,
    search,
    filterLivraison,
    filterStatut,
    filterProduit,
    filterCanal,
    filterMonth,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = useMemo(
    () => filtered.slice((page - 1) * pageSize, page * pageSize),
    [filtered, page, pageSize],
  );

  useEffect(() => {
    setPage(1);
  }, [
    search,
    filterLivraison,
    filterStatut,
    filterProduit,
    filterCanal,
    filterMonth,
  ]);

  const stats = useMemo(() => {
    const totalQte = filtered.reduce(
      (s, i) => s + (parseFloat(i.qteFactureeUgs) || 0),
      0,
    );
    const totalCa = filtered.reduce(
      (s, i) => s + (parseFloat(i.valeurNette) || 0),
      0,
    );
    const totalEcart = filtered.reduce(
      (s, i) => s + (parseFloat(i.ecartType) || 0),
      0,
    );
    const livresCount = filtered.filter((i) => i.statut === "Livré").length;

    return {
      totalDocs: filtered.length,
      totalQte,
      totalCa,
      totalEcart,
      livresCount,
    };
  }, [filtered]);

  const reportRangePreview = useMemo(() => {
    if (reportMode === "all") return "Toutes les ventes filtrées";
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
    const mDate = parseISO(`${reportMonth}-01`);
    return Number.isNaN(mDate.getTime())
      ? reportMonth
      : `Mois de ${format(mDate, "MMMM yyyy", { locale: fr })}`;
  }, [reportMode, reportDate, reportMonth]);

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    try {
      const buffer = await file.arrayBuffer();
      const parsedItems = parseBonDeLivraisonWorkbook(buffer);

      if (parsedItems.length === 0) {
        toast({
          title: "Fichier vide",
          description:
            "Aucune ligne de bon de livraison valide trouvée dans le fichier.",
          variant: "destructive",
        });
        return;
      }

      const result = await importDeliveryAction(parsedItems);
      if (!result.ok) {
        throw new Error(result.error);
      }

      toast({
        title: "Import Bon de livraison terminé",
        description: `${result.data.inserted} importée(s), ${result.data.skipped} doublon(s) ignoré(s).`,
      });
      router.refresh();
    } catch (err: any) {
      toast({
        title: "Erreur d'import",
        description:
          err?.message || "Impossible de lire le fichier Bon de livraison",
        variant: "destructive",
      });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleExportReport = async () => {
    setExporting(true);
    try {
      let reportItems = filtered;
      let filename = `rapport_ventes_complet_${format(new Date(), "yyyy-MM-dd")}.xlsx`;

      if (reportMode === "day") {
        reportItems = filtered.filter(
          (i) => i.dateFacture.slice(0, 10) === reportDate,
        );
        filename = `rapport_ventes_jour_${reportDate}.xlsx`;
      } else if (reportMode === "week") {
        const d = parseISO(reportDate);
        const start = format(
          startOfWeek(d, { weekStartsOn: 1 }),
          "yyyy-MM-dd",
        );
        const end = format(endOfWeek(d, { weekStartsOn: 1 }), "yyyy-MM-dd");
        reportItems = filtered.filter((i) => {
          const dt = i.dateFacture.slice(0, 10);
          return dt >= start && dt <= end;
        });
        filename = `rapport_ventes_semaine_${start}_au_${end}.xlsx`;
      } else if (reportMode === "month") {
        const mDate = parseISO(`${reportMonth}-01`);
        const start = format(startOfMonth(mDate), "yyyy-MM-dd");
        const end = format(endOfMonth(mDate), "yyyy-MM-dd");
        reportItems = filtered.filter((i) => {
          const dt = i.dateFacture.slice(0, 10);
          return dt >= start && dt <= end;
        });
        filename = `rapport_ventes_mois_${reportMonth}.xlsx`;
      }

      if (reportItems.length === 0) {
        toast({
          title: "Aucune vente sur cette période",
          description: `Aucune ligne trouvée pour : ${reportRangePreview}.`,
          variant: "destructive",
        });
        return;
      }

      await exportDeliveryReportExcel(reportItems, {
        periodLabel: reportRangePreview,
        filename,
      });

      toast({
        title: "Rapport Excel généré",
        description: `${reportItems.length} vente(s) exportée(s) (${reportRangePreview}).`,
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

  const handleStatusChange = (item: DeliveryDTO, newStatut: DeliveryStatut) => {
    setItems((prev) =>
      prev.map((x) =>
        x.id === item.id
          ? {
              ...x,
              statut: newStatut,
              ecartType: newStatut !== "Livré" ? "0.000" : x.ecartType,
            }
          : x,
      ),
    );

    startTransition(async () => {
      const result = await updateDeliveryStatusAction(item.id, newStatut);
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

  const handleTransporterChange = (
    item: DeliveryDTO,
    transporterIdRaw: string,
  ) => {
    const nextTransporterId =
      transporterIdRaw === "__none__" ? null : transporterIdRaw;
    const t = nextTransporterId
      ? transportersMap.get(nextTransporterId)
      : undefined;
    const autoCamion = t && t.camions.length === 1 ? t.camions[0] : undefined;

    const optimistic: DeliveryDTO = {
      ...item,
      transporterId: nextTransporterId,
      transporterNom: t?.nom ?? "",
      camionId: autoCamion?.id ?? null,
      camionMatricule: autoCamion?.matricule ?? "",
    };

    setItems((prev) => prev.map((x) => (x.id === item.id ? optimistic : x)));

    startTransition(async () => {
      const result = await assignDeliveryTransporterAction(item.id, {
        transporterId: nextTransporterId,
        camionId: autoCamion?.id ?? null,
      });
      if (!result.ok) {
        setItems((prev) => prev.map((x) => (x.id === item.id ? item : x)));
        toast({
          title: "Erreur",
          description: result.error,
          variant: "destructive",
        });
        return;
      }
      setItems((prev) =>
        prev.map((x) => (x.id === item.id ? result.data : x)),
      );
      router.refresh();
    });
  };

  const handleCamionChange = (item: DeliveryDTO, camionIdRaw: string) => {
    if (!item.transporterId) return;
    const nextCamionId = camionIdRaw === "__none__" ? null : camionIdRaw;
    const t = transportersMap.get(item.transporterId);
    const c = nextCamionId
      ? t?.camions.find((x) => x.id === nextCamionId)
      : undefined;

    const optimistic: DeliveryDTO = {
      ...item,
      camionId: nextCamionId,
      camionMatricule: c?.matricule ?? "",
    };

    setItems((prev) => prev.map((x) => (x.id === item.id ? optimistic : x)));

    startTransition(async () => {
      const result = await assignDeliveryTransporterAction(item.id, {
        transporterId: item.transporterId,
        camionId: nextCamionId,
      });
      if (!result.ok) {
        setItems((prev) => prev.map((x) => (x.id === item.id ? item : x)));
        toast({
          title: "Erreur",
          description: result.error,
          variant: "destructive",
        });
        return;
      }
      setItems((prev) =>
        prev.map((x) => (x.id === item.id ? result.data : x)),
      );
      router.refresh();
    });
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);

    startTransition(async () => {
      const result = await deleteDeliveryAction(target.id);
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
        description: `Bon de livraison ${target.livraison} supprimé.`,
      });
      router.refresh();
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/5 via-background to-accent/5">
      <ProtectedNav
        username={username}
        title="Delivery — Suivi des ventes & livraisons"
        subtitle="Import SAP (Bon de livraison), affectation Transporter/Camion et écarts"
        icon={<Truck className="h-5 w-5 text-primary" />}
      />

      <main className="container mx-auto max-w-screen-2xl px-6 py-8 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Bons de livraison"
            value={stats.totalDocs}
            icon={Truck}
            description={`${stats.livresCount} livrés`}
            tone="orange"
          />
          <StatCard
            title="Volume vendu / facturé"
            value={`${fmtNum(stats.totalQte)} L`}
            icon={FileSpreadsheet}
            description="Qté facturée UGS"
            tone="blue"
          />
          <StatCard
            title="Chiffre d'affaires"
            value={`${fmtNum(stats.totalCa)} XOF`}
            icon={DollarSign}
            description="Valeur nette cumulée"
            tone="green"
          />
          <StatCard
            title="Écart-type cumulé"
            value={`${fmtNum(stats.totalEcart, 2)} L`}
            icon={Activity}
            description="Uniquement sur lignes « Livré »"
            tone="brown"
          />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Calendar className="h-4 w-4 text-primary" />
              Export Rapport des Ventes Excel (Jour / Semaine / Mois)
            </CardTitle>
            <CardDescription>
              Génère un classeur Excel multi-onglets mis en forme (Résumé par
              produit, canal et top clients + Détail des ventes avec
              transporteur et camion).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground block">
                  Période du rapport
                </label>
                <Select
                  value={reportMode}
                  onValueChange={(v) => setReportMode(v as ReportMode)}
                >
                  <SelectTrigger className="w-[185px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="day">Par jour</SelectItem>
                    <SelectItem value="week">Par semaine</SelectItem>
                    <SelectItem value="month">Par mois</SelectItem>
                    <SelectItem value="all">Tout (filtres actuels)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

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
                {exporting ? "Génération..." : "Exporter Rapport Excel Pro"}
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
                <CardTitle>Liste des Bons de livraison (Delivery)</CardTitle>
                <CardDescription>
                  L'écart-type n'est saisissable que lorsque le statut est «
                  Livré ». Sélectionnez le transporteur et son camion
                  directement dans le tableau ou via Modifier.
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
                  {importing ? "Import..." : "Importer Bon de livraison"}
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleImport}
                  className="hidden"
                />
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
                placeholder="Rechercher par Nom 1, livraison, facture, article, transporteur, camion..."
                className="flex-1 min-w-[240px]"
              />
              <SearchInput
                value={filterLivraison}
                onChange={setFilterLivraison}
                placeholder="N° Bon de livraison (Livraison)"
                ariaLabel="Filtrer par numéro de Bon de livraison (Livraison)"
                className="w-full md:w-[240px]"
                monoWhenFilled
              />
              <Select value={filterStatut} onValueChange={setFilterStatut}>
                <SelectTrigger className="w-full md:w-[165px]">
                  <SelectValue placeholder="Statut" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les statuts</SelectItem>
                  <SelectItem value="Livré">Livré</SelectItem>
                  <SelectItem value="Chargé">Chargé</SelectItem>
                  <SelectItem value="En cours">En cours</SelectItem>
                  <SelectItem value="En attente">En attente</SelectItem>
                </SelectContent>
              </Select>
              <Select value={filterProduit} onValueChange={setFilterProduit}>
                <SelectTrigger className="w-full md:w-[210px]">
                  <SelectValue placeholder="Article" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les articles</SelectItem>
                  {articles.map((a) => (
                    <SelectItem key={a} value={a}>
                      {a}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={filterCanal} onValueChange={setFilterCanal}>
                <SelectTrigger className="w-full md:w-[155px]">
                  <SelectValue placeholder="Canal" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous canaux</SelectItem>
                  {canaux.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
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
                    <TableHead className="min-w-[115px]">Livraison</TableHead>
                    <TableHead className="min-w-[115px]">Facture</TableHead>
                    <TableHead className="min-w-[105px]">
                      Date facture
                    </TableHead>
                    <TableHead className="min-w-[200px]">
                      Client (Nom 1)
                    </TableHead>
                    <TableHead className="min-w-[190px]">
                      Désignation article
                    </TableHead>
                    <TableHead className="min-w-[95px]">Canal</TableHead>
                    <TableHead className="min-w-[115px] text-right">
                      Qté facturée
                    </TableHead>
                    <TableHead className="min-w-[95px] text-right">
                      Prix unit.
                    </TableHead>
                    <TableHead className="min-w-[135px] text-right">
                      Valeur nette
                    </TableHead>
                    <TableHead className="min-w-[135px]">Dépôt</TableHead>
                    <TableHead className="min-w-[175px]">Transporter</TableHead>
                    <TableHead className="min-w-[155px]">Camion</TableHead>
                    <TableHead className="min-w-[140px]">Statut</TableHead>
                    <TableHead className="min-w-[105px] text-right">
                      Écart-type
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
                        colSpan={15}
                        className="text-center py-8 text-muted-foreground"
                      >
                        Aucun bon de livraison trouvé. Importez un fichier Excel
                        « Bon de livraison » ou créez-en un manuellement.
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginated.map((item) => {
                      const assignedTransporter = item.transporterId
                        ? transportersMap.get(item.transporterId)
                        : undefined;
                      const rowCamions = assignedTransporter?.camions ?? [];

                      return (
                        <TableRow key={item.id}>
                          <TableCell className="font-mono font-semibold">
                            {item.livraison}
                          </TableCell>
                          <TableCell>
                            <div className="font-mono text-xs">
                              {item.facture || "—"}
                            </div>
                            {item.typeFacture === "S1" && (
                              <Badge
                                variant="destructive"
                                className="text-[10px] px-1.5 py-0"
                              >
                                Annulation S1
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell>{fmtDate(item.dateFacture)}</TableCell>
                          <TableCell>
                            <div className="font-medium">{item.nomClient}</div>
                            {item.codeClient && (
                              <div className="text-xs text-muted-foreground">
                                {item.codeClient}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="font-medium">
                              {item.designationArticle}
                            </div>
                            {item.categorieProduit && (
                              <div className="text-xs text-muted-foreground">
                                {item.categorieProduit}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>{item.libelleCanal || "—"}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {fmtNum(item.qteFactureeUgs)} {item.uniteQteBase}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {fmtNum(item.creditPrix, 2)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums font-medium">
                            {fmtNum(item.valeurNette)} {item.devise}
                          </TableCell>
                          <TableCell>{item.depot || "—"}</TableCell>
                          <TableCell>
                            <Select
                              value={item.transporterId || "__none__"}
                              onValueChange={(val) =>
                                handleTransporterChange(item, val)
                              }
                              disabled={isPending}
                            >
                              <SelectTrigger className="h-8 w-[165px] text-xs">
                                <SelectValue placeholder="Sélectionner...">
                                  {item.transporterNom || "Aucun"}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__none__">Aucun</SelectItem>
                                {transporters.map((t) => (
                                  <SelectItem key={t.id} value={t.id}>
                                    {t.nom}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell>
                            <Select
                              value={item.camionId || "__none__"}
                              onValueChange={(val) =>
                                handleCamionChange(item, val)
                              }
                              disabled={
                                isPending ||
                                !item.transporterId ||
                                rowCamions.length === 0
                              }
                            >
                              <SelectTrigger className="h-8 w-[145px] text-xs font-mono">
                                <SelectValue placeholder="—">
                                  {item.camionMatricule || "—"}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__none__">Aucun</SelectItem>
                                {rowCamions.map((c) => (
                                  <SelectItem key={c.id} value={c.id}>
                                    {c.matricule}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell>
                            <Select
                              value={item.statut}
                              onValueChange={(val) =>
                                handleStatusChange(item, val as DeliveryStatut)
                              }
                              disabled={isPending}
                            >
                              <SelectTrigger className="h-8 w-[125px] text-xs">
                                <Badge
                                  className={statusBadgeClass(item.statut)}
                                >
                                  {item.statut}
                                </Badge>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Livré">Livré</SelectItem>
                                <SelectItem value="Chargé">Chargé</SelectItem>
                                <SelectItem value="En cours">
                                  En cours
                                </SelectItem>
                                <SelectItem value="En attente">
                                  En attente
                                </SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {item.statut === "Livré" ? (
                              <span>{fmtNum(item.ecartType, 2)} L</span>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                —
                              </span>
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
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
              <div className="text-sm text-muted-foreground">
                Page {page} sur {totalPages} • {filtered.length} bon(s) de
                livraison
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

      <DeliveryFormDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditingItem(undefined);
        }}
        item={editingItem}
        transporters={transporters}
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
              Voulez-vous vraiment supprimer le bon de livraison{" "}
              <strong>{deleteTarget?.livraison}</strong> (
              {deleteTarget?.nomClient}) ?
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
