# Forms Automation (UPS + Server Room 2026)

Chrome Extension (Manifest V3) untuk dua Microsoft Forms berbeda di dalam **satu extension**. Setiap form dikenali dari parameter `id` pada URL, sehingga automation tidak pernah tertukar antarform. Semua proses berjalan lokal di Chrome: tanpa backend, API berbayar, atau pengiriman data ke server eksternal.

| Form | URL ID | Profil |
|---|---|---|
| UPS Automation | `...UNUNQR0ZZSFNSTjExTEJUQ1lNTU9YTFlYNy4u` | Tag ID UPS, Nama/Kode Cabang, Lokasi, Tier, tanggal, suhu, checklist |
| Server Room 2026 | `...UME5KQklBUlBHQUcyQ1BESVE5TDFEWUtLUC4u` | Area, Nama Cabang, Kode Cabang, Cabang Tier |

## Prinsip utama

- Identitas cabang diisi persis dari profil yang disimpan pengguna, bukan data contoh.
- Pilihan sederhana **Ya / Tidak** dipilih `Ya` otomatis hanya jika grup memiliki tepat dua opsi (`Ya`, `Tidak`).
- Pertanyaan dengan opsi spesifik (mis. `Ya, panel kiri dan kanan terkunci`, `Tidak Ada UPS`, dll.) ditandai **MANUAL** dan tidak disentuh.
- Navigasi memakai tombol `Next`/`Berikutnya` yang tervalidasi. Tombol `Submit`/`Kirim` **ditolak**.
- Berhenti di halaman terakhir. **Submit tetap dilakukan manual oleh pengguna.**

Tidak ada fungsi submit, akses file lokal, atau pembacaan cookie/password/token.

## Instalasi

1. Buka `chrome://extensions`, aktifkan **Developer mode**.
2. Klik **Load unpacked** → pilih folder `ups-automation`.
3. Buka popup → pilih formulir di dropdown **Formulir aktif** (UPS atau Server Room 2026).

## Konfigurasi profil

- Popup → **Edit** membuka halaman pengaturan sesuai formulir yang sedang dipilih.
- UPS: `settings/profile.html` (juga Options default).
- Server Room 2026: `settings/server-room.html`.
- Profil disimpan terpisah (`upsProfile`, `srProfile`), state terpisah (`upsState`, `srState`), dan pengaturan `dryRun` terpisah.

Server Room mewajibkan `Area` (`DKI 1`, `DKI 2`, `JABAR`, `JATENG`, `JATIM`, `IBT`, `SUMATERA`) dan `Cabang Tier` (`Tier 1`–`Tier 3`). Nilai dinormalisasi ke ejaan kanonik sebelum disimpan.

## Penggunaan

1. Buka formulir target dengan akun Microsoft yang sudah login. Tombol **Buka Form** di popup membuka URL sesuai formulir yang dipilih.
2. Pastikan **Dry-Run** sesuai kebutuhan:
   - Aktif: hanya mengenali dan melaporkan; tidak menulis field, tidak menekan Next.
   - Nonaktif (default): menulis identitas/Ya sederhana dan melakukan navigasi tervalidasi.
3. Klik **Scan & Report** untuk melihat daftar pertanyaan beserta klasifikasi `auto`/`manual` tanpa menampilkan nilai field.
4. Klik **Start Automation**. Untuk Server Room:
   - Halaman identitas diisi otomatis.
   - Pertanyaan Ya/Tidak sederhana dipilih `Ya`.
   - Jika ada pertanyaan manual, status menjadi `SR_WAITING_MANUAL`. Isi sendiri, lalu klik **Lanjutkan**.
   - Ulangi sampai halaman terakhir. Status `SR_FINAL_MANUAL`, lalu periksa dan klik Kirim sendiri.
5. Untuk UPS, alur tetap seperti sebelumnya: Page 1 & 2 otomatis, Page 3 manual review.

Jumlah halaman Server Room tidak diasumsikan; deteksi memakai penanda `Page X of Y` dan kondisi DOM (tombol Next / Submit).

## Pemisahan URL (anti-tabrakan)

`utils/forms.js` berisi registry dua URL. Pemisahan diterapkan di tiga lapis:

1. **Background**: `findFormsTab(form)` hanya memilih tab yang `id`-nya cocok dengan formulir yang diminta.
2. **Content script**: engine dibuat hanya jika URL tab cocok; perintah dengan `form` berbeda ditolak.
3. **State/storage**: state, profil, hasil, dan laporan disimpan per formulir.

Jika tab yang terbuka bukan formulir yang dipilih, Start akan menampilkan pesan kesalahan, bukan mengisi form lain.

## Status

- UPS: `IDLE` → `CONNECTING` → `PROFILE_LOADING` → `PAGE_1_PROCESSING` → `PAGE_2_PROCESSING` → `PAGE_3_MANUAL`.
- Server Room: `SR_IDLE` → `SR_CONNECTING` → `SR_PROFILE_LOADING` → `SR_IDENTITY_PROCESSING` → `SR_AUTO_FILLING` → `SR_WAITING_MANUAL` → `SR_FINAL_MANUAL`.
- Status umum: `PAUSED`/`SR_PAUSED`, `ERROR`/`SR_ERROR`, `STOPPED`/`SR_STOPPED`.

## Permissions

`storage`, `activeTab`, host `https://forms.cloud.microsoft/*` saja.

## File utama

| File | Fungsi |
|---|---|
| `utils/forms.js` | Registry URL, deteksi `id`, pemisah antarform |
| `background/service-worker.js` | Routing perintah/state per form, pemilihan tab berdasarkan URL |
| `content/index.js` | Memilih engine sesuai URL tab dan menjaga guard `form` |
| `content/serverroom/detector.js` | Deteksi halaman identitas / pertanyaan / terakhir |
| `content/serverroom/question-scanner.js` | Enumerasi pertanyaan, klasifikasi auto Ya vs manual |
| `content/serverroom/profile-filler.js` | Pengisian Area, Nama/Kode Cabang, Tier |
| `content/serverroom/controller.js` | Orkestrasi, wait manual, navigasi, guard Submit |
| `content/*` (lama) | Engine UPS yang tidak diubah alurnya |
| `popup/*`, `settings/*` | UI pemilih form dan dua halaman profil |

## Pengujian

```
node tests/unit.test.js
node tests/dom.test.js
node tests/content-envelope.test.js
node tests/serverroom-flow.test.js
```

Pengujian mencakup deteksi kedua URL, validasi profil Server Room, klasifikasi Ya/Tidak vs pertanyaan khusus, penolakan perintah lintas form, kelengkapan payload perintah content script, dan alur penuh Server Room sampai halaman terakhir tanpa Submit. Integrasi penuh dengan sesi login Microsoft belum dapat diuji otomatis; gunakan **Dry-Run + Scan & Report** untuk verifikasi pertama kali.
