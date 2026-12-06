"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";

/**
 * Charge des données et les recharge à chaque changement en temps réel
 * sur les tables indiquées (commandes, ventes scannées, stock…).
 */
export function useLive<T>(
  loader: () => Promise<T>,
  tables: string[],
  deps: unknown[] = [],
): { data: T | null; error: string | null; loading: boolean; reload: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const reload = useCallback(() => {
    loaderRef
      .current()
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setLoading(true);
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const key = tables.join(",");
  useEffect(() => {
    if (!tables.length) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const channel = supabase.channel(`live-${key}-${Math.random().toString(36).slice(2)}`);
    for (const t of tables) {
      channel.on("postgres_changes", { event: "*", schema: "public", table: t }, () => {
        clearTimeout(timer);
        timer = setTimeout(reload, 400);
      });
    }
    channel.subscribe();
    const poll = setInterval(reload, 60_000);
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, reload]);

  return { data, error, loading, reload };
}

/** Exécute une requête Supabase et lève une erreur lisible. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function q<T = any>(p: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return (data ?? []) as T;
}

export function startOfToday(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}
