-- ============================================================================
-- Seed Data Realistis — Asrama Santri TPQ / Pesantren Ulul Albab
-- Catatan keamanan: password_hash di bawah adalah placeholder.
-- Saat login/akses pertama di Vercel, aplikasi akan meminta Anda menetapkan
-- kata sandi admin pertama kali (atau membaca ADMIN_INITIAL_PASSWORD).
-- ============================================================================

-- 1. Seed 4 Akun User (Admin, Musyrif, Kepsek, Orang Tua)
INSERT INTO users (username, password_hash, nama_lengkap, role) VALUES
  ('admin',   'REPLACE_WITH_SCRYPT_OR_BCRYPT_HASH_ADMIN',   'Ust. Ahmad Fauzi',        'admin'),
  ('musyrif', 'REPLACE_WITH_SCRYPT_OR_BCRYPT_HASH_MUSYRIF', 'Ust. Muhammad Rizky',     'musyrif'),
  ('kepsek',  'REPLACE_WITH_SCRYPT_OR_BCRYPT_HASH_KEPSEK',  'KH. Abdul Malik, S.Pd.I', 'kepsek'),
  ('ortu',    'REPLACE_WITH_SCRYPT_OR_BCRYPT_HASH_ORTU',    'Bpk. Hendra Gunawan',     'ortu')
ON CONFLICT (username) DO NOTHING;

-- 2. Seed 4 Kamar Asrama (Putra A-01, A-02, Putri B-01, B-02)
INSERT INTO kamar_asrama (nama_gedung, nomor_kamar, kategori, kapasitas, musyrif_id, skor_kebersihan_terakhir, status_kamar)
VALUES
  ('Gedung Al-Farabi', 'A-01', 'putra', 4, (SELECT id FROM users WHERE username = 'musyrif' LIMIT 1), 94, 'aktif'),
  ('Gedung Al-Farabi', 'A-02', 'putra', 3, (SELECT id FROM users WHERE username = 'musyrif' LIMIT 1), 86, 'aktif'),
  ('Gedung Khadijah',  'B-01', 'putri', 4, (SELECT id FROM users WHERE username = 'musyrif' LIMIT 1), 96, 'aktif'),
  ('Gedung Khadijah',  'B-02', 'putri', 2, (SELECT id FROM users WHERE username = 'musyrif' LIMIT 1), 78, 'aktif')
ON CONFLICT (nama_gedung, nomor_kamar) DO NOTHING;

