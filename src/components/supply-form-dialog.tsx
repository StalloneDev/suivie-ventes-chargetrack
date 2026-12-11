"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { format } from "date-fns";
import {
  supplyInputSchema,
  type SupplyDTO,
  type SupplyInput,
  type SupplyStatut,
} from "@/shared/schema";
import { createSupplyAction, updateSupplyAction } from "@/actions/supply";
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

interface SupplyFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item?: SupplyDTO;
  onSaved?: (saved: SupplyDTO) => void;
}

const asNumber = (v: string | number | undefined) =>
  typeof v === "string" ? Number.parseFloat(v) || 0 : Number(v ?? 0);

function getDefaultValues(item?: SupplyDTO): SupplyInput {
  if (item) {
    return {
      documentAchat: item.documentAchat,
      dateDocument: item.dateDocument.slice(0, 10),
      article: item.article,
      designation: item.designation,
      quantiteCommande: asNumber(item.quantiteCommande),
      resteALivrerQte: asNumber(item.resteALivrerQte),
      resteAFacturerQte: 0,
      resteAFacturerVal: 0,
      resteALivrerVal: asNumber(item.resteALivrerVal),
      prixNet: asNumber(item.prixNet),
      organisationAchats: "",
      fournisseur: item.fournisseur,
      division: "",
      statut: item.statut,
      migo: item.statut === "Traité" ? true : item.migo,
    };
  }

  return {
    documentAchat: "",
    dateDocument: format(new Date(), "yyyy-MM-dd"),
    article: "1090000001",
    designation: "GASOIL",
    quantiteCommande: 0,
    resteALivrerQte: 0,
    resteAFacturerQte: 0,
    resteAFacturerVal: 0,
    resteALivrerVal: 0,
    prixNet: 0,
    organisationAchats: "",
    fournisseur: "20000175   DPB",
    division: "",
    statut: "En attente",
    migo: false,
  };
}

export function SupplyFormDialog({
  open,
  onOpenChange,
  item,
  onSaved,
}: SupplyFormDialogProps) {
  const { toast } = useToast();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const isEditing = !!item;

  const form = useForm<SupplyInput>({
    resolver: zodResolver(supplyInputSchema),
    defaultValues: getDefaultValues(item),
  });

  useEffect(() => {
    if (open) {
      form.reset(getDefaultValues(item));
    }
  }, [open, item, form]);

  const currentStatut = form.watch("statut");

  useEffect(() => {
    if (currentStatut === "Traité") {
      form.setValue("migo", true);
    }
  }, [currentStatut, form]);

  const onSubmit = (data: SupplyInput) => {
    startTransition(async () => {
      const payload: SupplyInput = {
        ...data,
        migo: data.statut === "Traité" ? true : data.migo,
      };
      const result = isEditing
        ? await updateSupplyAction(item.id, payload)
        : await createSupplyAction(payload);

      if (!result.ok) {
        toast({
          title: "Erreur",
          description: result.error,
          variant: "destructive",
        });
        return;
      }

      toast({
        title: isEditing
          ? "Bon de commande modifié"
          : "Bon de commande créé",
        description: `Document ${result.data.documentAchat} enregistré avec succès.`,
      });
      onSaved?.(result.data);
      onOpenChange(false);
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEditing
              ? "Modifier le Bon de commande"
              : "Nouveau Bon de commande (Supply)"}
          </DialogTitle>
          <DialogDescription>
            Champs essentiels du bon de commande + Statut et MIGO.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              <FormField
                control={form.control}
                name="documentAchat"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Document d'achat *</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Ex: 4520003321" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="dateDocument"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Date du document *</FormLabel>
                    <FormControl>
                      <Input {...field} type="date" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="article"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Article *</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Ex: 1090000000" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="designation"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Désignation *</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        placeholder="Ex: ESSENCE SANS PLOMB, GASOIL"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="quantiteCommande"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Quantité commandée (L) *</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        step="0.001"
                        min="0"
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
                name="prixNet"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Prix net (XOF)</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        step="0.01"
                        min="0"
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
                name="resteALivrerQte"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Reste à livrer (L)</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        step="0.001"
                        min="0"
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
                name="resteALivrerVal"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Reste à livrer (Valeur XOF)</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        step="0.01"
                        min="0"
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
                name="fournisseur"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Fournisseur</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Ex: 20000175   DPB" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="statut"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Statut *</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={(value: SupplyStatut) => {
                        field.onChange(value);
                        if (value === "Traité") {
                          form.setValue("migo", true);
                        } else {
                          form.setValue("migo", false);
                        }
                      }}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Sélectionnez un statut" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="Déposé">Déposé</SelectItem>
                        <SelectItem value="En attente">En attente</SelectItem>
                        <SelectItem value="Traité">Traité</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="migo"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-3 md:col-span-2 mt-auto">
                    <FormControl>
                      <Checkbox
                        checked={currentStatut === "Traité" ? true : field.value}
                        disabled={currentStatut === "Traité"}
                        onCheckedChange={(checked) =>
                          field.onChange(Boolean(checked))
                        }
                      />
                    </FormControl>
                    <div className="space-y-0.5 leading-none">
                      <FormLabel className="cursor-pointer">
                        MIGO (Réception validée)
                      </FormLabel>
                      <p className="text-xs text-muted-foreground">
                        Coché automatiquement si Statut = Traité
                      </p>
                    </div>
                  </FormItem>
                )}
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
                {isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                {isEditing ? "Enregistrer" : "Créer"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
