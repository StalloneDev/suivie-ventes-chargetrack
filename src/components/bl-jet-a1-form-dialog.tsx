"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { format } from "date-fns";
import {
  blJetA1InputSchema,
  type BlJetA1DTO,
  type BlJetA1Input,
  type BlJetA1Statut,
} from "@/shared/schema";
import {
  createBlJetA1Action,
  updateBlJetA1Action,
} from "@/actions/bl-jet-a1";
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
  availableStock: number;
  onSaved?: (saved: BlJetA1DTO) => void;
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
  availableStock,
  onSaved,
}: BlJetA1FormDialogProps) {
  const { toast } = useToast();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const isEditing = !!item;

  const form = useForm<BlJetA1Input>({
    resolver: zodResolver(blJetA1InputSchema),
    defaultValues: getDefaultValues(item),
  });

  useEffect(() => {
    if (open) {
      form.reset(getDefaultValues(item));
    }
  }, [open, item, form]);

  const onSubmit = (data: BlJetA1Input) => {
    startTransition(async () => {
      const result = isEditing
        ? await updateBlJetA1Action(item.id, data)
        : await createBlJetA1Action(data);

      if (!result.ok) {
        toast({
          title: "Erreur",
          description: result.error,
          variant: "destructive",
        });
        return;
      }

      toast({
        title: isEditing ? "BL JET A1 modifié" : "BL JET A1 enregistré",
        description: isEditing
          ? item.blGenerated
            ? "Ligne mise à jour. Vous pouvez maintenant régénérer le bordereau."
            : "Enregistrement mis à jour avec succès."
          : `${data.quantite.toLocaleString("fr-FR")} L déduits du stock Supply JET A1.`,
      });
      onSaved?.(result.data);
      onOpenChange(false);
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {isEditing
              ? "Modifier l'enregistrement BL JET A1"
              : "Nouveau Bordereau JET A1"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "La modification d'une ligne permet de régénérer son bordereau."
              : `Stock disponible dans Supply : ${availableStock.toLocaleString("fr-FR")} L (soustraction automatique dès l'enregistrement).`}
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

              <FormField
                control={form.control}
                name="statut"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Statut *</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={(val: BlJetA1Statut) =>
                        field.onChange(val)
                      }
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Sélectionnez un statut" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="En attente">En attente</SelectItem>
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
                        onCheckedChange={(checked) => field.onChange(!!checked)}
                      />
                    </FormControl>
                    <FormLabel className="font-normal cursor-pointer">
                      Traité
                    </FormLabel>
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
