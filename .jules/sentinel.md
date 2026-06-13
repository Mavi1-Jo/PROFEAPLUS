## 2024-06-13 - [Missing Authorization in Server Actions]
**Vulnerability:** Server actions in `src/app/actions/rubrics.ts` lacked authorization checks, allowing unauthenticated users to call them.
**Learning:** Next.js Server Actions are public endpoints by default. Even if they don't do anything yet (stubs), they need to be protected to prevent unauthorized access when they are implemented, or to prevent unauthorized invocation if they perform any operations.
**Prevention:** Always include authorization checks (e.g., `const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) throw new Error("Unauthorized");`) at the top of every exported server action function.
