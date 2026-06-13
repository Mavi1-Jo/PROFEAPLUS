## 2025-02-12 - Supabase Batching Reduces Database Roundtrips
**Learning:** Sequential database operations (N+1 selects, updates, or inserts) inside loops create severe performance overhead in Supabase API calls. Benchmarking showed an order-of-magnitude difference when batching queries.
**Action:** When updating or inserting records sequentially, collect parameters in an array. Use `.in()` operators to check existing records in bulk, and send arrays to `.insert()` or `.update()` functions to minimize HTTP roundtrips.
