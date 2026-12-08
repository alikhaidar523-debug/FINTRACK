# FINTRACK

Aplikasi pengelolaan keuangan pribadi berbahasa Indonesia menggunakan HTML, CSS, JavaScript, Node.js, Express, Prisma, dan PostgreSQL.

## Fitur yang sudah dibuat pada source code ini

- Registrasi, masuk, keluar, sesi berbasis cookie HttpOnly.
- Profil pengguna dan penghapusan akun.
- Dashboard ringkasan keuangan.
- Pencatatan, daftar, filter, dan penghapusan pemasukan/pengeluaran.
- Anggaran bulanan.
- Dana darurat: target, setoran, penarikan, riwayat.
- Tabungan: banyak target, setoran, penarikan, riwayat.
- Antarmuka responsif untuk desktop dan ponsel.
- Validasi input dasar di backend.
- Password hashing dengan bcrypt.
- Pembatasan percobaan endpoint autentikasi.
- ORM Prisma dan PostgreSQL.

## Persyaratan

- Node.js 20 atau lebih baru.
- PostgreSQL 14 atau lebih baru.
- npm.

## Menjalankan di komputer

1. Ekstrak folder proyek.
2. Buka folder `fintrack` di VS Code.
3. Buka terminal VS Code.
4. Jalankan `npm install`.
5. Salin `.env.example` menjadi `.env`.
6. Isi `DATABASE_URL` sesuai database PostgreSQL milikmu.
7. Buat `JWT_SECRET` acak yang panjang dan rahasiakan.
8. Jalankan `npx prisma generate`.
9. Jalankan `npx prisma migrate dev --name init`.
10. Jalankan `npm run dev`.
11. Buka `http://localhost:3000`.

Contoh DATABASE_URL lokal:
`postgresql://postgres:password@localhost:5432/fintrack?schema=public`

Pastikan database `fintrack` sudah dibuat di PostgreSQL sebelum migrasi.

## Struktur

- `public/` — HTML, CSS, JavaScript frontend.
- `src/routes.js` — endpoint API.
- `src/middleware/auth.js` — autentikasi.
- `prisma/schema.prisma` — model database.
- `.env.example` — contoh konfigurasi.
- `server.js` — server Express.

## API utama

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `GET /api/dashboard`
- `GET|POST /api/transactions`
- `PUT|DELETE /api/transactions/:id`
- `GET|PUT /api/budget`
- `GET /api/emergency`
- `PUT /api/emergency/target`
- `POST /api/emergency/transactions`
- `GET|POST /api/savings`
- `PUT|DELETE /api/savings/:id`
- `POST /api/savings/:id/transactions`
- `PATCH|DELETE /api/profile`

## Batasan yang perlu diselesaikan sebelum produksi

Source code ini adalah fondasi aplikasi full-stack yang dapat dijalankan dan dikembangkan. Ini belum berarti sudah ter-deploy atau siap menerima pengguna publik.

Sebelum produksi:
- Tambahkan alur lupa kata sandi melalui penyedia email dan token sekali pakai.
- Tambahkan perlindungan CSRF yang sesuai dengan strategi cookie dan domain deployment.
- Pertimbangkan penggunaan session store atau mekanisme pencabutan sesi; JWT saat ini berlaku sampai kedaluwarsa.
- Tambahkan pengujian otomatis unit, integrasi, dan end-to-end.
- Tambahkan edit transaksi dan edit/hapus riwayat dana darurat/tabungan dengan mekanisme pembukuan yang aman.
- Tambahkan pengaturan batas harian/mingguan dan perhitungan pengeluaran sampai pemasukan berikutnya serta rolling 30 hari.
- Tinjau kebijakan privasi dan ketentuan penggunaan dengan pengelola yang bertanggung jawab.
- Atur HTTPS, domain, backup database, monitoring, dan secret di platform deployment.
- Uji isolasi data dan operasi bersamaan sebelum dipakai oleh pengguna publik.

Jangan masukkan data keuangan nyata sebelum deployment dan pemeriksaan keamanan selesai.
