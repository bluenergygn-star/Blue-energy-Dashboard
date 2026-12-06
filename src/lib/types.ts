// Types des vues et tables utilisées par le dashboard (voir supabase/migrations).

export type Role = "admin" | "dispatch" | "agent_appel" | "comptable" | "client" | "livreur" | "vendeur";

export interface Profile {
  id: string;
  auth_user_id: string | null;
  full_name: string;
  phone: string | null;
  email: string | null;
  role: Role;
  site_id: string | null;
  vehicle: string | null;
  active: boolean;
  last_seen_at: string | null;
  is_online: boolean | null;
  pending_count: number;
  app_version: string | null;
  device: string | null;
  created_at: string;
}

export interface Kpis {
  orders_today: number;
  orders_waiting: number;
  orders_in_progress: number;
  delivered_today: number;
  avg_delivery_minutes: number | null;
  weighed_pct: number;
  emergencies_open: number;
  complaints_open: number;
  cash_to_reconcile: number;
  counter_sales_today: number;
  counter_revenue_today: number;
  revenue_today: number;
  pending_sync: number;
  vendors_offline: number;
  sites_with_alerts: number;
  bottles_not_returned_90d: number;
}

export interface OrderRow {
  id: string;
  ref: string;
  customer_id: string;
  customer_name: string | null;
  customer_phone: string;
  is_b2b: boolean;
  area: string | null;
  place: string | null;
  channel: string;
  format: string;
  quantity: number;
  slot: string | null;
  payment: string;
  amount: number;
  status: string;
  driver_id: string | null;
  driver_name: string | null;
  bottle_serial: string | null;
  weighed_kg: number | null;
  failure_reason: string | null;
  site_id: string | null;
  /** Type de commande (absent d'une base ancienne : livraison de gaz). */
  kind?: "gaz" | "materiel";
  mode?: "livraison" | "achat";
  item_code?: string | null;
  item_name?: string | null;
  item_qty?: number;
  created_at: string;
  delivered_at: string | null;
  minutes_open: number;
}

export interface DriverRow {
  id: string;
  full_name: string;
  phone: string | null;
  vehicle: string | null;
  active: boolean;
  is_online: boolean | null;
  last_seen_at: string | null;
  pending_count: number;
  courses_today: number;
  delivered_today: number;
  in_progress: number;
  weighed_today: number;
  cash_to_reconcile: number;
  avg_minutes: number | null;
}

export interface VendorRow {
  id: string;
  full_name: string;
  phone: string | null;
  active: boolean;
  is_online: boolean | null;
  last_seen_at: string | null;
  pending_count: number;
  app_version: string | null;
  device: string | null;
  created_at: string;
  site_id: string;
  site_code: string;
  site_name: string;
  site_kind: string;
  is_open: boolean;
  capacity_6: number;
  capacity_12: number;
  threshold_6: number;
  threshold_12: number;
  full_6: number;
  full_12: number;
  empty_6: number;
  empty_12: number;
  sales_today: number;
  revenue_today: number;
  offline_today: number;
  last_sync: string | null;
  equipment_alerts: number;
  equipment_alert_names: string | null;
  stock_alerts: number;
}

export interface SaleRow {
  id: string;
  client_id: string;
  site_id: string;
  site_name: string;
  vendor_id: string;
  vendor_name: string;
  bottle_serial: string;
  format: string;
  sale_type: string;
  payment: string;
  amount: number;
  deposit_amount: number;
  empty_serial: string | null;
  customer_phone: string | null;
  scanned_at: string;
  received_at: string;
  offline: boolean;
  status: "acceptee" | "refusee";
  reject_reason: string | null;
  unknown_for_site: boolean;
}

export interface SiteRow {
  id: string;
  code: string;
  name: string;
  kind: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  closes_at: string | null;
  /** Heures d'ouverture réglées par le vendeur (« 07:00:00 »). */
  open_time: string;
  close_time: string;
  /** Interrupteur de blue energy : false = fermeture exceptionnelle. */
  is_open: boolean;
  /** Statut du moment, déduit des heures et de is_open (heure de Conakry). */
  open_now: boolean;
  capacity_6: number;
  capacity_12: number;
  threshold_6: number;
  threshold_12: number;
  full_6: number;
  full_12: number;
  empty_6: number;
  empty_12: number;
  vendor_name: string | null;
  bottles_tracked: number;
}

export interface Equipment {
  id: string;
  site_id: string;
  code: string;
  name: string;
  kind: "fixe" | "accessoire";
  quantity: number;
  threshold: number;
  ok: boolean;
  detail: string | null;
  unit_price: number | null;
}

export interface CustomerRow {
  id: string;
  phone: string;
  full_name: string | null;
  is_b2b: boolean;
  notes: string | null;
  wallet_balance: number;
  created_at: string;
  orders_count: number;
  last_order_at: string | null;
  last_delivery: string | null;
  predicted_refill: string | null;
  channels: string | null;
  area: string | null;
}

export interface Bottle {
  serial: string;
  format: string;
  manufactured_on: string | null;
  requalified_on: string | null;
  next_requalification: string | null;
  status: string;
  is_full: boolean;
  site_id: string | null;
  customer_id: string | null;
  last_weight: number | null;
  last_weighed_at: string | null;
  blocked_reason: string | null;
  updated_at: string;
}

export interface Complaint {
  id: string;
  customer_id: string | null;
  order_id: string | null;
  site_id: string | null;
  bottle_serial: string | null;
  type: string;
  description: string | null;
  status: "ouvert" | "en_cours" | "resolu";
  is_emergency: boolean;
  created_at: string;
  resolved_at: string | null;
  customers?: { full_name: string | null; phone: string } | null;
  sites?: { name: string } | null;
  orders?: { ref: string } | null;
}

/** Ligne de v_phone_conflicts : un numéro dont la fiche client est liée à un compte d'une autre catégorie. */
export interface PhoneConflict {
  phone: string;
  full_name: string;
  profile_role: Role;
  customer_id: string;
  customer_name: string | null;
}

export interface Payment {
  id: string;
  order_id: string | null;
  sale_id: string | null;
  method: string;
  amount: number;
  kind: string;
  collected_by: string | null;
  site_id: string | null;
  reconciled: boolean;
  created_at: string;
  profiles?: { full_name: string; role: Role } | null;
}
