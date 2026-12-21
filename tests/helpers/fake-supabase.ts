/* eslint-disable @typescript-eslint/no-explicit-any */
import type { SupabaseClient } from "@supabase/supabase-js";

export interface Call {
  table: string;
  op: "select" | "insert" | "update" | "upsert";
  payload?: unknown;
  filters: Array<[string, unknown]>;
}

type Handler = (call: Call) => { data: unknown; error: unknown } | undefined;

/** Doble minimo y encadenable de supabase-js para pruebas unitarias de servicios. */
export function createFakeDb(handler: Handler) {
  const calls: Call[] = [];
  const db = {
    from(table: string) {
      const call: Call = { table, op: "select", filters: [] };
      const chain: any = {
        select() { return chain; },
        insert(p: unknown) { call.op = "insert"; call.payload = p; return chain; },
        update(p: unknown) { call.op = "update"; call.payload = p; return chain; },
        upsert(p: unknown) { call.op = "upsert"; call.payload = p; return chain; },
        eq(c: string, v: unknown) { call.filters.push([c, v]); return chain; },
        is(c: string, v: unknown) { call.filters.push([c, v]); return chain; },
        order() { return chain; },
        limit() { return chain; },
        single() { return Promise.resolve(run()); },
        maybeSingle() { return Promise.resolve(run()); },
        then(res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) { return Promise.resolve(run()).then(res, rej); },
      };
      function run() {
        calls.push(call);
        return handler(call) ?? { data: null, error: null };
      }
      return chain;
    },
  };
  return { db: db as unknown as SupabaseClient, calls };
}
