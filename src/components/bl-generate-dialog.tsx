"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText, Loader2 } from "lucide-react";
import type { BlJetA1DTO, JetA1StockSummary } from "@/shared/schema";
import {
  generateBatchBlJetA1Action,
  generateBlJetA1Action,
} from "@/actions/bl-jet-a1";
import { incrementBordereauNumber } from "@/lib/bl-utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

interface BlGenerateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: BlJetA1DTO[];
  stock: JetA1StockSummary;
  onGenerated?: (updatedItems: BlJetA1DTO[]) => void;
}

export function BlGenerateDialog({
  open,
  onOpenChange,
  items,
  stock,
  onGenerated,
}: BlGenerateDialogProps) {
  const { toast } = useToast();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [numeroBordereauStart, setNumeroBordereauStart] = useState("");
  const [numeroBc, setNumeroBc] = useState("");

  useEffect(() => {
    if (open && items.length > 0) {
      const first = items[0]!;
      setNumeroBordereauStart(
        first.numeroBordereau || stock.nextNumeroBordereau || "000001",
      );
      setNumeroBc(first.numeroBc || stock.defaultNumeroBc || "");
    }
  }, [open, items, stock.nextNumeroBordereau, stock.defaultNumeroBc]);

  const sequencePreview = useMemo(() => {
    const start = numeroBordereauStart.trim();
    if (!start || items.length <= 1) return "";
    const end = incrementBordereauNumber(start, items.length - 1);
    return `${start} → ${end} (${items.length} bordereaux)`;
  }, [numeroBordereauStart, items.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;

    const startVal = numeroBordereauStart.trim();
    const bcVal = numeroBc.trim();

    if (!startVal) {
      toast({
        title: "Numéro requis",
        description: "Le numéro du bordereau est requis.",
        variant: "destructive",
      });
      return;
    }
    if (!bcVal) {
      toast({
        title: "BC N° requis",
        description: "Le numéro du bon de commande (BC N°) est requis.",
        variant: "destructive",
      });
      return;
    }

    startTransition(async () => {
      if (items.length === 1) {
        const result = await generateBlJetA1Action(items[0]!.id, {
          numeroBordereau: startVal,
          numeroBc: bcVal,
        });
        if (!result.ok) {
          toast({
            title: "Génération impossible",
            description: result.error,
            variant: "destructive",
          });
          return;
        }
        toast({
          title: "Bordereau généré",
          description: `Bordereau N° ${result.data.numeroBordereau} prêt au téléchargement.`,
        });
        onGenerated?.([result.data]);
        onOpenChange(false);
        router.refresh();
        window.open(
          `/bl-jet-a1/${result.data.id}/bordereau`,
          "_blank",
          "noopener,noreferrer",
        );
        return;
      }

      const result = await generateBatchBlJetA1Action({
        ids: items.map((x) => x.id),
        numeroBordereauStart: startVal,
        numeroBc: bcVal,
      });

      if (!result.ok) {
        toast({
          title: "Génération impossible",
          description: result.error,
          variant: "destructive",
        });
        return;
      }

      toast({
        title: `${result.data.length} bordereaux générés`,
        description: `Séquence ${result.data[0]?.numeroBordereau} → ${result.data[result.data.length - 1]?.numeroBordereau} prête.`,
      });
      onGenerated?.(result.data);
      onOpenChange(false);
      router.refresh();
      window.open(
        `/bl-jet-a1/bordereau?ids=${encodeURIComponent(result.data.map((x) => x.id).join(","))}`,
        "_blank",
        "noopener,noreferrer",
      );
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            {items.length > 1
              ? `Générer ${items.length} Bordereaux de Livraison`
              : "Générer le Bordereau de Livraison"}
          </DialogTitle>
          <DialogDescription>
            Numéro pré-incrémenté depuis le dernier bordereau et BC N°
            pré-rempli avec les 4 derniers chiffres du bon de commande Supply (
            {stock.activeBcFull || "—"}).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium block">
              {items.length > 1
                ? "Numéro du Bordereau de départ *"
                : "Numéro du Bordereau *"}
            </label>
            <Input
              value={numeroBordereauStart}
              onChange={(e) => setNumeroBordereauStart(e.target.value)}
              placeholder="Ex: 000001"
              className="font-mono"
              autoFocus
            />
            {sequencePreview && (
              <p className="text-xs text-muted-foreground">
                Séquence :{" "}
                <strong className="font-mono text-foreground">
                  {sequencePreview}
                </strong>
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium block">
              Numéro du Bon de Commande (BC N°) *
            </label>
            <Input
              value={numeroBc}
              onChange={(e) => setNumeroBc(e.target.value)}
              placeholder="Ex: 3088"
              className="font-mono"
            />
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
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {items.length > 1
                ? `Générer ${items.length} BL`
                : "Générer le Bordereau"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
