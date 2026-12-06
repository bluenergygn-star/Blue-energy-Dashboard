"use client";

import { Chip, Tone } from "./ui";
import { BOTTLE_STATUS_LABEL, STATUS_LABEL } from "@/lib/format";

const ORDER_TONE: Record<string, Tone> = {
  recue: "orange",
  affectee: "blue",
  preparee: "blue",
  en_route: "solid",
  livree: "green",
  cloturee: "grey",
  echec: "red",
  annulee: "grey",
};

/** Achat au point de vente : pas de livraison, la commande est « prête à retirer » puis « remise ». */
const PICKUP_LABEL: Record<string, string> = { preparee: "Prête à retirer", cloturee: "Remise" };

export function OrderStatusChip({ status, mode }: { status: string; mode?: string }) {
  const label = (mode === "achat" && PICKUP_LABEL[status]) || STATUS_LABEL[status] || status;
  return <Chip tone={ORDER_TONE[status] ?? "grey"}>{label}</Chip>;
}

const BOTTLE_TONE: Record<string, Tone> = {
  depot: "green",
  client: "blue",
  transit: "grey",
  remplissage: "orange",
  reparation: "orange",
  perdue: "red",
  bloquee: "red",
};

export function BottleStatusChip({ status }: { status: string }) {
  return <Chip tone={BOTTLE_TONE[status] ?? "grey"}>{BOTTLE_STATUS_LABEL[status] ?? status}</Chip>;
}

export function OnlineChip({ online, pending, closed }: { online: boolean | null; pending?: number; closed?: boolean }) {
  if (closed) return <Chip tone="grey">Fermé</Chip>;
  if (online === false) return <Chip tone="orange">Hors ligne{pending ? ` · ${pending}` : ""}</Chip>;
  if (online === null) return <Chip tone="grey">Jamais connecté</Chip>;
  return <Chip tone="green">En ligne</Chip>;
}
