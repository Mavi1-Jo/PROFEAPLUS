
## 2024-06-13 - N+1 Query in Alerts Upsert
**Learning:** Checking the DB state individually inside a loop bounded by the roster size leads to a classic N+1 query issue, increasing latency linearly with roster size.
**Action:** Use batch fetching before the loop using `IN` clauses to map existing DB state. Modify nested functions to optionally accept this state, skipping DB roundtrips.
