import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import pg from 'pg';

// Pool compartido de PostgreSQL para todos los grafos LangGraph.
// max: 1 optimizado para entornos Serverless (Vercel).
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 1,
  idleTimeoutMillis: 0,
});

export const checkpointer = new PostgresSaver(pool);

let setupDone = false;
export async function ensureSetup() {
  if (!setupDone) {
    await checkpointer.setup();
    setupDone = true;
  }
}
