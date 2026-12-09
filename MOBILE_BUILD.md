# Panduan Build Aplikasi Android (.apk) & iOS (.ipa)

Proyek **Presensi** sudah dilengkapi wrapper native **Capacitor** (`android/` dan `ios/`), izin **Kamera** dan **GPS**, dukungan CORS di `api.php`, serta workflow otomatis **GitHub Actions** untuk menghasilkan file `.apk` dan `.ipa`.

## 1. Cara Tercepat Menghasilkan `.apk` dan `.ipa` (via GitHub Actions)

1. Push seluruh isi folder proyek ini ke repository GitHub kamu (cabang `main`).
2. Buka tab **Actions** di GitHub, pilih workflow **Build Android APK & iOS IPA**.
3. Klik **Run workflow**:
   - **server_url**: isi URL HTTPS server tempat backend PHP & MySQL Presensi kamu di-hosting (contoh: `https://presensi.domainkamu.com`).
   - **hosted_mode**: untuk `presensisk.site.je`, biarkan `true` karena hosting memakai pemeriksaan cookie browser. Pilih `false` hanya untuk hosting standar/VPS/cPanel yang tidak memerlukannya.
4. Setelah selesai (~3–5 menit), unduh hasilnya di bagian **Artifacts**:
   - `Presensi-Android-APK` → berisi **`Presensi.apk`** (langsung bisa di-install di HP Android).
   - `Presensi-iOS-IPA` → berisi **`Presensi-unsigned.ipa`** (bisa di-install di iPhone via **AltStore** / **Sideloadly**, atau di-sign dengan Apple Developer certificate untuk TestFlight/App Store).

Workflow juga menerbitkan file ke GitHub Releases agar pengunjung bisa mengunduh APK dari website tanpa membuka halaman Actions:
- APK: https://github.com/rakawicaksono/presensisk/releases/latest/download/Presensi.apk
- IPA unsigned: https://github.com/rakawicaksono/presensisk/releases/latest/download/Presensi-unsigned.ipa

Di Android, tombol **Download APK** di website mengunduh APK tersebut. Di iPhone, gunakan pemasangan PWA lewat Safari; IPA unsigned tidak bisa dipasang langsung dengan mengetuk file di browser.

> URL server default proyek adalah `https://presensisk.site.je`. Nilai `server_url` saat menjalankan workflow akan mengganti default tersebut; pengguna juga bisa mengubahnya dari tombol **Server** setelah aplikasi terpasang.

## 2. Build `.apk` Secara Lokal di Windows (Opsional)

Jika ingin compile `.apk` langsung dari PC Windows:
1. Install **JDK 21** dan **Android Studio / Android SDK** (pastikan `JAVA_HOME` dan `ANDROID_HOME` terkonfigurasi).
2. Isi URL server di `app-config.js` (opsional), lalu jalankan:
   ```bash
   npm run cap:sync
   cd android
   gradlew assembleDebug
   ```
3. File APK akan tersedia di `android/app/build/outputs/apk/debug/app-debug.apk`.
