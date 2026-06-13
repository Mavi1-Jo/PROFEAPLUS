## 2024-06-13 - Missing Server Action Authorization
**Vulnerability:** Unauthenticated users could execute `getAssessments` and `saveAssessment` server actions in `src/app/actions/assessments.ts`.
**Learning:** Next.js Server Actions are public by default and must explicitly verify authorization for every action.
**Prevention:** Always verify authorization at the top of every exported server action using `supabase.auth.getUser()` and throw an error if the user is unauthorized.
