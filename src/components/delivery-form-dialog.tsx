"use client";

import { useEffect, useMemo, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Lock } from "lucide-react";
import { format } from "date-fns";
import {
  deliveryInputSchema,
  type DeliveryDTO,
  type DeliveryInput,
  type DeliveryStatut,
  type TransporterDTO,
} from "@/shared/schema";
import {
  createDeliveryAction,
  updateDeliveryAction,
} from "@/actions/delivery";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

interface DeliveryFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item?: DeliveryDTO;
  transporters: TransporterDTO[];
  onSaved?: (saved: DeliveryDTO) => void;
}

const asNum = (v: string | number | null | undefined) =>
  typeof v === "string" ? Number.parseFloat(v) || 0 : Number(v ?? 0);

function getDefaultValues(item?: DeliveryDTO): DeliveryInput {
  if (item) {
    return {
      dateFacture: item.dateFacture.slice(0, 10),
      dateSaisie: null,
      dateReelleMs: null,
      typeFacture: item.typeFacture,
      designationFacture: item.designationFacture,
      facture: item.facture,
      livraison: item.livraison,
      poste: "",
      article: item.article,
      designationArticle: item.designationArticle,
      canalDistribution: "",
      libelleCanal: item.libelleCanal,
      categorieProduit: item.categorieProduit,
      qteFactureeUgs: asNum(item.qteFactureeUgs),
      codeClient: item.codeClient,
      nomClient: item.nomClient,
      ville: "",
      uniteQteBase: item.uniteQteBase,
      creditPrix: asNum(item.creditPrix),
      valeurNette: asNum(item.valeurNette),
      montantHt: asNum(item.montantHt),
      montantTaxe: asNum(item.montantTaxe),
      qteFactureeBase: 0,
      uniteBase2: "L",
      devise: item.devise,
      conditionsPaiement: item.conditionsPaiement,
      dateEcheance: null,
      groupeClients: "",
      designationGroupe: "",
      secteurActivite: "",
      zoneDistribution: "",
      designationZone: "",
      depot: item.depot,
      pointExpedition: "",
      uniteVente: "L",
      denominateur: 1,
      compteur: 1,
      transporterId: item.transporterId ?? null,
      transporterNom: item.transporterNom ?? "",
      camionId: item.camionId ?? null,
      camionMatricule: item.camionMatricule ?? "",
      statut: item.statut,
      ecartType: item.statut === "Livré" ? asNum(item.ecartType) : 0,
    };
  }

  const today = format(new Date(), "yyyy-MM-dd");
  return {
    dateFacture: today,
    dateSaisie: null,
    dateReelleMs: null,
    typeFacture: "ZB01",
    designationFacture: "MBN Facture Comptant",
    facture: "",
    livraison: "",
    poste: "",
    article: "1090000001",
    designationArticle: "GASOIL",
    canalDistribution: "",
    libelleCanal: "Retail",
    categorieProduit: "AGO(Diesel)",
    qteFactureeUgs: 0,
    codeClient: "",
    nomClient: "",
    ville: "",
    uniteQteBase: "L",
    creditPrix: 0,
    valeurNette: 0,
    montantHt: 0,
    montantTaxe: 0,
    qteFactureeBase: 0,
    uniteBase2: "L",
    devise: "XOF",
    conditionsPaiement: "Paiement immédiat - MRS",
    dateEcheance: null,
    groupeClients: "",
    designationGroupe: "",
    secteurActivite: "",
    zoneDistribution: "",
    designationZone: "",
    depot: "Depot Petrolier",
    pointExpedition: "",
    uniteVente: "L",
    denominateur: 1,
    compteur: 1,
    transporterId: null,
    transporterNom: "",
    camionId: null,
    camionMatricule: "",
    statut: "En attente",
    ecartType: 0,
  };
}