-- 3. Seed 8 Santri terdistribusi dengan variasi status keberadaan
INSERT INTO santri (nis, nama_lengkap, kamar_id, nama_wali, no_wa_wali, wali_user_id, status_keberadaan)
VALUES
  ('UA-2026-001', 'Zayd Al-Faruq',      (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-01' LIMIT 1), 'Bpk. Hendra Gunawan', '6281234567801', (SELECT id FROM users WHERE username = 'ortu' LIMIT 1), 'di_asrama'),
  ('UA-2026-002', 'Rafi Pratama Putra', (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-01' LIMIT 1), 'Bpk. Agus Salim',     '6281234567802', NULL,                                                   'izin_keluar'),
  ('UA-2026-003', 'Farhan Maulana',     (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-01' LIMIT 1), 'Ibu Siti Aminah',     '6281234567803', NULL,                                                   'di_asrama'),
  ('UA-2026-004', 'Ibrahim Hakim',      (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-02' LIMIT 1), 'Bpk. Dedi Kurniawan', '6281234567804', NULL,                                                   'pulang'),
  ('UA-2026-005', 'Naufal Azka',        (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-02' LIMIT 1), 'Ibu Rahmawati',       '6281234567805', NULL,                                                   'di_asrama'),
  ('UA-2026-006', 'Aisyah Humaira',     (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'B-01' LIMIT 1), 'Bpk. Suryadi',        '6281234567806', NULL,                                                   'di_asrama'),
  ('UA-2026-007', 'Zahra Kamila',       (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'B-01' LIMIT 1), 'Ibu Nurhasanah',      '6281234567807', NULL,                                                   'izin_keluar'),
  ('UA-2026-008', 'Hafshah Salma',      (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'B-02' LIMIT 1), 'Bpk. Ridwan Hakim',   '6281234567808', NULL,                                                   'di_asrama')
ON CONFLICT (nis) DO NOTHING;

-- 4. Seed 5 Data Perizinan (idempoten, hanya dijalankan jika tabel masih kosong)
INSERT INTO perizinan_asrama (santri_id, jenis_izin, alasan, tanggal_keluar, batas_kembali, tanggal_kembali_aktual, status_izin, disetujui_oleh, catatan)
SELECT v.santri_id, v.jenis_izin, v.alasan, v.tanggal_keluar, v.batas_kembali, v.tanggal_kembali_aktual, v.status_izin, v.disetujui_oleh, v.catatan
FROM (
  VALUES
    ((SELECT id FROM santri WHERE nis = 'UA-2026-001' LIMIT 1), 'pulang_menginap', 'Acara tasyakuran keluarga di Depok', NOW() + INTERVAL '2 days', NOW() + INTERVAL '4 days', NULL::timestamptz, 'menunggu', NULL::integer, 'Diajukan secara online oleh wali santri'),
    ((SELECT id FROM santri WHERE nis = 'UA-2026-002' LIMIT 1), 'keluar_sebentar', 'Membeli perlengkapan kitab & alat tulis di Cileungsi', NOW() - INTERVAL '2 hours', NOW() + INTERVAL '2 hours', NULL::timestamptz, 'disetujui', (SELECT id FROM users WHERE username = 'musyrif' LIMIT 1), 'Wajib kembali sebelum Maghrib'),
    ((SELECT id FROM santri WHERE nis = 'UA-2026-004' LIMIT 1), 'pulang_menginap', 'Menjenguk nenek yang sedang dirawat', NOW() - INTERVAL '2 days', NOW() - INTERVAL '4 hours', NULL::timestamptz, 'terlambat', (SELECT id FROM users WHERE username = 'musyrif' LIMIT 1), 'Belum check-in di gerbang, wali sudah dihubungi'),
    ((SELECT id FROM santri WHERE nis = 'UA-2026-006' LIMIT 1), 'berobat', 'Kontrol gigi rutin di Klinik Adrikma', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days' + INTERVAL '3 hours', NOW() - INTERVAL '3 days' + INTERVAL '2 hours', 'selesai', (SELECT id FROM users WHERE username = 'musyrif' LIMIT 1), 'Sudah kembali tepat waktu'),
    ((SELECT id FROM santri WHERE nis = 'UA-2026-007' LIMIT 1), 'berobat', 'Pemeriksaan demam ringan di puskesmas terdekat', NOW() - INTERVAL '1 hour', NOW() + INTERVAL '3 hours', NULL::timestamptz, 'disetujui', (SELECT id FROM users WHERE username = 'musyrif' LIMIT 1), 'Didampingi ustadzah pembina')
) AS v(santri_id, jenis_izin, alasan, tanggal_keluar, batas_kembali, tanggal_kembali_aktual, status_izin, disetujui_oleh, catatan)
WHERE NOT EXISTS (SELECT 1 FROM perizinan_asrama LIMIT 1)
  AND v.santri_id IS NOT NULL;

-- 5. Seed 5 Log Kebersihan & Disiplin (idempoten, hanya dijalankan jika tabel masih kosong)
INSERT INTO log_kebersihan_disiplin (kamar_id, santri_id, jenis, deskripsi, poin, dicatat_oleh, tanggal)
SELECT v.kamar_id, v.santri_id, v.jenis, v.deskripsi, v.poin, v.dicatat_oleh, v.tanggal
FROM (
  VALUES
    ((SELECT id FROM kamar_asrama WHERE nomor_kamar = 'B-01' LIMIT 1), NULL::integer, 'prestasi_kamar', 'Kamar terbersih dan paling rapi pekan ini, lemari dan rak mushaf tertata sempurna', 20, COALESCE((SELECT id FROM users WHERE username = 'musyrif' LIMIT 1), (SELECT id FROM users ORDER BY id ASC LIMIT 1)), CURRENT_DATE),
    ((SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-01' LIMIT 1), NULL::integer, 'kebersihan', 'Sidak pagi: lantai bersih, kasur rapi, sandal tersusun di rak depan', 15, COALESCE((SELECT id FROM users WHERE username = 'musyrif' LIMIT 1), (SELECT id FROM users ORDER BY id ASC LIMIT 1)), CURRENT_DATE),
    ((SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-02' LIMIT 1), (SELECT id FROM santri WHERE nis = 'UA-2026-005' LIMIT 1), 'pelanggaran', 'Terlambat mengikuti piket sapu teras ba''da Subuh', -5, COALESCE((SELECT id FROM users WHERE username = 'musyrif' LIMIT 1), (SELECT id FROM users ORDER BY id ASC LIMIT 1)), CURRENT_DATE - 1),
    ((SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-01' LIMIT 1), (SELECT id FROM santri WHERE nis = 'UA-2026-001' LIMIT 1), 'kebersihan', 'Inisiatif membersihkan tempat wudhu dan merapikan mushola asrama', 10, COALESCE((SELECT id FROM users WHERE username = 'musyrif' LIMIT 1), (SELECT id FROM users ORDER BY id ASC LIMIT 1)), CURRENT_DATE - 1),
    ((SELECT id FROM kamar_asrama WHERE nomor_kamar = 'B-02' LIMIT 1), NULL::integer, 'kebersihan', 'Perlu perapian area jemuran dan rak sepatu bagian bawah', 5, COALESCE((SELECT id FROM users WHERE username = 'musyrif' LIMIT 1), (SELECT id FROM users ORDER BY id ASC LIMIT 1)), CURRENT_DATE - 2)
) AS v(kamar_id, santri_id, jenis, deskripsi, poin, dicatat_oleh, tanggal)
WHERE NOT EXISTS (SELECT 1 FROM log_kebersihan_disiplin LIMIT 1)
  AND v.kamar_id IS NOT NULL
  AND v.dicatat_oleh IS NOT NULL;
