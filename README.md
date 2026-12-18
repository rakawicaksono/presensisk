# Presensi PKL / Magang

Frontend: HTML/CSS/JavaScript. Backend: PHP + MySQL. Login menyediakan Peserta dan Admin/Mentor. Peserta masuk hanya dengan username; admin dan mentor memakai satu form username serta password, lalu server mengenali akunnya. Username admin dan mentor harus berbeda agar tidak ambigu. Admin dapat membuat, mengubah, dan menghapus akun mentor. Admin dan mentor dapat mengelola profil peserta yang sesuai hak aksesnya; mentor hanya dapat mengedit peserta bimbingannya dan mengganti password akunnya sendiri. Periode PKL/magang tercatat melalui tanggal mulai dan selesai. Admin mengelola SOP perusahaan yang dapat dibaca seluruh pengguna. Dashboard mentor dan ekspor Excel hanya memuat peserta yang ditugaskan kepadanya; hanya admin yang dapat mengelola seluruh data dan penugasan. Password disimpan dalam bentuk hash.

Tanggal masuk dan keluar ditampilkan dengan format Indonesia `DD/MM/YYYY`.

## Menjalankan

Unggah file aplikasi ke hosting PHP, siapkan database MySQL, lalu ikuti langkah deploy di bawah. Untuk menjalankan di komputer, gunakan server lokal yang mendukung PHP dan MySQL. API diakses langsung lewat `api.php`, jadi aturan rewrite Apache untuk URL API tidak diperlukan.

Saat bekerja dari clone Git, salin `config.example.php` menjadi `config.php`, lalu isi konfigurasi milikmu. `config.php`, database lokal, dan isi folder `uploads` sengaja dikecualikan dari Git agar kredensial serta data presensi tidak terunggah.

## Deploy ke InfinityFree

1. Buat database dan user MySQL lewat **Control Panel → MySQL Databases**. Salin hostname, nama database, username, dan password yang ditampilkan panel.
2. Buat file `.env` satu tingkat di atas folder publik `htdocs` (jangan taruh atau unggah file rahasia ke `htdocs`). Gunakan `.env.example` sebagai pola, lalu isi `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASS`, dan `SETUP_KEY` dengan nilai milikmu. Aplikasi membaca environment server atau file `.env` privat ini; `config.php` tetap menjadi cadangan untuk instalasi lama.
3. Unggah file web di folder utama proyek (`index.html`, `app.js`, `style.css`, `manifest.webmanifest`, `service-worker.js`, `api.php`, `db.php`, `config.php`, `setup.php`, `database.sql`, dan `.htaccess`) beserta folder `icons` dan `uploads` ke folder `htdocs` situs InfinityFree. File `index.html` harus langsung berada di `htdocs`, tidak di subfolder. Pastikan `.htaccess` ikut terunggah.
4. Buka `https://alamat-situs/setup.php`. Halaman ini membuat tabel yang belum ada tanpa menghapus data yang sudah tersimpan. Untuk admin pertama, pilih password minimal 6 karakter. Jika admin sudah ada, halaman hanya mengizinkan reset setelah `SETUP_KEY` yang benar dimasukkan.
5. Hapus `setup.php` dari `htdocs` segera setelah setup atau reset selesai. Simpan login admin di tempat aman. Admin yang masih bisa masuk juga dapat mengganti password lewat bagian **Keamanan akun admin** di dashboard.
6. Pastikan HTTPS aktif. Lokasi, kamera, dan pemasangan PWA di HP memerlukan HTTPS.

`database.sql` membuat tabel MySQL dan kalender libur 2026. Database kosong tetap perlu dibuat dari panel InfinityFree; `setup.php` menyiapkan tabel di dalamnya. Skema baru menautkan setiap mentor ke akun login. Akun mentor lama akan dipertahankan dan ditautkan ke profil mentornya saat migrasi skema berjalan. Password boleh berupa angka saja, huruf saja, atau gabungan, lalu selalu disimpan sebagai hash. `.htaccess` menolak akses browser ke file konfigurasi, environment, database, backup, dan dokumentasi privat.

Di hosting, ekspor rekap diunduh sebagai workbook `.xlsx` dengan identitas peserta, tanggal mulai/selesai, presensi harian, dan ringkasan sakit/izin/alpha/telat. Pengajuan izin/sakit wajib melampirkan foto dari kamera atau file JPG, PNG, WebP, maupun PDF maksimal 5 MB. Foto presensi mempertahankan rasio asli gambar. Tiga kali salah login mengunci percobaan selama satu menit per browser/perangkat; login admin dapat aktif bersamaan di beberapa perangkat dan logout hanya mengakhiri sesi perangkat tersebut. Sesi kedaluwarsa setelah 30 hari.

## Pasang di HP

- Android: buka alamat HTTPS di Chrome, lalu tekan **Download APK**. Setelah unduhan selesai, buka `Presensi.apk` dan izinkan pemasangan aplikasi dari sumber ini jika diminta.
- iPhone/iPad: buka alamat HTTPS di Safari, ketuk **Bagikan**, lalu pilih **Tambahkan ke Layar Utama**.

Login, presensi, kamera, dan sinkronisasi data memerlukan koneksi internet ke server.

Foto absen masuk/pulang serta bukti izin/sakit diberi keterangan tanggal dan waktu WIB, nama peserta, status lokasi, jarak dari kantor, koordinat, dan akurasi GPS.

Radius deteksi lokasi kantor default adalah 5.000 meter. Presensi tetap dapat dilakukan dari luar radius selama izin GPS aktif; sistem menandai statusnya sebagai di luar area kantor. Nilai radius dapat disesuaikan melalui `office_radius` di `config.php` atau variabel environment `OFFICE_RADIUS`.

Antarmuka memakai GSAP ScrollTrigger, Motion, dan Lenis untuk animasi serta smooth scroll. Ketiga pustaka dimuat dari CDN, sehingga animasinya memerlukan koneksi internet; fitur inti tetap memakai animasi CSS sistem saat preferensi reduced motion aktif.
