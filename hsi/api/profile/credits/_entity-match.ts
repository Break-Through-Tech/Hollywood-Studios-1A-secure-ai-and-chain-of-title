import type { NeonQueryFunction } from '@neondatabase/serverless';
import { normalizeTitle, pickEntity, type EntityCandidate, type EntityMatch, type WorkType } from './_suggestions.js';

type CreditLike = { title: string; year: number | null; workType: WorkType | null };

/**
 * Finds the movie/show page for each credit, in one query. Returns one entry
 * per credit, in the same order: the match, or null when there is none or it
 * is ambiguous (see pickEntity).
 */
export async function matchEntities(
  sql: NeonQueryFunction<false, false>,
  credits: CreditLike[],
): Promise<(EntityMatch | null)[]> {
  const titles = [...new Set(credits.map((c) => normalizeTitle(c.title)))];
  if (titles.length === 0) return [];
  const rows = (await sql`
    SELECT id, type, title, slug, year, image_url FROM entities
    WHERE type IN ('movie', 'tvshow')
      AND LOWER(REGEXP_REPLACE(TRIM(title), '[[:space:]]+', ' ', 'g')) = ANY(${titles})
  `) as EntityCandidate[];
  return credits.map((c) => pickEntity(c, rows));
}
