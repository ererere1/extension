# Form Mapping (provisional)

## Status inspeksi

Inspeksi langsung terhadap Microsoft Forms **tidak dapat dilakukan** pada sesi ini:

- Chrome berjalan dengan profil pengguna, tetapi **tidak ada port Chrome DevTools** (`localhost:9222` tidak merespons).
- Tidak ada Chrome DevTools MCP / browser integration yang terkonfigurasi di `opencode.jsonc`.
- Fetch publik ke URL target hanya mengembalikan shell JS: `Microsoft Forms … Loading…` (butuh sesi login, tidak ada struktur form).

Karena itu **tidak ada selector, class, XPath, atau koordinat yang dibuat-buat**. Seluruh pengenalan memakai DOM generik: teks label, `aria-label`, `aria-labelledby`, `label[for]`, `role`, dan hubungan label–input. Pemetaan di bawah adalah konfigurasi kata kunci, bukan struktur HTML yang diklaim sudah terverifikasi.

## Cara memverifikasi pemetaan di browser Anda

1. Pasang extension, buka formulir dengan akun Microsoft Anda.
2. Buka popup → aktifkan **Dry-Run** (default) → klik **Scan & Report**.
3. Panel *Scan report* menampilkan teks label yang dikenali beserta jenis kontrol dan pilihan jawaban. Tidak ada nilai field yang ditampilkan.
4. Jika ada label penting yang tidak muncul, gunakan teks persis dari laporan untuk menambah kata kunci di:
   - `content/detector.js` → `PAGE_KEYWORDS`
   - `content/profile-filler.js` → `FIELD_KEYWORDS`
   - `content/checklist-engine.js` → `MANUAL_FIELDS`
   - `content/date-guard.js` → `DATE_KEYWORDS`

## Halaman

Deteksi halaman memakai penanda teks seperti `Page 1 of 2` / `Page 1 of 3` (atau `Page 1 dari 3`, `Step 1 of 3`), dengan fallback skor kata kunci. Page 3 juga diperkuat oleh keberadaan `input[type=file]` yang terlihat.

| Halaman | Penanda teks / kata kunci deteksi | Sumber |
|---|---|---|
| Page 1 | `page 1 of 2` / `page 1 of 3`; `tag id`/`serial number ups`, `nama cabang`, `kode cabang`, `lokasi ups`, `cabang tier`/`tier` | `content/detector.js` |
| Page 2 | `page 2 of 2` / `page 2 of 3`; `healthy check`, `suhu ruangan server`, `keadaan normal`, `fan ups`, `panel ups`, `terakhir pengecekan ups` | `content/detector.js` |
| Page 3 | `page 3 of 3`; `upload`/`unggah`/`pilih file`, `bukti pengecekan`, `submit`/`selesai`; atau file input terlihat | `content/detector.js` |

## Page 1 – Identitas UPS & Cabang (auto, dari profil)

| Field | Kata kunci pengenalan | Jenis kontrol yang dicari | Sumber profil |
|---|---|---|---|
| Tag ID / Serial Number UPS | `tag id`, `serial number ups`, `nomor seri ups`, `brand / kode cabang` | text / textarea / contenteditable / `role=textbox` | `tagId` |
| Nama Cabang | `nama cabang`, `nama toko`, `branch name` | text | `branchName` |
| Kode Cabang | `kode cabang`, `kode toko`, `branch code` | text | `branchCode` |
| Lokasi UPS | `lokasi ups`, `lokasi penempatan ups` | text | `location` |
| Cabang Tier | `cabang tier`, `tingkatan cabang`, `tier` | teks, radio, atau checkbox (`Tier 1`/`Tier 2`/`Tier 3`) | `tier` |

Validasi: kelima field harus ditemukan; nilai ditulis lalu dibaca ulang (`verifyValue` / `verifySelectedOption`). Jika ada yang tidak ditemukan atau verifikasi gagal → `ERROR`, Next tidak ditekan.

Catatan: field pertama di form sebelumnya berjudul `Area` tetapi isinya Tag ID / Serial Number UPS. Judul sudah diganti menjadi `Tag ID / Serial Number UPS`, sehingga kata kunci `area` tidak dipakai lagi.

## Page 2 – Pengecekan UPS (auto, dari profil)

Extension menulis tanggal, suhu, dan pilihan checklist dari profil, lalu memverifikasi hasilnya sebelum menekan Next. Pilihan default `Normal`; bisa diubah di menu Edit. Page 3 tetap manual.

### Tahap 1 – Kanan atas (auto)

| Field | Kata kunci | Sumber profil | Perlakuan |
|---|---|---|---|
| Terakhir Pengecekan UPS | `terakhir pengecekan ups`, `tanggal pengecekan ups`, `last check ups` | `lastCheckDate` | kalender popup dibuka, bulan/tahun dari profil dinavigasi, lalu tanggal diklik; fallback teks `M/d/yyyy` jika kalender tidak ada |
| Hasil Healthy Check | `hasil healthy check`, `healthy check` | `healthyCheck` | grup dipilih, lalu diverifikasi |

