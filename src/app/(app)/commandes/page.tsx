"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { Chip, Choices, ErrorBox, Field, Loading, Modal, Tabs, Topbar, Who } from "@/components/ui";
import { OrderStatusChip } from "@/components/chips";
import { useAuth } from "@/components/auth";
import { q, useLive } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { CHANNEL_LABEL, FORMAT_LABEL, PAYMENT_LABEL, gnf, hhmm, normalizePhone, orderTypeLabel, orderWhat, phone, ROLE_LABEL, STATUS_LABEL } from "@/lib/format";
import type { DriverRow, OrderRow } from "@/lib/types";

type Tab = "attente" | "cours" | "retraits" | "livrees" | "cloturees" | "annulees" | "toutes";
const TAB_STATUS: Record<Tab, string[] | null> = {
  attente: ["recue", "echec"],
  cours: ["affectee", "preparee", "en_route"],
  retraits: ["recue", "affectee", "preparee", "en_route", "echec"],  // achats au point de vente, filtrés ci-dessous
  livrees: ["livree"],
  cloturees: ["cloturee"],
  annulees: ["annulee"],
  toutes: null,
};

function OrdersPage() {
  const params = useSearchParams();
  const [tab, setTab] = useState<Tab>("attente");
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(params.get("nouvelle") === "1");
  const [detail, setDetail] = useState<OrderRow | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const { data, error, reload } = useLive(
    async () => {
      let query = supabase.from("v_orders").select("*").order("created_at", { ascending: tab === "attente" || tab === "cours" }).limit(300);
      const st = TAB_STATUS[tab];
      if (st) query = query.in("status", st);
      const [orders, drivers, sites] = await Promise.all([
        q(query),
        q(supabase.from("v_drivers").select("*").eq("active", true).order("full_name")),
        q(supabase.from("sites").select("id, name").order("name")),
      ]);
      return { orders: orders as OrderRow[], drivers: drivers as DriverRow[], sites: sites as { id: string; name: string }[] };
    },
    ["orders", "sites"],
    [tab],
  );

  async function assign(o: OrderRow, driverId: string) {
    setErr(null);
    const { error } = await supabase.from("orders")
      .update({ driver_id: driverId || null, status: driverId ? "affectee" : "recue", failure_reason: null })
      .eq("id", o.id);
    if (error) setErr(error.message);
    reload();
  }

  /** Rattache la commande à un point de vente : son vendeur la voit dans son application et est prévenu à chaque étape. */
  async function attachSite(o: OrderRow, siteId: string) {
    setErr(null);
    const { error } = await supabase.from("orders").update({ site_id: siteId || null }).eq("id", o.id);
    if (error) setErr(error.message);
    reload();
  }

  async function setStatus(o: OrderRow, status: string) {
    setErr(null);
    const { error } = await supabase.from("orders").update({ status }).eq("id", o.id);
    if (error) setErr(error.message.includes("delivered_needs_weight")
      ? "Impossible : une livraison ne peut pas être clôturée sans poids constaté." : error.message);
    reload();
  }

  const s = search.trim().toLowerCase();
  // Un achat au point de vente n'a pas de livreur : il sort de « À affecter » dès qu'il a son point de vente
  // et se suit dans « Retraits » (le vendeur du site le prépare puis le remet au client).
  const inTab = (o: OrderRow) => tab === "retraits" ? o.mode === "achat"
    : tab === "attente" || tab === "cours" ? !(o.mode === "achat" && o.site_id) : true;
  const orders = (data?.orders ?? []).filter(inTab).filter((o) =>
    !s || o.ref.toLowerCase().includes(s) || (o.customer_name ?? "").toLowerCase().includes(s)
    || o.customer_phone.includes(s.replace(/\D/g, "") || "§") || (o.area ?? "").toLowerCase().includes(s));

  return (
    <>
      <Topbar title="Commandes et affectation" sub="Toutes les commandes, quel que soit le canal, triées par créneau et par zone">
        <div className="search"><Search size={16} className="faint" />
          <input placeholder="Réf., client, numéro, quartier" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <button className="btn" onClick={() => setCreating(true)}><Plus size={16} /> Saisir un appel</button>
      </Topbar>
      <ErrorBox error={error ?? err} />
      <Tabs<Tab> value={tab} onChange={setTab} tabs={[
        { value: "attente", label: "À affecter" }, { value: "cours", label: "En cours" },
        { value: "retraits", label: "Retraits" }, { value: "livrees", label: "Livrées" }, { value: "cloturees", label: "Clôturées" },
        { value: "annulees", label: "Annulées" }, { value: "toutes", label: "Toutes" },
      ]} />
      <div className="card">
        {!data ? <Loading /> : (
          <div className="table-wrap">
            <table className="t">
              <thead><tr>
                <th>Commande</th><th>Client</th><th>Lieu</th><th>Canal · type</th><th>Article</th><th>Créneau</th>
                <th>Paiement</th><th>Point de vente</th><th>Livreur</th><th>Statut</th><th></th>
              </tr></thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="mono"><button onClick={() => setDetail(o)} className="blue">{o.ref}</button>
                      <div className="small muted">{hhmm(o.created_at)} · {Math.max(0, Math.round(o.minutes_open))} min</div></td>
                    <td><Who name={o.customer_name} detail={phone(o.customer_phone)} light /></td>
                    <td className="wrap" style={{ maxWidth: 200 }}>{o.mode === "achat" ? "Retrait au point de vente" : o.area}<div className="small muted">{o.mode === "achat" ? "" : o.place}</div></td>
                    <td>{CHANNEL_LABEL[o.channel]}<div className="small muted">{orderTypeLabel(o.kind, o.mode)}</div></td>
                    <td>{orderWhat(o)}
                      {o.weighed_kg != null && <div className="small green">pesée {String(o.weighed_kg).replace(".", ",")} kg</div>}</td>
                    <td>{o.slot ?? "—"}</td>
                    <td>{PAYMENT_LABEL[o.payment]}<div className="small muted">{gnf(o.amount)}</div></td>
                    <td>
                      {["recue", "echec", "affectee", "preparee", "en_route"].includes(o.status) ? (
                        <select className="input" style={{ height: 34, maxWidth: 170 }} value={o.site_id ?? ""}
                                onChange={(e) => attachSite(o, e.target.value)}>
                          <option value="">{o.mode === "achat" ? "— À choisir —" : "— Aucun —"}</option>
                          {data.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                      ) : (data.sites.find((s) => s.id === o.site_id)?.name ?? "—")}
                    </td>
                    <td>
                      {o.mode === "achat" ? <span className="muted">Pas de livreur</span>
                      : ["recue", "echec", "affectee", "preparee"].includes(o.status) ? (
                        <select className="input" style={{ height: 34, maxWidth: 230 }} value={o.driver_id ?? ""}
                                onChange={(e) => assign(o, e.target.value)}>
                          <option value="">— Affecter —</option>
                          {data.drivers.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.full_name} · {d.in_progress} en cours{d.is_online === false ? " · hors ligne" : ""}
                            </option>
                          ))}
                        </select>
                      ) : (o.driver_name ?? "—")}
                    </td>
                    <td><OrderStatusChip status={o.status} mode={o.mode} />
                      {o.failure_reason && <div className="small red" style={{ marginTop: 3 }}>{o.failure_reason}</div>}</td>
                    <td>
                      {o.status === "livree" && o.mode !== "achat" && <>
                        <button className="btn sm outline" onClick={() => setStatus(o, "cloturee")}>Clôturer</button>
                        <div className="small muted" style={{ marginTop: 3 }}>le client confirme en scannant</div>
                      </>}
                      {o.status === "echec" && !o.driver_id && <Chip tone="orange">Relance</Chip>}
                    </td>
                  </tr>
                ))}
                {!orders.length && <tr><td colSpan={11} className="empty">Aucune commande.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {creating && <NewOrder onClose={() => setCreating(false)} onDone={() => { setCreating(false); reload(); }} />}
      {detail && <OrderDetail order={detail} onClose={() => setDetail(null)} onStatus={(st) => { setStatus(detail, st); setDetail(null); }} />}
    </>
  );
}

