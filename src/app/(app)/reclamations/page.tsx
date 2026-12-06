"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Send } from "lucide-react";
import { Chip, ErrorBox, Loading, Tabs, Topbar, Who } from "@/components/ui";
import { useAuth } from "@/components/auth";
import { q, useLive } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { COMPLAINT_LABEL, dayTime, hhmm, phone } from "@/lib/format";
import type { Complaint } from "@/lib/types";

type F = "ouvertes" | "urgences" | "resolues" | "messages";

/**
 * Signalement ouvert automatiquement quand le client scanne, à la réception, une autre bouteille
 * que celle préparée pour sa commande (confirm_delivery) : le dispatch doit le rappeler.
 */
function isDeliveryMismatch(c: Complaint): boolean {
  return c.type === "bouteille" && !!c.order_id && (c.description ?? "").startsWith("Le client a scanné");
}

function ComplaintsPage() {
  const params = useSearchParams();
  const [f, setF] = useState<F>(params.get("filtre") === "urgences" ? "urgences" : "ouvertes");
  const [err, setErr] = useState<string | null>(null);
  const { data, error, reload } = useLive(async () => {
    let query = supabase.from("complaints").select("*, customers(full_name, phone), sites(name), orders(ref)").order("created_at", { ascending: false }).limit(200);
    if (f === "ouvertes") query = query.neq("status", "resolu");
    if (f === "urgences") query = query.eq("type", "fuite").neq("status", "resolu");
    if (f === "resolues") query = query.eq("status", "resolu");
    return (await q(query)) as Complaint[];
  }, ["complaints"], [f]);

  async function setStatus(c: Complaint, status: Complaint["status"]) {
    const { error } = await supabase.from("complaints")
      .update({ status, resolved_at: status === "resolu" ? new Date().toISOString() : null }).eq("id", c.id);
    setErr(error?.message ?? null);
    reload();
  }

  return (
    <>
      <Topbar title="Messages et réclamations" sub="Chat client, signalements (poids, collerette, retard), fuites, suivi jusqu'à la résolution" />
      <ErrorBox error={error ?? err} />
      <Tabs<F> value={f} onChange={setF} tabs={[
        { value: "ouvertes", label: "Ouvertes" }, { value: "urgences", label: "Urgences fuite" },
        { value: "resolues", label: "Résolues" }, { value: "messages", label: "Messages clients" },
      ]} />
      {f === "messages" ? <Messages /> : (
        <div className="card">
          {!data ? <Loading /> : (
            <div className="table-wrap">
              <table className="t">
                <thead><tr><th>Reçue</th><th>Type</th><th>Client · site</th><th>Description</th><th>Commande · bouteille</th><th>Statut</th><th></th></tr></thead>
                <tbody>
                  {data.map((c) => (
                    <tr key={c.id} style={c.is_emergency && c.status !== "resolu" ? { background: "#fff7f6" } : undefined}>
                      <td>{dayTime(c.created_at)}</td>
                      <td>{c.is_emergency ? <Chip tone="red"><AlertTriangle size={12} /> Fuite</Chip>
                        : isDeliveryMismatch(c) ? <Chip tone="red">Bouteille non conforme</Chip>
                        : <Chip tone="grey">{COMPLAINT_LABEL[c.type]}</Chip>}</td>
                      <td>{c.customers ? <Who name={c.customers.full_name} detail={phone(c.customers.phone)} light /> : c.sites?.name ?? "—"}</td>
                      <td className="wrap" style={{ maxWidth: 340 }}>{c.description?.replace(/^\[[^\]]+\]\s*/, "")}</td>
                      <td className="mono">{c.orders?.ref ?? "—"}<div className="small muted">{c.bottle_serial ?? ""}</div></td>
                      <td>{c.status === "resolu" ? <Chip tone="green">Résolu</Chip> : c.status === "en_cours" ? <Chip tone="blue">En cours</Chip> : <Chip tone="orange">Ouvert</Chip>}</td>
                      <td style={{ display: "flex", gap: 6 }}>
                        {c.status === "ouvert" && <button className="btn sm outline" onClick={() => setStatus(c, "en_cours")}>Prendre en charge</button>}
                        {c.status !== "resolu" && <button className="btn sm" onClick={() => setStatus(c, "resolu")}>Résolu</button>}
                      </td>
                    </tr>
                  ))}
                  {!data.length && <tr><td colSpan={7} className="empty">Rien à traiter.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </>
  );
}

interface Msg { id: number; thread: string; sender_id: string | null; sender_label: string | null; body: string; created_at: string }

function Messages() {
  const { profile } = useAuth();
  const [thread, setThread] = useState<string | null>(null);
  const [text, setText] = useState("");
  const { data, reload } = useLive(async () => {
    const msgs = (await q(supabase.from("messages").select("*").like("thread", "support:%").order("created_at").limit(1000))) as Msg[];
    const ids = Array.from(new Set(msgs.map((m) => m.thread.slice(8))));
    const customers = ids.length ? (await q(supabase.from("customers").select("id, full_name, phone").in("id", ids))) as { id: string; full_name: string | null; phone: string }[] : [];
    return { msgs, customers: Object.fromEntries(customers.map((c) => [c.id, c])) };
  }, ["messages"]);

  const threads = Array.from(new Set((data?.msgs ?? []).map((m) => m.thread))).reverse();
  const current = thread ?? threads[0] ?? null;
  const msgs = (data?.msgs ?? []).filter((m) => m.thread === current);

  async function send() {
    if (!text.trim() || !current) return;
    await supabase.from("messages").insert({ thread: current, sender_id: profile?.id, sender_label: `${profile?.full_name}, conseiller`, body: text.trim() });
    setText("");
    reload();
  }

  if (!data) return <Loading />;
  return (
    <div className="cols-main" style={{ gridTemplateColumns: "300px minmax(0,1fr)" }}>
      <div className="card">
        {threads.map((t) => {
          const c = data.customers[t.slice(8)];
          const last = data.msgs.filter((m) => m.thread === t).at(-1);
          return (
            <button key={t} className="feed-item" style={{ width: "100%", textAlign: "left", background: t === current ? "#f7f9fc" : undefined, borderRadius: 10, padding: 8 }}
                    onClick={() => setThread(t)}>
              <Who name={c?.full_name ?? "Client"} detail={last ? `${hhmm(last.created_at)} · ${last.body.slice(0, 32)}…` : ""} light />
            </button>
          );
        })}
        {!threads.length && <div className="empty">Aucune discussion.</div>}
      </div>
      <div className="card" style={{ display: "flex", flexDirection: "column", minHeight: 420 }}>
        <div style={{ flex: 1 }}>
          {msgs.map((m) => {
            const mine = !!m.sender_id || (m.sender_label ?? "").includes("conseill");
            return (
              <div key={m.id} style={{ display: "flex", justifyContent: mine ? "flex-end" : "flex-start", marginBottom: 8 }}>
                <div style={{ maxWidth: "70%", background: mine ? "var(--blue)" : "#f1f3f6", color: mine ? "#fff" : "var(--text)", padding: "9px 13px", borderRadius: 14 }}>
                  {m.body}<div className="small" style={{ opacity: .7, marginTop: 3 }}>{hhmm(m.created_at)}{m.sender_label ? ` · ${m.sender_label}` : ""}</div>
                </div>
              </div>
            );
          })}
        </div>
        {current && (
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <input className="input" style={{ flex: 1 }} value={text} onChange={(e) => setText(e.target.value)}
                   onKeyDown={(e) => e.key === "Enter" && send()} placeholder="Répondre au client" />
            <button className="btn" onClick={send}><Send size={15} /> Envoyer</button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<Loading />}><ComplaintsPage /></Suspense>;
}
