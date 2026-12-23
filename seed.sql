-- ============================================================================
-- Seed Data Realistis — Asrama Santri TPQ / Pesantren Ulul Albab
-- Catatan keamanan: password_hash di bawah adalah placeholder bcrypt/scrypt.
-- Ganti dengan hash produksi (scrypt/bcrypt) saat menjalankan di Neon produksi.
-- ============================================================================

-- 1. Seed 4 Akun User (Admin, Musyrif, Kepsek, Orang Tua)
INSERT INTO users (username, password_hash, nama_lengkap, role) VALUES
  ('admin',   'REPLACE_WITH_SCRYPT_OR_BCRYPT_HASH_ADMIN',   'Ust. Ahmad Fauzi (Admin Asrama)', 'admin'),
  ('musyrif', 'REPLACE_WITH_SCRYPT_OR_BCRYPT_HASH_MUSYRIF', 'Ust. Muhammad Rizky',              'musyrif'),
  ('kepsek',  'REPLACE_WITH_SCRYPT_OR_BCRYPT_HASH_KEPSEK',  'KH. Abdul Malik, S.Pd.I',          'kepsek'),
  ('ortu',    'REPLACE_WITH_SCRYPT_OR_BCRYPT_HASH_ORTU',    'Bpk. Hendra Gunawan',              'ortu')
ON CONFLICT (username) DO NOTHING;

-- 2. Seed 4 Kamar Asrama (Putra A-01, A-02, Putri B-01, B-02)
INSERT INTO kamar_asrama (nama_gedung, nomor_kamar, kategori, kapasitas, musyrif_id, skor_kebersihan_terakhir, status_kamar)
VALUES
  ('Gedung Al-Farabi', 'A-01', 'putra', 4, (SELECT id FROM users WHERE username = 'musyrif'), 94, 'aktif'),
  ('Gedung Al-Farabi', 'A-02', 'putra', 3, (SELECT id FROM users WHERE username = 'musyrif'), 86, 'aktif'),
  ('Gedung Khadijah',  'B-01', 'putri', 4, (SELECT id FROM users WHERE username = 'musyrif'), 96, 'aktif'),
  ('Gedung Khadijah',  'B-02', 'putri', 2, (SELECT id FROM users WHERE username = 'musyrif'), 78, 'aktif')
ON CONFLICT (nama_gedung, nomor_kamar) DO NOTHING;

