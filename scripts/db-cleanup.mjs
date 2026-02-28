#!/usr/bin/env node
/**
 * Clean up broken generations from the DB.
 * Deletes generations that have zero results with a valid R2 image_url.
 * Expired Replicate delivery URLs don't count as valid.
 * generation_results cascade on delete, so child rows go too.
 *
 * Usage: node scripts/db-cleanup.mjs
 */
import "dotenv/config";
import pg from "pg";
const { Pool } = pg;

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function cleanup() {
  const client = await pool.connect();
  try {
    // First, show all generation_results to understand what we have
    const allResults = await client.query(`
      SELECT gr.id, gr.generation_id, gr.image_url, gr.status, g.label
      FROM generation_results gr
      JOIN generations g ON g.id = gr.generation_id
      ORDER BY g.created_at
    `);

    console.log(`Total generation_results in DB: ${allResults.rows.length}\n`);

    let r2Count = 0;
    let nonR2Count = 0;
    for (const row of allResults.rows) {
      const url = row.image_url || "";
      const isR2 = url.includes(".r2.dev/") || url.includes(".r2.cloudflarestorage.com/");
      if (isR2) {
        r2Count++;
      } else {
        nonR2Count++;
        console.log(`  BAD: [${row.generation_id.slice(0, 8)}...] "${row.label || "(none)"}" → ${url.slice(0, 80) || "(empty)"}`);
      }
    }

    console.log(`\nR2 (valid): ${r2Count}  |  Non-R2 (dead): ${nonR2Count}\n`);

    if (nonR2Count === 0) {
      console.log("No dead results found. DB is clean.");
      return;
    }

    // Delete non-R2 generation_results
    const deleteResults = await client.query(`
      DELETE FROM generation_results
      WHERE image_url IS NULL
         OR (image_url NOT LIKE '%r2.dev/%' AND image_url NOT LIKE '%r2.cloudflarestorage.com/%')
    `);
    console.log(`Deleted ${deleteResults.rowCount} dead generation_results.`);

    // Now delete generations that have zero remaining results
    const deleteGens = await client.query(`
      DELETE FROM generations g
      WHERE NOT EXISTS (
        SELECT 1 FROM generation_results gr WHERE gr.generation_id = g.id
      )
    `);
    console.log(`Deleted ${deleteGens.rowCount} orphaned generations.`);

    console.log("\nDone. DB is clean.");
  } finally {
    client.release();
    await pool.end();
  }
}

cleanup().catch((err) => {
  console.error("Cleanup failed:", err);
  process.exit(1);
});
