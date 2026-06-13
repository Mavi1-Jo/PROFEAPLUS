## 2024-05-30 - Fix Missing Authorization (IDOR) in deleteMessage
**Vulnerability:** Insecure Direct Object Reference (IDOR) where any authenticated user could delete any message by guessing its ID.
**Learning:** Supabase service or normal queries in Next.js Server Actions do not inherently enforce ownership unless explicitly chained with an `.eq("user_id", user.id)` clause (if RLS is bypassed or using a client that bypasses it, or just for defense-in-depth).
**Prevention:** Always extract the current user via `await supabase.auth.getUser()` and explicitly constrain all read/write/delete operations on user-owned entities by chaining `.eq("user_id", user.id)`.
