import pg from 'pg';
import { env } from '../config/env.js';
import { CATEGORIES, GROUPS } from './categories.js';

/*
 * Creates the client-confirmed Store categories in a new database. Safe for production: it adds only
 * categories that are missing, never changes an existing one, and creates no products, prices or stock.
 *
 *   npm run db:seed:categories -w apps/server        (after migrations)
 */
async function main() {
  const client = new pg.Client({ connectionString: env.DATABASE_URL });
  await client.connect();
  let added = 0;
  try {
    await client.query('BEGIN');
    for (const [index, group] of GROUPS.entries()) {
      const { rowCount } = await client.query(
        `INSERT INTO product_categories (slug, name, description, presentation_mode, sort_order)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT (slug) DO NOTHING`,
        [group.slug, group.name, group.description, group.mode, index]
      );
      added += rowCount ?? 0;
    }
    for (const [index, category] of CATEGORIES.entries()) {
      const { rowCount } = await client.query(
        `INSERT INTO product_categories (slug, parent_id, name, description, presentation_mode, image_src, image_alt, sort_order)
         SELECT $1, id, $3, $4, $5, $6, $7, $8 FROM product_categories WHERE slug = $2
         ON CONFLICT (slug) DO NOTHING`,
        [category.slug, category.parent, category.name, category.description, category.mode, category.image, category.alt, index]
      );
      added += rowCount ?? 0;
    }
    await client.query('COMMIT');
    console.log(`Store categories: ${added} added, ${GROUPS.length + CATEGORIES.length - added} already present.`);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error: Error) => {
  console.error(`Category setup failed: ${error.message}`);
  process.exitCode = 1;
});