export function DeliveryFormDialog({
  open,
  onOpenChange,
  item,
  transporters,
  onSaved,
}: DeliveryFormDialogProps) {
  const { toast } = useToast();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const isEditing = !!item;

  const form = useForm<DeliveryInput>({
    resolver: zodResolver(deliveryInputSchema),
    defaultValues: getDefaultValues(item),
  });

  useEffect(() => {
    if (open) {
      form.reset(getDefaultValues(item));
    }
  }, [open, item, form]);

  const currentStatut = form.watch("statut");
  const selectedTransporterId = form.watch("transporterId");

  const availableCamions = useMemo(() => {
    if (!selectedTransporterId) return [];
    const found = transporters.find((t) => t.id === selectedTransporterId);
    return found?.camions ?? [];
  }, [transporters, selectedTransporterId]);

  const isLivre = currentStatut === "Livré";

  const onSubmit = (data: DeliveryInput) => {
    startTransition(async () => {
      const payload: DeliveryInput = {
        ...data,
        ecartType: data.statut === "Livré" ? data.ecartType : 0,
      };
      const result = isEditing
        ? await updateDeliveryAction(item.id, payload)
        : await createDeliveryAction(payload);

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
          ? "Bon de livraison modifié"
          : "Bon de livraison créé",
        description: `BL ${result.data.livraison} (${result.data.nomClient}) enregistré.`,
      });
      onSaved?.(result.data);
      onOpenChange(false);
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEditing
              ? "Modifier le Bon de livraison"
              : "Nouveau Bon de livraison (Delivery)"}
          </DialogTitle>
          <DialogDescription>
            Clé unique : Client (Nom 1) + Désignation article + N° Bon de
            livraison.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="rounded-lg border p-4 bg-muted/30 space-y-4">
              <p className="text-sm font-semibold text-primary">
                Suivi Delivery — Transporteur, Statut &amp; Écart-type
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="transporterId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Transporter</FormLabel>
                      <Select
                        value={field.value || "__none__"}
                        onValueChange={(val) => {
                          if (val === "__none__") {
                            field.onChange(null);
                            form.setValue("transporterNom", "");
                            form.setValue("camionId", null);
                            form.setValue("camionMatricule", "");
                          } else {
                            const t = transporters.find((x) => x.id === val);
                            field.onChange(val);
                            form.setValue("transporterNom", t?.nom ?? "");
                            if (t && t.camions.length === 1) {
                              form.setValue("camionId", t.camions[0]!.id);
                              form.setValue(
                                "camionMatricule",
                                t.camions[0]!.matricule,
                              );
                            } else {
                              form.setValue("camionId", null);
                              form.setValue("camionMatricule", "");
                            }
                          }
                        }}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Sélectionnez un transporteur" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="__none__">Aucun</SelectItem>
                          {transporters.map((t) => (
                            <SelectItem key={t.id} value={t.id}>
                              {t.nom} ({t.camions.length} camion
                              {t.camions.length > 1 ? "s" : ""})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="camionId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Camion (Matricule)</FormLabel>
                      <Select
                        value={field.value || "__none__"}
                        disabled={
                          !selectedTransporterId ||
                          availableCamions.length === 0
                        }
                        onValueChange={(val) => {
                          if (val === "__none__") {
                            field.onChange(null);
                            form.setValue("camionMatricule", "");
                          } else {
                            const c = availableCamions.find(
                              (x) => x.id === val,
                            );
                            field.onChange(val);
                            form.setValue(
                              "camionMatricule",
                              c?.matricule ?? "",
                            );
                          }
                        }}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue
                              placeholder={
                                !selectedTransporterId
                                  ? "Choisissez d'abord un transporteur"
                                  : availableCamions.length === 0
                                    ? "Aucun camion disponible"
                                    : "Sélectionnez un matricule"
                              }
                            />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="__none__">Aucun</SelectItem>
                          {availableCamions.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.matricule}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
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
                        onValueChange={(val: DeliveryStatut) => {
                          field.onChange(val);
                          if (val !== "Livré") {
                            form.setValue("ecartType", 0);
                          }
                        }}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Sélectionnez un statut" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="Livré">Livré</SelectItem>
                          <SelectItem value="Chargé">Chargé</SelectItem>
                          <SelectItem value="En cours">En cours</SelectItem>
                          <SelectItem value="En attente">En attente</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="ecartType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="flex items-center gap-1.5">
                        Écart-type (en litres)
                        {!isLivre && (
                          <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                        )}
                      </FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type="number"
                          step="0.001"
                          disabled={!isLivre}
                          value={isLivre ? field.value : 0}
                          placeholder={
                            isLivre ? "Ex: 0.000" : "Réservé au statut Livré"
                          }
                          onChange={(e) =>
                            field.onChange(
                              Number.parseFloat(e.target.value) || 0,
                            )
                          }
                        />
                      </FormControl>
                      {!isLivre && (
                        <p className="text-xs text-muted-foreground">
                          Modifiable uniquement lorsque le statut est « Livré ».
                        </p>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              <FormField
                control={form.control}
                name="livraison"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>N° Bon de livraison (Livraison) *</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Ex: 706018240" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="nomClient"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Client (Nom 1) *</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Ex: JENN SERVICE" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="codeClient"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Code Client</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Ex: 10014031" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="designationArticle"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Désignation article *</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        placeholder="Ex: GASOIL, ESSENCE SANS PLOMB, JET A1"
                      />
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
                    <FormLabel>Code Article</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Ex: 1090000001" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="categorieProduit"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Catégorie / Famille</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        placeholder="Ex: AGO(Diesel), PMS(Petrol)"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="facture"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>N° Facture</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Ex: 848008857" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="dateFacture"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Date de la facture *</FormLabel>
                    <FormControl>
                      <Input {...field} type="date" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="typeFacture"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Type de facture</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Ex: ZB01" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="qteFactureeUgs"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Qté facturée UGS</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        step="0.001"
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
                name="creditPrix"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Prix unitaire</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        step="0.01"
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
                name="valeurNette"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Valeur nette (Total)</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        step="0.01"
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
                name="montantHt"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Montant HT</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        step="0.01"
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
                name="montantTaxe"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Montant Taxes</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        step="0.01"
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
                name="uniteQteBase"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Unité</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="L ou DR" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="libelleCanal"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Canal</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Retail / C & I / Aviation" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="depot"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Dépôt</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Ex: Depot Petrolier" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="conditionsPaiement"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Conditions de paiement</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="devise"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Devise</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="XOF" />
                    </FormControl>
                    <FormMessage />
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
