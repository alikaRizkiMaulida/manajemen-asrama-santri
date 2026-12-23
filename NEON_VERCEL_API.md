# Panduan Setup Neon Database & Vercel Serverless API Routes

Aplikasi preview ini berjalan langsung dengan backend Express (`server.ts`) dan penyimpanan lokal agar dapat langsung diuji tanpa kredensial eksternal. Saat Anda siap memindahkan ke **Neon Database (Serverless PostgreSQL)** + **Vercel**, ikuti langkah dan handler berparameter (`sql\`...\``) di bawah ini.

## 1. Setup Neon Database
1. Buat project baru di [console.neon.tech](https://console.neon.tech) (pilih region terdekat: **Singapore / ap-southeast-1**).
2. Buka **SQL Editor** di dashboard Neon.
3. Jalankan seluruh isi file **`schema.sql`**.
4. Ganti placeholder `password_hash` di **`seed.sql`** dengan hash produksi (`scrypt` / `bcrypt`), lalu jalankan **`seed.sql`**.
5. Salin **Connection String** (format `postgresql://...sslmode=require`).

## 2. Deploy ke Vercel
1. Install driver Neon di repo Vercel/Next.js Anda:
   ```bash
   npm install @neondatabase/serverless
   ```
2. Tambahkan Environment Variables di **Vercel Project Settings -> Environment Variables**:
   - `DATABASE_URL` = connection string Neon Anda (jangan pernah memakai prefix `VITE_` atau `NEXT_PUBLIC_`).
   - `SESSION_SECRET` = string acak minimal 32 karakter untuk tanda tangan token sesi.
3. Gunakan file `lib/db.js` yang sudah tersedia di project ini.

## 3. Contoh Handler API Routes (Parameterized Queries)

### `GET /api/kamar`
```js
import { sql } from '../../lib/db';

export async function GET() {
  const rows = await sql`
    SELECT
      k.*,
      u.nama_lengkap AS nama_musyrif,
      COUNT(s.id)::int AS jumlah_penghuni
    FROM kamar_asrama k
    LEFT JOIN users u ON u.id = k.musyrif_id
    LEFT JOIN santri s ON s.kamar_id = k.id
    GROUP BY k.id, u.nama_lengkap
    ORDER BY k.nama_gedung ASC, k.nomor_kamar ASC
  `;
  return Response.json(rows);
}
```

### `POST /api/kamar`
```js
import { sql } from '../../lib/db';

export async function POST(req) {
  const { nama_gedung, nomor_kamar, kategori, kapasitas, musyrif_id } = await req.json();
  const [created] = await sql`
    INSERT INTO kamar_asrama (nama_gedung, nomor_kamar, kategori, kapasitas, musyrif_id)
    VALUES (${nama_gedung}, ${nomor_kamar}, ${kategori}, ${Number(kapasitas)}, ${musyrif_id || null})
    RETURNING *
  `;
  return Response.json(created, { status: 201 });
}
```

### `PATCH /api/santri/[id]/pindah-kamar` (Validasi Kapasitas)
```js
import { sql } from '../../lib/db';

export async function PATCH(req, { params }) {
  const santriId = Number(params.id);
  const { kamar_id } = await req.json();

  if (kamar_id !== null) {
    const [kamar] = await sql`
      SELECT k.kapasitas, COUNT(s.id)::int AS terisi
      FROM kamar_asrama k
      LEFT JOIN santri s ON s.kamar_id = k.id AND s.id <> ${santriId}
      WHERE k.id = ${Number(kamar_id)} AND k.status_kamar = 'aktif'
      GROUP BY k.id
    `;
    if (!kamar) return Response.json({ error: 'Kamar tidak ditemukan atau sedang perbaikan' }, { status: 404 });
    if (kamar.terisi >= kamar.kapasitas) {
      return Response.json({ error: 'Kamar tujuan sudah penuh' }, { status: 409 });
    }
  }

  const [updated] = await sql`
    UPDATE santri SET kamar_id = ${kamar_id ? Number(kamar_id) : null}
    WHERE id = ${santriId}
    RETURNING *
  `;
  return Response.json(updated);
}
```

### `PATCH /api/izin/[id]/status` (Sinkronisasi Status Santri)
```js
import { sql } from '../../lib/db';

export async function PATCH(req, { params }) {
  const izinId = Number(params.id);
  const { status_izin, catatan, user_id } = await req.json();

  const [izin] = await sql`
    UPDATE perizinan_asrama
    SET
      status_izin = ${status_izin},
      disetujui_oleh = ${user_id},
      catatan = COALESCE(${catatan || null}, catatan),
      tanggal_kembali_aktual = CASE WHEN ${status_izin} = 'selesai' THEN NOW() ELSE tanggal_kembali_aktual END
    WHERE id = ${izinId}
    RETURNING *
  `;
  if (!izin) return Response.json({ error: 'Izin tidak ditemukan' }, { status: 404 });

  if (status_izin === 'disetujui' || status_izin === 'terlambat') {
    const nextStatus = izin.jenis_izin === 'pulang_menginap' ? 'pulang' : 'izin_keluar';
    await sql`UPDATE santri SET status_keberadaan = ${nextStatus} WHERE id = ${izin.santri_id}`;
  } else if (status_izin === 'selesai') {
    await sql`UPDATE santri SET status_keberadaan = 'di_asrama' WHERE id = ${izin.santri_id}`;
  }

  return Response.json(izin);
}
```

### `POST /api/kebersihan` (Update Skor Kebersihan Terakhir Kamar)
```js
import { sql } from '../../lib/db';

export async function POST(req) {
  const { kamar_id, santri_id, jenis, deskripsi, poin, skor_kebersihan, dicatat_oleh, tanggal } = await req.json();
  const [log] = await sql`
    INSERT INTO log_kebersihan_disiplin (kamar_id, santri_id, jenis, deskripsi, poin, dicatat_oleh, tanggal)
    VALUES (${kamar_id}, ${santri_id || null}, ${jenis}, ${deskripsi}, ${Number(poin)}, ${dicatat_oleh}, ${tanggal})
    RETURNING *
  `;

  if (skor_kebersihan !== undefined && skor_kebersihan !== null) {
    await sql`
      UPDATE kamar_asrama
      SET skor_kebersihan_terakhir = ${Number(skor_kebersihan)}
      WHERE id = ${kamar_id}
    `;
  }

  return Response.json(log, { status: 201 });
}
```

### `GET /api/stats`
```js
import { sql } from '../../lib/db';

export async function GET() {
  const [summary] = await sql`
    SELECT
      (SELECT COALESCE(SUM(kapasitas), 0)::int FROM kamar_asrama) AS total_kapasitas,
      (SELECT COUNT(*)::int FROM santri WHERE kamar_id IS NOT NULL) AS total_terisi,
      (SELECT COUNT(*)::int FROM santri WHERE status_keberadaan = 'di_asrama') AS santri_di_asrama,
      (SELECT COUNT(*)::int FROM perizinan_asrama WHERE status_izin = 'menunggu') AS izin_menunggu,
      (SELECT COUNT(*)::int FROM perizinan_asrama WHERE status_izin = 'terlambat') AS izin_terlambat
  `;
  const leaderboard = await sql`
    SELECT id, nama_gedung, nomor_kamar, kategori, skor_kebersihan_terakhir
    FROM kamar_asrama
    ORDER BY skor_kebersihan_terakhir DESC
    LIMIT 10
  `;
  return Response.json({ ...summary, leaderboard_kebersihan: leaderboard });
}
```