function OrderDetail({ order: o, onClose, onStatus }: { order: OrderRow; onClose: () => void; onStatus: (s: string) => void }) {
  const { data } = useLive(
    async () => q(supabase.from("order_events").select("status, note, at").eq("order_id", o.id).order("at")),
    ["order_events"],
    [o.id],
  );
  const events = (data ?? []) as { status: string; note: string | null; at: string }[];
  return (
    <Modal title={`Commande ${o.ref}`} sub={`${o.customer_name ?? ""} · ${phone(o.customer_phone)}`} onClose={onClose}
           footer={<>
             {!["cloturee", "livree", "annulee"].includes(o.status) && <button className="btn ghost" onClick={() => onStatus("echec")}>Marquer en échec</button>}
             <button className="btn" onClick={onClose}>Fermer</button>
           </>}>
      <div className="note" style={{ marginBottom: 12 }}>
        {o.mode === "achat" ? "Retrait au point de vente" : `${o.area ?? ""} · ${o.place ?? ""}`}<br />
        {orderTypeLabel(o.kind, o.mode)} · {orderWhat(o)} · {PAYMENT_LABEL[o.payment]} · {gnf(o.amount, true)}
        {o.kind !== "materiel" && <><br />Bouteille : {o.bottle_serial ?? "non scannée"} · Poids : {o.weighed_kg != null ? `${o.weighed_kg} kg` : "—"}</>}
      </div>
      <h3 style={{ fontSize: 14, fontWeight: 500, marginBottom: 6 }}>Historique</h3>
      {events.map((e, i) => (
        <div key={i} className="feed-item">
          <span className="muted mono" style={{ width: 50 }}>{hhmm(e.at)}</span>
          <span>{STATUS_LABEL[e.status]}{e.note ? ` · ${e.note}` : ""}</span>
        </div>
      ))}
    </Modal>
  );
}

