"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FileText, Loader2 } from "lucide-react";
import {
  generateBlSchema,
  type BlJetA1DTO,
  type GenerateBlInput,
} from "@/shared/schema";
import { generateBlJetA1Action } from "@/actions/bl-jet-a1";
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
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";

interface BlGenerateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: BlJetA1DTO | null;
  onGenerated?: (updated: BlJetA1DTO) => void;
}

export function BlGenerateDialog({
  open,
  onOpenChange,
  item,
  onGenerated,
}: BlGenerateDialogProps) {
  const { toast } = useToast();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const form = useForm<GenerateBlInput>({
    resolver: zodResolver(generateBlSchema),
    defaultValues: {
      numeroBordereau: "",
      numeroBc: "",
    },
  });

  useEffect(() => {
    if (open && item) {
      form.reset({
        numeroBordereau: item.numeroBordereau || "",
        numeroBc: item.numeroBc || "",
      });
    }
  }, [open, item, form]);

  const onSubmit = (values: GenerateBlInput) => {
    if (!item) return;

    startTransition(async () => {
      const result = await generateBlJetA1Action(item.id, values);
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
      onGenerated?.(result.data);
      onOpenChange(false);
      router.refresh();
      window.open(
        `/bl-jet-a1/${result.data.id}/bordereau`,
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
            Générer le Bordereau de Livraison
          </DialogTitle>
          <DialogDescription>
            Renseignez le numéro du bordereau et le numéro du bon de commande.
            Une seule génération est autorisée par enregistrement (sauf
            modification ultérieure de la ligne).
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="numeroBordereau"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Numéro du Bordereau *</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Ex: 000458/2026" autoFocus />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="numeroBc"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Numéro du Bon de Commande (BC N°) *</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Ex: 4520003088" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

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
                Générer le Bordereau
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
