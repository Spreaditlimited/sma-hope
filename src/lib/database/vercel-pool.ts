import { attachDatabasePool } from "@vercel/functions";
import type { Pool } from "mysql2";

const attachedPools = new WeakSet<Pool>();

/** Preserve Vercel's idle-connection cleanup without its mysql/mysql2 ambiguity. */
export function attachMySqlPool(pool: Pool) {
  if (attachedPools.has(pool)) return;
  const idleTimeout = pool.config.idleTimeout;
  if (typeof idleTimeout !== "number" || !Number.isFinite(idleTimeout) || idleTimeout <= 0) {
    throw new Error("A positive MySQL pool idle timeout is required.");
  }
  // @vercel/functions 3.11.3 checks config.connectionConfig before config.idleTimeout.
  // mysql2 has both, but only the latter holds the pool timeout. Expose the documented
  // mysql2 interface and bind release listeners to the real pool; do not mutate it.
  attachDatabasePool({
    config: { idleTimeout },
    on: pool.on.bind(pool),
  });
  attachedPools.add(pool);
}
