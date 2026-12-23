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

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL belum diatur di environment variables server.');
}

// Client serverless dengan parameterized tagged template: sql`SELECT * FROM kamar_asrama WHERE id = ${id}`
export const sql = neon(process.env.DATABASE_URL);
