/**
 * Koneksi Neon Database (Serverless PostgreSQL) untuk deployment Vercel / Next.js.
 *
 * Cara pakai di Vercel:
 *   npm install @neondatabase/serverless
 *   Tambahkan environment variable DATABASE_URL di Project Settings -> Environment Variables
 *
 * Jangan pernah mengimpor file ini di komponen sisi client (browser).
 */
import { neon } from '@neondatabase/serverless';

export function getDatabaseUrl() {
  const raw =
    process.env.DATABASE_URL ||
    process.env.NEON_DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    '';
  let url = raw.trim();
  if (!url) return null;
  if (url.toLowerCase().startsWith('psql ')) {
    url = url.slice(5).trim();
  }
  if (
    (url.startsWith('"') && url.endsWith('"')) ||
    (url.startsWith("'") && url.endsWith("'"))
  ) {
    url = url.slice(1, -1).trim();
  }
  return url || null;
}

const connectionString = getDatabaseUrl();
if (!connectionString) {
  throw new Error('DATABASE_URL belum diatur di environment variables server.');
}

// Client serverless dengan parameterized tagged template: sql`SELECT * FROM kamar_asrama WHERE id = ${id}`
export const sql = neon(connectionString);