-- 3. Seed 8 Santri terdistribusi dengan variasi status keberadaan
INSERT INTO santri (nis, nama_lengkap, kamar_id, nama_wali, no_wa_wali, wali_user_id, status_keberadaan)
VALUES
  ('UA-2026-001', 'Zayd Al-Faruq',        (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-01'), 'Bpk. Hendra Gunawan',  '6281234567801', (SELECT id FROM users WHERE username = 'ortu'), 'di_asrama'),
  ('UA-2026-002', 'Rafi Pratama Putra',   (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-01'), 'Bpk. Agus Salim',      '6281234567802', NULL,                                           'izin_keluar'),
  ('UA-2026-003', 'Farhan Maulana',       (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-01'), 'Ibu Siti Aminah',      '6281234567803', NULL,                                           'di_asrama'),
  ('UA-2026-004', 'Ibrahim Hakim',        (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-02'), 'Bpk. Dedi Kurniawan',  '6281234567804', NULL,                                           'pulang'),
  ('UA-2026-005', 'Naufal Azka',          (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-02'), 'Ibu Rahmawati',        '6281234567805', NULL,                                           'di_asrama'),
  ('UA-2026-006', 'Aisyah Humaira',       (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'B-01'), 'Bpk. Suryadi',         '6281234567806', NULL,                                           'di_asrama'),
  ('UA-2026-007', 'Zahra Kamila',         (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'B-01'), 'Ibu Nurhasanah',       '6281234567807', NULL,                                           'izin_keluar'),
  ('UA-2026-008', 'Hafshah Salma',        (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'B-02'), 'Bpk. Ridwan Kamil',    '6281234567808', NULL,                                           'di_asrama')
ON CONFLICT (nis) DO NOTHING;

-- 4. Seed 5 Data Perizinan (menunggu, disetujui, selesai, terlambat, ditolak)
INSERT INTO perizinan_asrama (santri_id, jenis_izin, alasan, tanggal_keluar, batas_kembali, tanggal_kembali_aktual, status_izin, disetujui_oleh, catatan)
VALUES
  ((SELECT id FROM santri WHERE nis = 'UA-2026-001'), 'pulang_menginap', 'Acara tasyakuran keluarga di Depok', NOW() + INTERVAL '2 days', NOW() + INTERVAL '4 days', NULL, 'menunggu', NULL, 'Menunggu verifikasi musyrif'),
  ((SELECT id FROM santri WHERE nis = 'UA-2026-002'), 'keluar_sebentar', 'Membeli perlengkapan kitab & alat tulis di Cileungsi', NOW() - INTERVAL '2 hours', NOW() + INTERVAL '2 hours', NULL, 'disetujui', (SELECT id FROM users WHERE username = 'musyrif'), 'Wajib kembali sebelum Maghrib'),
  ((SELECT id FROM santri WHERE nis = 'UA-2026-004'), 'pulang_menginap', 'Menjenguk nenek yang sedang sakit', NOW() - INTERVAL '2 days', NOW() - INTERVAL '4 hours', NULL, 'terlambat', (SELECT id FROM users WHERE username = 'musyrif'), 'Belum check-in di gerbang, wali sudah dihubungi'),
  ((SELECT id FROM santri WHERE nis = 'UA-2026-006'), 'berobat', 'Kontrol gigi rutin di Klinik Adrikma', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days' + INTERVAL '3 hours', NOW() - INTERVAL '3 days' + INTERVAL '2 hours', 'selesai', (SELECT id FROM users WHERE username = 'musyrif'), 'Sudah kembali tepat waktu'),
  ((SELECT id FROM santri WHERE nis = 'UA-2026-007'), 'berobat', 'Pemeriksaan demam ke puskesmas terdekat', NOW() - INTERVAL '1 hour', NOW() + INTERVAL '3 hours', NULL, 'disetujui', (SELECT id FROM users WHERE username = 'musyrif'), 'Didampingi ustadzah pembina');

-- 5. Seed 5 Log Kebersihan & Disiplin
INSERT INTO log_kebersihan_disiplin (kamar_id, santri_id, jenis, deskripsi, poin, dicatat_oleh, tanggal)
VALUES
  ((SELECT id FROM kamar_asrama WHERE nomor_kamar = 'B-01'), NULL, 'prestasi_kamar', 'Kamar terbersih & paling rapi pekan ini, lemari dan rak mushaf tertata sempurna', 20, (SELECT id FROM users WHERE username = 'musyrif'), CURRENT_DATE),
  ((SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-01'), NULL, 'kebersihan', 'Sidak pagi: lantai bersih, kasur rapi, sandal tersusun di rak depan', 15, (SELECT id FROM users WHERE username = 'musyrif'), CURRENT_DATE),
  ((SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-02'), (SELECT id FROM santri WHERE nis = 'UA-2026-005'), 'pelanggaran', 'Terlambat mengikuti piket sapu teras ba''da Subuh', -5, (SELECT id FROM users WHERE username = 'musyrif'), CURRENT_DATE - 1),
  ((SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-01'), (SELECT id FROM santri WHERE nis = 'UA-2026-001'), 'kebersihan', 'Inisiatif membersihkan tempat wudhu dan merapikan mushola asrama', 10, (SELECT id FROM users WHERE username = 'musyrif'), CURRENT_DATE - 1),
  ((SELECT id FROM kamar_asrama WHERE nomor_kamar = 'B-02'), NULL, 'kebersihan', 'Perlu perapian area jemuran dan rak sepatu bagian bawah', 5, (SELECT id FROM users WHERE username = 'musyrif'), CURRENT_DATE - 2);
