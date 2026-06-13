## $(date +%Y-%m-%d) - Missing Authorization in API Route
**Vulnerability:** IDOR (Insecure Direct Object Reference) in `src/app/api/students/route.ts` where users could fetch students by providing any `courseId` without verifying ownership.
**Learning:** Relying solely on RLS for data isolation in API routes can sometimes obscure explicit logic, and in server-side contexts it's essential to enforce explicit row-level access control.
**Prevention:** Always append `.eq("user_id", user.id)` to Supabase queries when fetching or modifying resources that belong to the authenticated user, especially in server actions and API routes.
