import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { createJiti } = require("jiti");
const { createPool } = require("mysql2");
const { attachDatabasePool } = require("@vercel/functions");
const jiti = createJiti(import.meta.url, { moduleCache: false });
const { attachMySqlPool } = await jiti.import(process.cwd() + "/src/lib/database/vercel-pool.ts");

test("mysql2 lifecycle uses its configured timeout, keeps cleanup, and attaches once", async () => {
  const savedUrl = process.env.VERCEL_URL;
  const savedRegion = process.env.VERCEL_REGION;
  const key = Symbol.for("@vercel/request-context");
  const savedContext = globalThis[key];
  const originalTimer = globalThis.setTimeout;
  const waits = [];
  const delays = [];
  const pools = [];
  process.env.VERCEL_URL = "pool-test.invalid";
  process.env.VERCEL_REGION = "iad1";
  globalThis[key] = { get: () => ({ waitUntil: (promise) => waits.push(promise) }) };
  // Exercise the installed SDK's real release handler without a database or a long wait.
  globalThis.setTimeout = (callback, delay, ...args) => {
    delays.push(delay);
    return originalTimer(callback, 0, ...args);
  };
  try {
    for (const idleTimeout of [5000, 1200]) {
      const pool = createPool({ connectionLimit: 2, maxIdle: 0, idleTimeout });
      pools.push(pool);
      const originalConfig = pool.config;
      const originalConnectionConfig = pool.config.connectionConfig;
      const originalOn = pool.on;
      attachMySqlPool(pool);
      attachMySqlPool(pool);
      assert.equal(pool.listenerCount("release"), 1);
      assert.equal(pool.config, originalConfig);
      assert.equal(pool.config.connectionConfig, originalConnectionConfig);
      assert.equal(pool.on, originalOn);
      assert.equal(pool.config.connectionLimit, 2);
      assert.equal(pool.config.maxIdle, 0);
      const start = delays.length;
      const before = waits.length;
      pool.emit("release");
      assert.deepEqual(delays.slice(start), [idleTimeout + 100]);
      assert.equal(waits.length, before + 1, "Vercel background cleanup remains attached");
      await waits.at(-1);
      // Repeated releases still register cleanup with the same configured timeout.
      pool.emit("release");
      assert.equal(delays.at(-1), idleTimeout + 100);
      await waits.at(-1);
    }
    const invalid = createPool({ connectionLimit: 2, maxIdle: 0, idleTimeout: -1 });
    pools.push(invalid);
    assert.throws(() => attachMySqlPool(invalid), /positive MySQL pool idle timeout/);
    assert.equal(invalid.listenerCount("release"), 0);
    // Retain proof that passing the raw mysql2 pool selects the SDK's 60-second fallback.
    const raw = createPool({ connectionLimit: 2, maxIdle: 0, idleTimeout: 5000 });
    pools.push(raw);
    attachDatabasePool(raw);
    raw.emit("release");
    assert.equal(delays.at(-1), 60100);
    await waits.at(-1);
  } finally {
    globalThis.setTimeout = originalTimer;
    for (const pool of pools) await new Promise((resolve) => pool.end(resolve));
    await Promise.all(waits);
    if (savedUrl === undefined) delete process.env.VERCEL_URL; else process.env.VERCEL_URL = savedUrl;
    if (savedRegion === undefined) delete process.env.VERCEL_REGION; else process.env.VERCEL_REGION = savedRegion;
    if (savedContext === undefined) delete globalThis[key]; else globalThis[key] = savedContext;
  }
});