### Tahap 2 – Kiri atas (auto)

| Field | Kata kunci | Sumber profil | Perlakuan |
|---|---|---|---|
| Panel & indikator UPS | `kondisi panel ups`, `panel ups dan indikator`, `indikator ups`, `keadaan normal` | `panelCheck` | grup dipilih, lalu diverifikasi |
| Fan UPS berputar / normal | `kondisi fan ups`, `fan ups berputar`, `kondisi kipas ups` | `fanCheck` | grup dipilih, lalu diverifikasi |
| Suhu ruangan server | `suhu ruangan server`, `kondisi suhu`, `suhu` | `temperature` | diketik sebagai teks, lalu dicek terisi |

`processPage2()` menolak melanjutkan bila ada field yang tidak dikenali, verifikasi gagal, atau data belum lengkap. Jika valid, Next ditekan sekali dan ekstensi menunggu Page 3 sebelum masuk `MANUAL REVIEW`.

## Radio / checkbox

- `identifyRadioGroup()` mengumpulkan `input[type=radio|checkbox]` atau `role=radio|checkbox` di dalam kontainer pertanyaan.
- `findOptionByLabel()` mencocokkan **nama aksesibel** persis terlebih dahulu, lalu pencocokan sebagian dengan perlindungan negasi (`tidak`, `non`, `not`, `abnormal`).
- Urutan pilihan tidak berpengaruh: `Normal` dan `Tidak Normal` tetap dibedakan dalam dua susunan apa pun.
- `verifySelectedOption()` hanya membaca status `checked` / `aria-checked`. Fungsi yang memilih option adalah `selectOption()` (dipakai untuk **Cabang Tier** dan checklist Page 2 dari profil). Group radio maupun checkbox didukung; opsi lain dalam grup ikut dinonaktifkan. `checklist-engine.js` dan `date-guard.js` tetap read-only sebagai verifikator.

## Navigasi

- Tombol Next dicari dari nama aksesibel: `next`, `berikutnya`, `lanjut`, `selanjutnya`, `continue`.
- Tombol dengan teks `submit`, `kirim`, `finish`, `selesai`, `upload`, `unggah`, `save`, `simpan` **ditolak**.
- Hanya satu kandidat Next yang boleh ditemukan; jika ambigu, navigasi dibatalkan.
- Klik Next maksimal satu kali per transisi, lalu `MutationObserver` + polling menunggu halaman berikutnya.

## Page 3 – Guard

Tidak ada kode yang menyentuh file input, memilih berkas, menekan Submit, atau mengirim respons. Deteksi Page 3 langsung memindahkan state ke `PAGE_3_MANUAL`, mengunci navigasi, dan menampilkan pesan manual review.

## Server Room 2026 – form kedua

Alamat: `https://forms.cloud.microsoft/pages/responsepage.aspx?id=4YYLWvc6Fk2mPq_lW-q3lS-h6pz7wzpFta4bIQXNbC9UME5KQklBUlBHQUcyQ1BESVE5TDFEWUtLUC4u&route=shorturl`.

Pemisahan dengan UPS memakai nilai parameter `id`, bukan host (keduanya di `forms.cloud.microsoft`). Lihat `utils/forms.js`. Inspeksi DOM langsung tetap tidak tersedia, jadi pemetaan di bawah juga berupa kata kunci generik, bukan selector yang diklaim terverifikasi.

| Bagian | Kata kunci / aturan | Sumber |
|---|---|---|
| Identitas | `area`, `nama cabang`, `kode cabang`, `cabang tier` | `content/serverroom/profile-filler.js` |
| Deteksi halaman penutup | tombol `Submit`/`Kirim`/`Selesai` terlihat dan tidak ada tombol `Next` | `content/serverroom/detector.js` |
| Deteksi halaman pertanyaan | tombol `Next`/`Berikutnya` terlihat; penanda `Page X of Y` dipakai untuk nomor halaman | `content/serverroom/detector.js` |
| Auto `Ya` | grup radio/checkbox memiliki tepat dua opsi: `Ya` dan `Tidak` (suffix seperti `This question is required.` dibersihkan) | `content/serverroom/question-scanner.js` |
| MANUAL | grup memiliki opsi ke-3 (mis. `Tidak Ada UPS`), lebih dari dua opsi, teks panjang/spesifik, jawaban teks, atau kontrol tidak dikenali | `content/serverroom/question-scanner.js` |

Aturan penting: `Tidak Ada UPS`, `Tidak Ada Ruangan Server`, dan `Tidak Ada Rak Server & UPS` **tidak** dianggap sebagai `Tidak`; keberadaan opsi tersebut langsung membuat pertanyaan menjadi MANUAL.

Alur: identitas → auto `Ya` → berhenti pada pertanyaan MANUAL → pengguna menjawab → **Lanjutkan** → ulang → halaman terakhir → `SR_FINAL_MANUAL`. Tidak ada klik Submit, tidak ada request HTTP pengiriman, tidak ada pengiriman lewat JavaScript.
