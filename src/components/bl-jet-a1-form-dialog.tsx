"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FileText, Loader2 } from "lucide-react";
import { format } from "date-fns";
import {
  blJetA1InputSchema,
  type BlJetA1DTO,
  type BlJetA1Input,
  type BlJetA1Statut,
  type JetA1StockSummary,
} from "@/shared/schema";
import {
  createBatchBlJetA1Action,
  updateBlJetA1Action,
} from "@/actions/bl-jet-a1";
import { incrementBordereauNumber } from "@/lib/bl-utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

interface BlJetA1FormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item?: BlJetA1DTO;
  stock: JetA1StockSummary;
  onSaved?: (savedItems: BlJetA1DTO[]) => void;
}

const asNum = (v: string | number | undefined) =>
  typeof v === "string" ? Number.parseFloat(v) || 0 : Number(v ?? 0);

function getDefaultValues(item?: BlJetA1DTO): BlJetA1Input {
  if (item) {
    return {
      dateBl: item.dateBl.slice(0, 10),
      code: item.code,
      description: item.description,
      quantite: asNum(item.quantite),
      camions: item.camions,
      statut: item.statut,
      traite: item.traite,
    };
  }

  return {
    dateBl: format(new Date(), "yyyy-MM-dd"),
    code: "21",
    description: "JET A1",
    quantite: 32000,
    camions: "BB 7229/AF 0336 RB",
    statut: "En attente",
    traite: false,
  };
}

