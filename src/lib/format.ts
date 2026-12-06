export function gnf(n: number | null | undefined, unit = false): string {
  const v = Math.round(Number(n ?? 0));
  const s = v.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return unit ? `${s} GNF` : s;
}

export function gnfShort(n: number | null | undefined): string {
  const v = Number(n ?? 0);
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(".", ",")} M`;
  return gnf(v);
}

export function hhmm(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const x = typeof d === "string" ? new Date(d) : d;
  return x.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

export function day(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const x = typeof d === "string" ? new Date(d) : d;
  return x.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

export function dayTime(d: string | null | undefined): string {
  if (!d) return "—";
  const x = new Date(d);
  const today = new Date();
  return x.toDateString() === today.toDateString() ? hhmm(x) : `${day(x)} ${hhmm(x)}`;
}

export function ago(d: string | null | undefined): string {
  if (!d) return "jamais";
  const min = Math.round((Date.now() - new Date(d).getTime()) / 60000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} h`;
  return `il y a ${Math.round(h / 24)} j`;
}

export function initials(name: string | null | undefined): string {
  const p = (name ?? "?").trim().split(/\s+/);
  return ((p[0]?.[0] ?? "?") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}

export function phone(p: string | null | undefined): string {
  if (!p) return "—";
  const d = p.replace(/\D/g, "");
  const local = d.startsWith("224") ? d.slice(3) : d;
  return `+224 ${local.replace(/(\d{3})(\d{2})(\d{2})(\d{2})/, "$1 $2 $3 $4")}`;
}

/** Numéro saisi (9 chiffres) → format de la base 224XXXXXXXXX */
export function normalizePhone(p: string): string {
  const d = p.replace(/\D/g, "");
  return d.length === 9 ? `224${d}` : d;
}

/** « 07:00:00 » → « 7h », « 20:30:00 » → « 20h30 » (même écriture que l'application). */
export function hourLabel(t: string | null | undefined): string {
  if (!t) return "—";
  const [h, m] = t.split(":");
  return `${Number(h)}h${m && Number(m) ? m : ""}`;
}

/** « 07:00:00 », « 20:00:00 » → « 7h – 20h » */
export function hoursRange(open: string | null | undefined, close: string | null | undefined): string {
  return `${hourLabel(open)} – ${hourLabel(close)}`;
}

/** Type de commande : achat au point de vente ou livraison, de gaz ou de matériel à remplacer.
 *  Une commande sans type (base ancienne) reste une livraison de gaz. */
export function orderTypeLabel(kind?: string | null, mode?: string | null): string {
  return `${mode === "achat" ? "Achat" : "Livraison"} de ${kind === "materiel" ? "matériel" : "gaz"}`;
}

/** Ce qui est commandé : « 2 × 12,5 kg » ou « Détendeur × 2 ». */
export function orderWhat(o: { kind?: string | null; format: string; quantity: number; item_name?: string | null; item_qty?: number | null }): string {
  if (o.kind === "materiel") return `${o.item_name ?? "Matériel"}${(o.item_qty ?? 1) > 1 ? ` × ${o.item_qty}` : ""}`;
  return `${o.quantity > 1 ? `${o.quantity} × ` : ""}${FORMAT_LABEL[o.format] ?? o.format}`;
}

export const PAYMENT_KIND_LABEL: Record<string, string> = {
  vente: "Vente",
  consigne: "Consigne",
  recharge_portefeuille: "Recharge portefeuille",
  accessoire: "Matériel",
};

export const FORMAT_LABEL: Record<string, string> = { kg6: "6 kg", kg12: "12,5 kg" };

export const PAYMENT_LABEL: Record<string, string> = {
  orange_money: "Orange Money",
  momo: "MTN MoMo",
  especes: "Espèces",
  portefeuille: "Portefeuille",
};

export const CHANNEL_LABEL: Record<string, string> = {
  app: "Application",
  whatsapp: "WhatsApp",
  telephone: "Téléphone",
  ussd: "USSD",
};

export const STATUS_LABEL: Record<string, string> = {
  recue: "Reçue",
  affectee: "Affectée",
  preparee: "Préparée",
  en_route: "En route",
  livree: "Livrée",
  cloturee: "Clôturée",
  echec: "Échec",
  annulee: "Annulée",
};

export const ROLE_LABEL: Record<string, string> = {
  admin: "Administrateur",
  dispatch: "Dispatch",
  agent_appel: "Agent d'appel",
  comptable: "Comptable",
  client: "Client",
  livreur: "Livreur",
  vendeur: "Vendeur",
};

export const BOTTLE_STATUS_LABEL: Record<string, string> = {
  depot: "En dépôt",
  client: "Chez client",
  remplissage: "En remplissage",
  reparation: "En réparation",
  perdue: "Perdue",
  bloquee: "Bloquée",
  transit: "En transit",
};

export const COMPLAINT_LABEL: Record<string, string> = {
  poids: "Poids",
  fuite: "Fuite de gaz",
  collerette: "Collerette",
  bouteille: "Bouteille",
  retard: "Retard",
  livreur: "Livreur",
  materiel: "Matériel",
  autre: "Autre",
};
