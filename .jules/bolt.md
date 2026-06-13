## 2024-05-18 - Supabase Batch Upsert
**Learning:** When resolving N+1 queries by changing loops to batch arrays, using `.insert()` on a batch array is risky if uniqueness conflicts can occur concurrently, as one failed constraint aborts the whole array insertion.
**Action:** Use `.upsert(array, { onConflict: 'dedupe_key', ignoreDuplicates: true })` to safely bulk insert while silently ignoring specific key conflicts without failing the entire batch transaction.