export function BlJetA1FormDialog({
  open,
  onOpenChange,
  item,
  stock,
  onSaved,
}: BlJetA1FormDialogProps) {
  const { toast } = useToast();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const isEditing = !!item;

  // Multi-bordereaux generation fields (creation mode only)
  const [count, setCount] = useState(1);
  const [autoGenerateBl, setAutoGenerateBl] = useState(true);
  const [numeroBordereauStart, setNumeroBordereauStart] = useState("");
  const [numeroBc, setNumeroBc] = useState("");

  const form = useForm<BlJetA1Input>({
    resolver: zodResolver(blJetA1InputSchema),
    defaultValues: getDefaultValues(item),
  });

  useEffect(() => {
    if (open) {
      form.reset(getDefaultValues(item));
      setCount(1);
      setAutoGenerateBl(true);
      setNumeroBordereauStart(stock.nextNumeroBordereau || "000001");
      setNumeroBc(stock.defaultNumeroBc || "");
    }
  }, [open, item, form, stock.nextNumeroBordereau, stock.defaultNumeroBc]);

  const bordereauPreview = useMemo(() => {
    const start = numeroBordereauStart.trim();
    if (!start) return "";
    if (count <= 1) return start;
    const end = incrementBordereauNumber(start, count - 1);
    return `${start} → ${end} (${count} bordereaux)`;
  }, [numeroBordereauStart, count]);

  const onSubmit = (data: BlJetA1Input) => {
    if (!isEditing && autoGenerateBl) {
      if (!numeroBordereauStart.trim()) {
        toast({
          title: "Champ requis",
          description: "Veuillez renseigner le numéro du bordereau de départ.",
          variant: "destructive",
        });
        return;
      }
      if (!numeroBc.trim()) {
        toast({
          title: "Champ requis",
          description:
            "Veuillez renseigner le numéro du bon de commande (BC N°).",
          variant: "destructive",
        });
        return;
      }
    }

    startTransition(async () => {
      if (isEditing) {
        const result = await updateBlJetA1Action(item.id, data);
        if (!result.ok) {
          toast({
            title: "Erreur",
            description: result.error,
            variant: "destructive",
          });
          return;
        }

        toast({
          title: "BL JET A1 modifié",
          description: item.blGenerated
            ? "Ligne mise à jour. Vous pouvez maintenant régénérer le bordereau."
            : "Enregistrement mis à jour avec succès.",
        });
        onSaved?.([result.data]);
        onOpenChange(false);
        router.refresh();
        return;
      }

      const safeCount = Math.max(1, Math.min(50, Math.floor(count) || 1));
      const result = await createBatchBlJetA1Action({
        dateBl: data.dateBl,
        code: data.code,
        description: data.description,
        quantite: data.quantite,
        camions: data.camions,
        count: safeCount,
        autoGenerateBl,
        numeroBordereauStart: numeroBordereauStart.trim(),
        numeroBc: numeroBc.trim(),
      });

      if (!result.ok) {
        toast({
          title: "Erreur",
          description: result.error,
          variant: "destructive",
        });
        return;
      }

      toast({
        title:
          result.data.length > 1
            ? `${result.data.length} bordereaux enregistrés`
            : "BL JET A1 enregistré",
        description: autoGenerateBl
          ? `Créé(s) en attente et bordereau(x) généré(s). Le stock Supply sera déduit dès que « Traité » est coché.`
          : `Créé(s) en attente. Le stock Supply sera déduit dès que « Traité » est coché.`,
      });
      onSaved?.(result.data);
      onOpenChange(false);
      router.refresh();

      if (autoGenerateBl && result.data.length > 0) {
        const url =
          result.data.length === 1
            ? `/bl-jet-a1/${result.data[0]!.id}/bordereau`
            : `/bl-jet-a1/bordereau?ids=${encodeURIComponent(result.data.map((x) => x.id).join(","))}`;
        window.open(url, "_blank", "noopener,noreferrer");
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEditing
              ? "Modifier l'enregistrement BL JET A1"
              : "Nouveau(x) Bordereau(x) JET A1"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "La modification d'une ligne permet de régénérer son bordereau."
              : `Stock Supply disponible : ${stock.totalDisponible.toLocaleString("fr-FR")} L • Créé « En attente » (la déduction s'effectue lorsque « Traité » est coché).`}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="dateBl"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Date *</FormLabel>
                    <FormControl>
                      <Input {...field} type="date" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="code"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Code *</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="21" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description *</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="JET A1" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="quantite"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Quantité (L) *</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        step="0.001"
                        min="0.001"
                        onChange={(e) =>
                          field.onChange(Number.parseFloat(e.target.value) || 0)
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="camions"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Camions *</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="BB 7229/AF 0336 RB" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {!isEditing ? (
                <div className="sm:col-span-2 rounded-lg border p-4 bg-muted/30 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold flex items-center gap-1.5 text-primary">
                        <FileText className="h-4 w-4" />
                        Génération automatique (1 ou plusieurs bordereaux)
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Incrémente le N° Bordereau automatiquement et récupère
                        les 4 derniers chiffres du BC Supply ({stock.activeBcFull || "—"}).
                      </p>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="auto-gen-bl"
                        checked={autoGenerateBl}
                        onCheckedChange={(c) => setAutoGenerateBl(!!c)}
                      />
                      <label
                        htmlFor="auto-gen-bl"
                        className="text-sm font-medium cursor-pointer"
                      >
                        Générer les BL maintenant
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium block">
                        Nombre de bordereaux
                      </label>
                      <Input
                        type="number"
                        min={1}
                        max={50}
                        value={count}
                        onChange={(e) =>
                          setCount(
                            Math.max(
                              1,
                              Math.min(50, Number.parseInt(e.target.value, 10) || 1),
                            ),
                          )
                        }
                      />
                    </div>

                    {autoGenerateBl && (
                      <>
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium block">
                            N° Bordereau de départ *
                          </label>
                          <Input
                            value={numeroBordereauStart}
                            onChange={(e) =>
                              setNumeroBordereauStart(e.target.value)
                            }
                            placeholder={stock.nextNumeroBordereau || "000001"}
                            className="font-mono"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium block">
                            BC N° (4 derniers chiffres) *
                          </label>
                          <Input
                            value={numeroBc}
                            onChange={(e) => setNumeroBc(e.target.value)}
                            placeholder={stock.defaultNumeroBc || "3088"}
                            className="font-mono"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  {autoGenerateBl && bordereauPreview && (
                    <p className="text-xs text-muted-foreground">
                      Séquence générée :{" "}
                      <strong className="font-mono text-foreground">
                        {bordereauPreview}
                      </strong>{" "}
                      • BC N°{" "}
                      <strong className="font-mono text-foreground">
                        {numeroBc || "—"}
                      </strong>
                    </p>
                  )}
                </div>
              ) : (
                <>
                  <FormField
                    control={form.control}
                    name="statut"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Statut *</FormLabel>
                        <Select
                          value={field.value}
                          onValueChange={(val: BlJetA1Statut) => {
                            field.onChange(val);
                            form.setValue("traite", val === "Livré");
                          }}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Sélectionnez un statut" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="En attente">
                              En attente
                            </SelectItem>
                            <SelectItem value="Livré">Livré</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="traite"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-3 mt-6">
                        <FormControl>
                          <Checkbox
                            checked={field.value}
                            onCheckedChange={(checked) => {
                              const next = !!checked;
                              field.onChange(next);
                              form.setValue(
                                "statut",
                                next ? "Livré" : "En attente",
                              );
                            }}
                          />
                        </FormControl>
                        <FormLabel className="font-normal cursor-pointer">
                          Traité (passe à Livré et déduit du stock Supply)
                        </FormLabel>
                      </FormItem>
                    )}
                  />
                </>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isPending}
              >
                Annuler
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                {isEditing
                  ? "Enregistrer"
                  : autoGenerateBl
                    ? count > 1
                      ? `Créer & Générer ${count} BL`
                      : "Créer & Générer BL"
                    : count > 1
                      ? `Créer ${count} lignes`
                      : "Créer"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
