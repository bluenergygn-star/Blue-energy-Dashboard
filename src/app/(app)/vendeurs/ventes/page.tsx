"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, ArrowLeft, Check, Download, ScanLine } from "lucide-react";
import { Chip, ErrorBox, Loading, Tabs, Topbar } from "@/components/ui";
import { q, startOfToday, useLive } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { day, FORMAT_LABEL, gnf, hhmm, PAYMENT_LABEL } from "@/lib/format";
import type { SaleRow } from "@/lib/types";

type F = "toutes" | "enligne" | "horsligne" | "refusees" | "inconnues";

export default function SalesPage() {
  const [f, setF] = useState<F>("toutes");
  const [period, setPeriod] = useState<"jour" | "7j">("jour");
  const [err, setErr] = useState<string | null>(null);

  const { data, error } = useLive(
    async () => {
      const since = period === "jour" ? startOfToday() : new Date(Date.now() - 7 * 86400000).toISOString();
      const [sales, pending] = await Promise.all([
        q(supabase.from("v_vendor_sales").select("*").gte("scanned_at", since).order("scanned_at", { ascending: false }).limit(1000)),
        q(supabase.from("profiles").select("pending_count").eq("role", "vendeur")),
      ]);
      return {
        sales: sales as SaleRow[],
        pending: (pending as { pending_count: number }[]).reduce((a, p) => a + p.pending_count, 0),
      };
    },
    ["vendor_sales", "profiles"],
    [period],
  );

  const all = data?.sales ?? [];
  const list = all.filter((s) => f === "toutes" || (f === "enligne" && s.status === "acceptee" && !s.offline)
    || (f === "horsligne" && s.offline) || (f === "refusees" && s.status === "refusee")
    || (f === "inconnues" && s.unknown_for_site));
  const refused = all.filter((s) => s.status === "refusee");

  function exportCsv() {
    const head = ["bouteille", "format", "vendeur", "site", "type", "paiement", "montant", "consigne", "scannee", "recue", "hors_ligne", "statut", "motif"];
    const rows = list.map((s) => [s.bottle_serial, FORMAT_LABEL[s.format], s.vendor_name, s.site_name, s.sale_type, PAYMENT_LABEL[s.payment],
      s.amount, s.deposit_amount, s.scanned_at, s.received_at, s.offline ? "oui" : "non", s.status, s.reject_reason ?? ""]);
    const csv = [head, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `ventes-comptoir-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function blockBottle(serial: string) {
    const { error } = await supabase.from("bottles").update({ status: "bloquee", blocked_reason: "bloquée depuis le dashboard" }).eq("serial", serial);
    setErr(error?.message ?? null);
  }

  return (
    <>
      <Topbar title="Ventes scannées et synchronisation" sub="Chaque bouteille vendue au comptoir passe du stock du site au client">
        <Link className="btn ghost" href="/vendeurs"><ArrowLeft size={16} /> Vendeurs</Link>
        <button className="btn ghost" onClick={() => setPeriod(period === "jour" ? "7j" : "jour")}>
          {period === "jour" ? "Aujourd'hui" : "7 derniers jours"}</button>
        <button className="btn ghost" onClick={exportCsv}><Download size={16} /> Exporter</button>
      </Topbar>
      <ErrorBox error={error ?? err} />
      <Tabs<F> value={f} onChange={setF} tabs={[
        { value: "toutes", label: `Toutes ${all.length}` },
        { value: "enligne", label: `En ligne ${all.filter((s) => s.status === "acceptee" && !s.offline).length}` },
        { value: "horsligne", label: `Hors ligne puis reçues ${all.filter((s) => s.offline).length}` },
        { value: "refusees", label: `Anomalies ${refused.length}` },
        { value: "inconnues", label: `Hors stock du site ${all.filter((s) => s.unknown_for_site).length}` },
      ]} />
      <div className="cols-main">
        <div className="card">
          {!data ? <Loading /> : (
            <div className="table-wrap">
              <table className="t">
                <thead><tr><th>Bouteille</th><th>Format</th><th>Vendeur</th><th>Type</th><th>Paiement</th><th>Montant</th>
                  <th>Scannée</th><th>Reçue</th><th>Mode</th></tr></thead>
                <tbody>
                  {list.map((s) => (
                    <tr key={s.id}>
                      <td className="mono"><span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                        <ScanLine size={14} className="faint" />{s.bottle_serial}</span>
                        {s.empty_serial && <div className="small muted">vide : {s.empty_serial}</div>}</td>
                      <td>{FORMAT_LABEL[s.format]}</td>
                      <td>{s.vendor_name}<div className="small muted">{s.site_name}</div></td>
                      <td>{s.sale_type === "echange" ? "Échange" : "1re + consigne"}</td>
                      <td>{PAYMENT_LABEL[s.payment]}</td>
                      <td>{gnf(s.amount)}</td>
                      <td>{hhmm(s.scanned_at)}{period !== "jour" && <div className="small muted">{day(s.scanned_at)}</div>}</td>
                      <td>{hhmm(s.received_at)}</td>
                      <td>{s.status === "refusee" ? <Chip tone="red">{s.reject_reason ?? "Refusée"}</Chip>
                        : s.offline ? <Chip tone="blue">Hors ligne · reçue</Chip> : <Chip tone="green">En ligne</Chip>}
                        {s.unknown_for_site && s.status === "acceptee" && <div style={{ marginTop: 3 }}><Chip tone="orange">hors stock du site</Chip></div>}</td>
                    </tr>
                  ))}
                  {!list.length && <tr><td colSpan={9} className="empty">Aucune vente.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="grid">
          {(data?.pending ?? 0) > 0 && (
            <div className="card" style={{ background: "var(--orange-light)" }}>
              <h3 className="orange">{data?.pending} vente(s) en attente</h3>
              <div className="small orange">Gardées sur des téléphones hors ligne. Elles arriveront avec leur heure de scan réelle.</div>
            </div>
          )}
          <div className="card">
            <h3>Contrôles automatiques</h3>
            {["Bouteille connue du parc et au bon site", "Stock du site décrémenté, vide ajouté",
              "Une bouteille ne peut être vendue deux fois", "Bouteille bloquée : vente refusée"].map((t, i) => (
              <div key={t} className="feed-item" style={{ padding: "7px 0" }}>
                {i < 3 ? <Check size={15} className="green" /> : <AlertTriangle size={15} className="red" />}<span className="small">{t}</span>
              </div>
            ))}
            <div className="note" style={{ marginTop: 6 }}>Un envoi répété après une coupure n&apos;est compté qu&apos;une fois (identifiant de vente du téléphone).</div>
          </div>
          {refused.slice(0, 3).map((s) => (
            <div key={s.id} className="card dark">
              <div className="who"><span className="av" style={{ background: "var(--red)" }}><AlertTriangle size={14} /></span>
                <div><div className="n">Anomalie · {s.bottle_serial}</div><div className="d" style={{ color: "#aeb6c2" }}>{s.vendor_name} · {s.site_name} · {hhmm(s.scanned_at)}</div></div></div>
              <div className="small" style={{ color: "#c9d0da", margin: "10px 0", lineHeight: 1.5 }}>{s.reject_reason}. La vente est mise de côté, le vendeur la voit « refusée » dans son application.</div>
              <div style={{ display: "flex", gap: 6 }}>
                <Link href="/reclamations" className="btn sm">Ouvrir les signalements</Link>
                <button className="btn sm" style={{ background: "rgba(255,255,255,.14)" }} onClick={() => blockBottle(s.bottle_serial)}>Bloquer la bouteille</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