function NewOrder({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { profile } = useAuth();
  const [tel, setTel] = useState("");
  const [name, setName] = useState("");
  const [customer, setCustomer] = useState<{ id: string; full_name: string | null } | null>(null);
  const [addresses, setAddresses] = useState<{ id: string; label: string; area: string | null; landmark: string | null }[]>([]);
  const [addressId, setAddressId] = useState<string>("new");
  const [area, setArea] = useState("");
  const [landmark, setLandmark] = useState("");
  const [format, setFormat] = useState<"kg6" | "kg12">("kg12");
  const [qty, setQty] = useState(1);
  const [slot, setSlot] = useState("Au plus tôt");
  const [payment, setPayment] = useState<"especes" | "orange_money" | "momo">("especes");
  const [channel, setChannel] = useState<"telephone" | "whatsapp">("telephone");
  const [siteId, setSiteId] = useState("");
  const [mode, setMode] = useState<"livraison" | "achat">("livraison");
  const [kind, setKind] = useState<"gaz" | "materiel">("gaz");
  const [itemCode, setItemCode] = useState("");
  const [taken, setTaken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const { data: sites } = useLive(async () => q(supabase.from("sites").select("id, name").order("name")), [], []);
  // Matériel à vendre : celui des points de vente (le prix est celui du site ; le moins cher du réseau sans site)
  const { data: equipment } = useLive(async () => q(supabase.from("equipment")
    .select("code, name, unit_price, site_id").eq("kind", "accessoire").not("unit_price", "is", null).order("name")), [], []);
  const items = (() => {
    const list = ((equipment ?? []) as { code: string; name: string; unit_price: number; site_id: string }[])
      .filter((e) => !siteId || e.site_id === siteId);
    const byCode = new Map<string, { code: string; name: string; unit_price: number }>();
    for (const e of list) if (!byCode.has(e.code) || e.unit_price < byCode.get(e.code)!.unit_price) byCode.set(e.code, e);
    return Array.from(byCode.values());
  })();

  async function lookup() {
    const p = normalizePhone(tel);
    setTaken(null);
    if (p.length < 12) return;
    // Un numéro ne peut être que client, livreur ou vendeur : une commande ne se prend pas sur le numéro d'un livreur ou d'un vendeur.
    const { data: owner } = await supabase.from("profiles").select("full_name, role").eq("phone", p).maybeSingle();
    if (owner && owner.role !== "client") {
      setTaken(`Ce numéro est celui de ${owner.full_name} (${ROLE_LABEL[owner.role] ?? owner.role}). Un numéro ne peut avoir qu'une seule catégorie : demandez au client un autre numéro.`);
      setCustomer(null);
      return;
    }
    const { data: c } = await supabase.from("customers").select("id, full_name").eq("phone", p).maybeSingle();
    setCustomer(c);
    if (c) {
      setName(c.full_name ?? "");
      const { data: a } = await supabase.from("addresses").select("id, label, area, landmark").eq("customer_id", c.id);
      setAddresses(a ?? []);
      setAddressId(a && a.length ? a[0].id : "new");
    } else {
      setAddresses([]);
      setAddressId("new");
    }
  }

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const p = normalizePhone(tel);
      if (p.length < 12) throw new Error("Numéro invalide (9 chiffres)");
      if (taken) throw new Error(taken);
      if (mode === "achat" && !siteId) throw new Error("Achat : choisissez le point de vente où le client passera");
      const item = kind === "materiel" ? items.find((i) => i.code === itemCode) : null;
      if (kind === "materiel" && !item) throw new Error("Choisissez le matériel commandé");
      let cid = customer?.id;
      if (!cid) {
        const c = await q(supabase.from("customers").upsert({ phone: p, full_name: name || null }, { onConflict: "phone" }).select("id").single());
        cid = (c as { id: string }).id;
      }
      let aid: string | null = addressId === "new" ? null : addressId;
      if (!aid && (area || landmark)) {
        const a = await q(supabase.from("addresses").insert({ customer_id: cid, label: "Domicile", area, landmark, created_by: profile?.id }).select("id").single());
        aid = (a as { id: string }).id;
      }
      const price = await q(supabase.from("prices").select("refill_price").eq("format", format).single());
      const amount = item ? item.unit_price * qty : (price as { refill_price: number }).refill_price * qty;
      await q(supabase.from("orders").insert({
        customer_id: cid, address_id: aid, address_text: area || null, landmark: landmark || null,
        channel, format, quantity: item ? 1 : qty, slot, payment, site_id: siteId || null,
        amount, created_by: profile?.id,
        // Le type n'est envoyé que s'il sort de la livraison de gaz : une base pas encore mise à jour continue de fonctionner.
        ...(kind !== "gaz" || mode !== "livraison" ? { kind, mode } : {}),
        ...(item ? { item_code: item.code, item_name: item.name, item_qty: qty } : {}),
      }).select("id"));
      onDone();
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      setErr(/column .*(kind|mode|item_)/.test(m) ? "La base n'est pas à jour pour les achats et le matériel : rejouez installation_complete.sql dans Supabase." : m);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Saisir une commande" sub="Appel ou WhatsApp : la commande rejoint la même file que l'application" onClose={onClose}
           footer={<><button className="btn ghost" onClick={onClose}>Annuler</button>
             <button className="btn" onClick={save} disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer"}</button></>}>
      <Field label="Canal"><Choices value={channel} onChange={setChannel}
        options={[{ value: "telephone", label: "Téléphone" }, { value: "whatsapp", label: "WhatsApp" }]} /></Field>
      <div className="row">
        <div className="grow"><Field label="Commande"><Choices value={mode} onChange={setMode}
          options={[{ value: "livraison", label: "Livraison" }, { value: "achat", label: "Achat au point de vente" }]} /></Field></div>
        <div className="grow"><Field label="Produit"><Choices value={kind} onChange={setKind}
          options={[{ value: "gaz", label: "Gaz" }, { value: "materiel", label: "Matériel" }]} /></Field></div>
      </div>
      <div className="row">
        <div className="grow"><Field label="Numéro du client">
          <input value={tel} onChange={(e) => setTel(e.target.value)} onBlur={lookup} placeholder="622 45 00 00" />
        </Field></div>
        <div className="grow"><Field label="Nom">
          <input value={name} onChange={(e) => setName(e.target.value)} disabled={!!customer} />
        </Field></div>
      </div>
      {taken && <div className="note" style={{ marginBottom: 12, color: "var(--red)" }}>{taken}</div>}
      {customer && <div className="note" style={{ marginBottom: 12 }}>Client connu : fiche existante, historique tous canaux.</div>}
      {mode === "livraison" && <Field label="Adresse">
        <select value={addressId} onChange={(e) => setAddressId(e.target.value)}>
          {addresses.map((a) => <option key={a.id} value={a.id}>{a.label} · {a.area} · {a.landmark}</option>)}
          <option value="new">Nouvelle adresse</option>
        </select>
      </Field>}
      {mode === "livraison" && addressId === "new" && (
        <div className="row">
          <div className="grow"><Field label="Quartier"><input value={area} onChange={(e) => setArea(e.target.value)} placeholder="Kipé" /></Field></div>
          <div className="grow"><Field label="Repère"><input value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="Après la mosquée, portail vert" /></Field></div>
        </div>
      )}
      <div className="row">
        {kind === "gaz" ? (
          <div className="grow"><Field label="Format"><Choices value={format} onChange={setFormat}
            options={[{ value: "kg6", label: "6 kg" }, { value: "kg12", label: "12,5 kg" }]} /></Field></div>
        ) : (
          <div className="grow"><Field label="Matériel">
            <select value={itemCode} onChange={(e) => setItemCode(e.target.value)}>
              <option value="">— Choisir —</option>
              {items.map((i) => <option key={i.code} value={i.code}>{i.name} · {gnf(i.unit_price)} GNF</option>)}
            </select>
          </Field></div>
        )}
        <div style={{ width: 110 }}><Field label="Quantité">
          <input type="number" min={1} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value)))} />
        </Field></div>
      </div>
      <Field label={mode === "achat" ? "Heure de passage" : "Créneau"}><Choices value={slot} onChange={setSlot}
        options={["Au plus tôt", "8h – 10h", "10h – 12h", "14h – 16h", "16h – 18h", "18h – 20h"].map((v) => ({ value: v, label: v }))} /></Field>
      <Field label={mode === "achat" ? "Point de vente où le client passera" : "Point de vente (facultatif)"}>
        <select value={siteId} onChange={(e) => setSiteId(e.target.value)}>
          <option value="">{mode === "achat" ? "— Choisir —" : "— Aucun —"}</option>
          {((sites ?? []) as { id: string; name: string }[]).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </Field>
      <Field label="Paiement"><Choices value={payment} onChange={setPayment}
        options={[{ value: "especes", label: "Espèces" }, { value: "orange_money", label: "Orange Money" }, { value: "momo", label: "MTN MoMo" }]} /></Field>
      <ErrorBox error={err} />
    </Modal>
  );
}

export default function Page() {
  return <Suspense fallback={<Loading />}><OrdersPage /></Suspense>;
}
