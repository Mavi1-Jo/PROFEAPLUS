## $(date +%Y-%m-%d) - Optimize Supabase Rule 4 Upserts
**Learning:** Sequential DB hits inside loops (N+1 queries) for upserting and logging events can be significantly optimized by fetching state in a single query using \`.in()\` and processing batch inserts/updates.
**Action:** Always prefer batch processing over sequential DB interaction for roster-level updates in Supabase to minimize round trips and improve scalability.
