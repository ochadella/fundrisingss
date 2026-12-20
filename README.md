# Seribu Senyum - Fundraising Workspace V2

Prototype internal full-stack Next.js + TypeScript. Dua akun, satu rekap bersama. Data demo didasarkan pada pembersihan awal jurnal 2026, dengan identitas dan catatan sensitif disamarkan. Bukan laporan keuangan final.

## 1. Jalankan di VS Code

Syarat: Node.js 20.9+ (disarankan 22 LTS), npm. Buka folder yang memiliki `package.json`.

```bash
npm install
npm run dev
```

Buka http://localhost:3000. **Tidak perlu membuka `index.html` atau memakai Live Server.** Login, input, dan logout memakai API server. `npm test` menguji API dan tidak membutuhkan instalasi dependency.

| Akun dummy lokal | Username | Password |
|---|---|---|
| Mbak Riani | `riani` | `123456` |
| Mbak Galis | `galis` | `123456` |

Coba login Galis, tambah transaksi CSR Rp100.000. Logout, login Riani, lihat dashboard. Untuk melihat dua sesi secara bersamaan, buka satu browser biasa dan satu incognito. Dashboard memuat ulang data tiap 8 detik; tombol Refresh tersedia. Di akun Riani, hanya profil personal yang dapat dibaca/diubah. Di Galis, hanya CSR/grants dan holding. Dashboard dan laporan menggunakan data agregat bersama. Event & Ticketing serta Pitching hanya ikut rekap jika lolos pemeriksaan awal; belum diberi pemilik modul.

## 2. Struktur folder

```text
app/                         Next.js entry, global styles
  api/[...path]/route.ts     API handler
components/
  layout/                    Login, Sidebar
  dashboard/                 Overview & laporan agregat
  fundraising/               Profiles, Journal, TransactionForm, ProspectForm
  shared/                    Pagination
lib/                         TypeScript types, format, HTTP client, CSV
server/
  auth/session.mjs           Login + signed HttpOnly session cookie
  data/store.mjs             Persistence lokal / Supabase REST
  services/fundraising.mjs   Validasi, akses per akun, agregasi, audit
  services/router.mjs        Routing API, pemeriksaan sesi dan akses
private/                     Seed demo dan state lokal (gitignored)
scripts/                     Pembersihan sumber dan import cloud
  clean_2026.py              Aturan cleaning yang dapat diulang
  xlsx_reader.py             Pembaca XLSX tanpa dependensi
  seed-cloud.mjs             Import awal Supabase
database/schema.sql         Rancangan persistence cloud JSONB (prototype)
docs/import-summary.json     Statistik audit cleaning awal
tests/                       Tes login, RBAC, agregasi dan logout
```

Tidak ada bundled/minified HTML di dalam source. File data terpisah dari kode UI dan backend. `private/state.json` dibuat setelah perubahan pertama. Untuk reset demo, hentikan server lalu hapus state tersebut (perubahan lokal akan hilang).

## 3. Data dan scope

- Jurnal 2026: 2.295 baris. 2.153 lolos aturan awal; 142 ditahan. Total indikatif Rp5.452.752.353,23. Angka mentah numerik Rp6.636.933.385,23 mencakup baris yang belum layak dihitung. Tidak boleh dianggap total resmi.
- ID/nama/kontak konflik ditandai; tidak digabung otomatis. Kwitansi kosong tidak otomatis dibuang. Baris identik atau kwitansi berulang, mutasi, non tunai, nominal/status/tanggal tidak valid, dan kategori belum dipetakan ditahan sesuai aturan skrip. Akad tidak disederhanakan sepihak.
- Sumber: JURNAL dan NO.ID pada 2026 REKAPITULASI FUNDRAISING, DATABASE pada DATABASE DONATUR & FUNDRAISING. Tahun 2022–2025 tidak diimpor.
- Data pribadi lengkap dipisahkan di paket PRIVATE yang diberikan terpisah. Untuk mengganti seed demo dengan data internal, pastikan perangkat berwenang, hentikan server, ekstrak `private/seed.json` dari paket PRIVATE, hapus `private/state.json` bila ada dan restart. Jangan gunakan akun dummy untuk data asli di server online. Simpan sumber dan arsip data dengan aman.
- Status loyal/aktif/prospek bersifat manual (belum dinilai bila tidak ada sumber). Minat program dapat disaring dari akad dan diisi manual. Tidak ada penghapusan atau edit transaksi historis dalam prototype ini; perubahan finansial perlu mekanisme koreksi dan persetujuan Finance. Review adalah daftar pemeriksaan, bukan tombol approval. Belum mencakup Finance admin, crowdfunding, program, pengiriman WhatsApp, proposal dan dokumen kemitraan.
- Input baru dicatat sebagai operasional indikatif, bukan bukti pembayaran atau transaksi yang sudah disetujui Finance.

## 4. Deployment Vercel (opsional, belum diuji cloud)

Jangan upload data asli ke repositori. `.gitignore` dan `.vercelignore` mengecualikan private/ dan file XLSX. Vercel tidak dapat menyimpan state secara persisten di file lokal. Gunakan Supabase:

1. Buat project Supabase; jalankan `database/schema.sql` di SQL Editor. RLS aktif tanpa kebijakan anon/authenticated. Backend saja mengakses service-role.
2. Buat `.env.local` dari `.env.example` dengan URL, service role key, session secret acak (>=32 karakter), dua password berbeda yang kuat. Jangan commit file environment. `node --env-file=.env.local scripts/seed-cloud.mjs` mengimpor seed demo sekali dan menolak overwrite. Import private diblokir secara default; hanya lakukan jika kebijakan organisasi mengizinkan.
3. Buat repo GitHub private, push source code (periksa `git status`), import repo pada Vercel. Atur environment variable yang sama melalui pengaturan Vercel. Jalankan build dan uji staging sebelum production.
4. Akun demo tidak diterima dalam mode cloud; harus pakai password yang dikonfigurasi. Jangan jadikan URL demo publik bila berisi data finansial internal.

Catatan arsitektur: local store memakai JSON persisten dengan antrean tulis; cloud prototype memakai satu row JSONB dan optimistic concurrency. Ini **bukan** skema database normalisasi produksi. Sebelum produksi, pindah ke tabel PostgreSQL terpisah, managed identity/MFA, revokasi sesi, audit immutable, approval Finance, backup teruji, kebijakan data, rate limiter terdistribusi dan pengujian keamanan. Pembatasan akses saat ini ada di backend, bukan hanya UI. Logout menghapus cookie browser; token lama bisa berlaku sampai kedaluwarsa. Cloud dan build Next belum diverifikasi di lingkungan pembuat karena npm registry tidak terjangkau.
