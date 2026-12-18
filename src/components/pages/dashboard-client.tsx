"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Package,
  Truck,
  Check,
  BarChart3,
  Activity,
  ArrowRight,
  TrendingUp,
} from "lucide-react";
import { format, parseISO, startOfWeek } from "date-fns";
import { fr } from "date-fns/locale";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  ComposedChart,
  Line,
} from "recharts";
import type { BlJetA1DTO, DeliveryDTO, SupplyDTO } from "@/shared/schema";
import { ProtectedNav } from "@/components/protected-nav";
import { StatCard } from "@/components/stat-card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface DashboardClientProps {
  supplyItems: SupplyDTO[];
  deliveryItems: DeliveryDTO[];
  blJetA1Items: BlJetA1DTO[];
  username: string;
}

type Granularity = "day" | "week" | "month";

const COLORS = [
  "hsl(var(--chart-1))",
  "hsl(var(--chart-2))",
  "hsl(var(--chart-3))",
  "#16a34a",
];

const fmtNum = (n: number, decimals = 0) =>
  n.toLocaleString("fr-FR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

export function DashboardClient({
  supplyItems,
  deliveryItems,
  blJetA1Items,
  username,
}: DashboardClientProps) {
  const [granularity, setGranularity] = useState<Granularity>("day");

  const deliveredJetA1Items = useMemo(
    () => blJetA1Items.filter((b) => b.statut === "Livré" || b.traite),
    [blJetA1Items],
  );

  const summary = useMemo(() => {
    const supplyQte = supplyItems.reduce(
      (s, i) => s + (parseFloat(i.quantiteCommande) || 0),
      0,
    );
    const supplyTraiteeQte = supplyItems.reduce(
      (s, i) =>
        s +
        (i.statut === "Déposé" || i.statut === "Traité"
          ? parseFloat(i.quantiteCommande) || 0
          : 0),
      0,
    );
    const supplyReste = Math.max(0, supplyQte - supplyTraiteeQte);
    const supplyMigo = supplyItems.filter((i) => i.migo).length;
    const supplyTraites = supplyItems.filter(
      (i) => i.statut === "Traité",
    ).length;

    const jetA1DeliveredQte = deliveredJetA1Items.reduce(
      (s, i) => s + (parseFloat(i.quantite) || 0),
      0,
    );
    const deliveryQte =
      deliveryItems.reduce(
        (s, i) => s + (parseFloat(i.quantiteLivraison) || 0),
        0,
      ) + jetA1DeliveredQte;
    const deliveryVolume = deliveryItems.reduce(
      (s, i) => s + (parseFloat(i.volume) || 0),
      0,
    );
    const deliveryEcart = deliveryItems.reduce(
      (s, i) => s + (parseFloat(i.ecartType) || 0),
      0,
    );
    const deliveryLivres =
      deliveryItems.filter((i) => i.statut === "Livré").length +
      deliveredJetA1Items.length;

    return {
      supplyCount: supplyItems.length,
      supplyQte,
      supplyReste,
      supplyMigo,
      supplyTraites,
      deliveryCount: deliveryItems.length + deliveredJetA1Items.length,
      deliveryQte,
      deliveryVolume,
      deliveryEcart,
      deliveryLivres,
    };
  }, [supplyItems, deliveryItems, deliveredJetA1Items]);

  const salesEvolutionData = useMemo(() => {
    const map = new Map<
      string,
      { key: string; label: string; volume: number; count: number }
    >();

    const addPoint = (rawDate: string, qty: number) => {
      const dateStr = rawDate.slice(0, 10);
      const parsed = parseISO(dateStr);
      if (Number.isNaN(parsed.getTime())) return;

      let key = dateStr;
      let label = format(parsed, "dd/MM/yy");

      if (granularity === "week") {
        const wStart = startOfWeek(parsed, { weekStartsOn: 1 });
        key = format(wStart, "yyyy-MM-dd");
        label = `Sem. ${format(wStart, "dd/MM")}`;
      } else if (granularity === "month") {
        key = format(parsed, "yyyy-MM");
        label = format(parsed, "MMM yyyy", { locale: fr });
      }

      const cur = map.get(key) ?? { key, label, volume: 0, count: 0 };
      cur.volume += qty;
      cur.count += 1;
      map.set(key, cur);
    };

    for (const d of deliveryItems) {
      addPoint(d.dateMiseADispo, parseFloat(d.quantiteLivraison) || 0);
    }
    for (const b of deliveredJetA1Items) {
      addPoint(b.dateBl, parseFloat(b.quantite) || 0);
    }

    return Array.from(map.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((item) => ({
        label: item.label,
        Quantite: Math.round(item.volume),
        Livraisons: item.count,
      }));
  }, [deliveryItems, deliveredJetA1Items, granularity]);

  const productComparisonData = useMemo(() => {
    const map = new Map<
      string,
      { label: string; supply: number; delivery: number }
    >();

    const upsert = (rawName: string) => {
      const clean = rawName.trim() || "Autre";
      const norm = clean.toUpperCase().replace(/\s+/g, " ");
      const existing = map.get(norm);
      if (existing) return existing;
      const entry = { label: clean, supply: 0, delivery: 0 };
      map.set(norm, entry);
      return entry;
    };

    for (const s of supplyItems) {
      upsert(s.designation).supply += parseFloat(s.quantiteCommande) || 0;
    }

    for (const d of deliveryItems) {
      upsert(d.designationArticle).delivery +=
        parseFloat(d.quantiteLivraison) || 0;
    }

    for (const b of deliveredJetA1Items) {
      upsert(b.description || "JET A1").delivery +=
        parseFloat(b.quantite) || 0;
    }

    return Array.from(map.values())
      .map((v) => ({
        name: v.label.length > 18 ? `${v.label.slice(0, 18)}…` : v.label,
        Supply: Math.round(v.supply),
        Delivery: Math.round(v.delivery),
      }))
      .sort((a, b) => b.Supply + b.Delivery - (a.Supply + a.Delivery))
      .slice(0, 6);
  }, [supplyItems, deliveryItems, deliveredJetA1Items]);

  const supplyStatusData = useMemo(() => {
    const counts: Record<string, number> = {
      "En attente": 0,
      Déposé: 0,
      Traité: 0,
    };
    for (const s of supplyItems) {
      counts[s.statut] = (counts[s.statut] || 0) + 1;
    }
    return Object.entries(counts)
      .map(([name, value]) => ({ name, value }))
      .filter((x) => x.value > 0);
  }, [supplyItems]);

  const deliveryStatusData = useMemo(() => {
    const counts: Record<string, number> = {
      "En attente": 0,
      Chargé: 0,
      "En cours": 0,
      Livré: 0,
    };
    for (const d of deliveryItems) {
      counts[d.statut] = (counts[d.statut] || 0) + 1;
    }
    counts["Livré"] += deliveredJetA1Items.length;
    return Object.entries(counts)
      .map(([name, value]) => ({ name, value }))
      .filter((x) => x.value > 0);
  }, [deliveryItems, deliveredJetA1Items]);

  const topClients = useMemo(() => {
    const map: Record<string, { qte: number; vol: number; count: number }> = {};
    for (const d of deliveryItems) {
      if (!map[d.nomClient]) map[d.nomClient] = { qte: 0, vol: 0, count: 0 };
      map[d.nomClient].qte += parseFloat(d.quantiteLivraison) || 0;
      map[d.nomClient].vol += parseFloat(d.volume) || 0;
      map[d.nomClient].count += 1;
    }
    return Object.entries(map)
      .map(([client, v]) => ({ client, ...v }))
      .sort((a, b) => b.qte - a.qte)
      .slice(0, 6);
  }, [deliveryItems]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/5 via-background to-accent/5">
      <ProtectedNav
        username={username}
        title="Dashboard — Vue globale"
        subtitle="Synthèse Supply (Approvisionnement) & Delivery (Ventes / Livraisons)"
      />

      <main className="container mx-auto max-w-screen-2xl px-6 py-8 space-y-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Supply — Bons de commande"
            value={summary.supplyCount}
            icon={Package}
            description={`${fmtNum(summary.supplyQte)} L commandés`}
            tone="orange"
          />
          <StatCard
            title="Supply — MIGO validés"
            value={summary.supplyMigo}
            icon={Check}
            description={`${summary.supplyTraites} traité(s) • Reste ${fmtNum(summary.supplyReste)} L`}
            tone="green"
          />
          <StatCard
            title="Delivery — Bons de livraison"
            value={summary.deliveryCount}
            icon={Truck}
            description={`${fmtNum(summary.deliveryQte)} L • ${summary.deliveryLivres} livré(s)`}
            tone="blue"
          />
          <StatCard
            title="Écart-type cumulé Delivery"
            value={`${fmtNum(summary.deliveryEcart, 2)} L`}
            icon={Activity}
            description={`Volume total : ${fmtNum(summary.deliveryVolume, 2)}`}
            tone="brown"
          />
        </div>

        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-primary" />
                Évolution des livraisons (Delivery)
              </CardTitle>
              <CardDescription>
                Suivi chronologique des quantités livrées et du nombre de bons
              </CardDescription>
            </div>
            <Select
              value={granularity}
              onValueChange={(v) => setGranularity(v as Granularity)}
            >
              <SelectTrigger className="w-[170px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="day">Par jour</SelectItem>
                <SelectItem value="week">Par semaine</SelectItem>
                <SelectItem value="month">Par mois</SelectItem>
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent>
            {salesEvolutionData.length === 0 ? (
              <div className="h-[300px] flex items-center justify-center text-muted-foreground text-sm">
                Importez un fichier « Bon de livraison » dans Delivery pour
                afficher l'évolution des livraisons.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={320}>
                <ComposedChart data={salesEvolutionData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="left" />
                  <YAxis yAxisId="right" orientation="right" />
                  <Tooltip
                    formatter={(value: any, name: string) => [
                      name === "Livraisons"
                        ? `${Number(value).toLocaleString("fr-FR")} bon(s)`
                        : `${Number(value).toLocaleString("fr-FR")} L`,
                      name === "Livraisons"
                        ? "Nombre de bons"
                        : "Quantité livraison",
                    ]}
                  />
                  <Legend />
                  <Bar
                    yAxisId="left"
                    dataKey="Quantite"
                    name="Quantité livraison (L)"
                    fill="hsl(var(--chart-2))"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="Livraisons"
                    name="Bons de livraison"
                    stroke="#16a34a"
                    strokeWidth={3}
                    dot={{ r: 4, fill: "#16a34a" }}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5" />
                Volumes Supply vs Delivery par produit
              </CardTitle>
              <CardDescription>
                Comparaison des quantités commandées (Supply) et facturées
                (Delivery)
              </CardDescription>
            </CardHeader>
            <CardContent>
              {productComparisonData.length === 0 ? (
                <div className="h-[280px] flex items-center justify-center text-muted-foreground text-sm">
                  Importez des fichiers Excel dans Supply ou Delivery pour
                  afficher le graphique.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={productComparisonData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar
                      dataKey="Supply"
                      fill="hsl(var(--chart-2))"
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="Delivery"
                      fill="#16a34a"
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-5 w-5" />
                Statuts Supply &amp; Delivery
              </CardTitle>
              <CardDescription>
                Répartition opérationnelle en temps réel
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground mb-2">
                  Supply ({summary.supplyCount})
                </p>
                {supplyStatusData.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Aucune donnée</p>
                ) : (
                  <ResponsiveContainer width="100%" height={120}>
                    <PieChart>
                      <Pie
                        data={supplyStatusData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={48}
                        isAnimationActive={false}
                      >
                        {supplyStatusData.map((_, i) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
              <div className="border-t pt-4">
                <p className="text-xs font-semibold uppercase text-muted-foreground mb-2">
                  Delivery ({summary.deliveryCount})
                </p>
                {deliveryStatusData.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Aucune donnée</p>
                ) : (
                  <ResponsiveContainer width="100%" height={120}>
                    <PieChart>
                      <Pie
                        data={deliveryStatusData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={48}
                        isAnimationActive={false}
                      >
                        {deliveryStatusData.map((_, i) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Derniers Bons de commande (Supply)</CardTitle>
                <CardDescription>
                  {summary.supplyCount} enregistrement(s)
                </CardDescription>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link href="/supply" className="gap-1">
                  Ouvrir Supply <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {supplyItems.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4">
                  Aucun bon de commande importé.
                </p>
              ) : (
                <div className="space-y-2">
                  {supplyItems.slice(0, 6).map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between border rounded-md px-3 py-2 text-sm"
                    >
                      <div>
                        <p className="font-semibold font-mono">
                          {s.documentAchat} — {s.designation}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {fmtNum(parseFloat(s.quantiteCommande))} L •{" "}
                          {s.fournisseur}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {s.migo && (
                          <Badge className="bg-green-600 text-white">
                            MIGO
                          </Badge>
                        )}
                        <Badge variant="outline">{s.statut}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Top Réceptionnaires Delivery</CardTitle>
                <CardDescription>
                  Classement par quantité livraison cumulée
                </CardDescription>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link href="/delivery" className="gap-1">
                  Ouvrir Delivery <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {topClients.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4">
                  Aucun bon de livraison importé.
                </p>
              ) : (
                <div className="space-y-2">
                  {topClients.map((c) => (
                    <div
                      key={c.client}
                      className="flex items-center justify-between border rounded-md px-3 py-2 text-sm"
                    >
                      <div>
                        <p className="font-semibold">{c.client}</p>
                        <p className="text-xs text-muted-foreground">
                          {c.count} livraison(s) • Volume {fmtNum(c.vol, 2)}
                        </p>
                      </div>
                      <span className="font-bold tabular-nums">
                        {fmtNum(c.qte)} L
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
