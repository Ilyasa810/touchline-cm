<div align="center">

# Touchline CM

**Pendamping Career Mode untuk manajer yang teliti.**
Pantau skuad, registrasi liga, akademi, fasilitas, objektif, dan setiap kejadian musim, semuanya di satu tempat.

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)
![Bahasa](https://img.shields.io/badge/Bahasa-ID%20%7C%20EN-e11d48?style=for-the-badge)

</div>

---

## Tentang

Touchline CM adalah website pendamping untuk **Career Mode** di game sepak bola. Namanya diambil dari garis tepi lapangan, tempat seorang manajer berdiri sepanjang pertandingan. Aplikasi ini membantu mencatat dan memantau perjalanan kariermu musim demi musim, tanpa perlu spreadsheet.

> Proyek ini tidak berafiliasi dengan, dan tidak didukung oleh, penerbit game mana pun. Semua merek dagang adalah milik pemiliknya masing-masing.

## Fitur

Menu aplikasi dibagi menjadi enam kelompok:

| Kelompok | Halaman | Fungsi |
|---|---|---|
| **Squad** | Home | Tanggal game sebagai pusat tampilan, ringkasan harian, filter, dan langkah awal karier |
| | Timeline | Linimasa peristiwa karier |
| | Squad | Daftar pemain, cedera, dan status homegrown |
| | League Registration | Registrasi pemain per liga, termasuk aturan kompetisi Eropa |
| | U21 | Pemain U21 |
| | Academy | Pemain akademi dan perkembangannya |
| **Club** | Club Profile | Identitas klub, riwayat, dan keuangan klub |
| | Affiliate Club | Kemitraan klub afiliasi, pinjaman, dan transaksi |
| **Facilities** | Nutritionist | Program nutrisi pemain |
| | Training Center | Latihan dan pengembangan atribut pemain |
| | Medical Center | Cedera dan pemulihan pemain |
| **Objectives** | Owner Objectives | Objektif dari owner klub |
| | Assistant Manager Objectives | Objektif dari asisten manager |
| **Events** | Inbox | Kotak masuk kejadian |
| | Unexpected Events | Kejadian tak terduga di luar lapangan |
| **World Tour** | World Tour | Perjalanan dan tur dunia |

Fitur umum:

- Login dengan **Google**, **email**, atau **Main sebagai Tamu**
- Beberapa **save karier** dalam satu akun
- **Fitur Karier** yang bisa diaktifkan atau dinonaktifkan sesuai gaya mainmu
- Pergantian musim dan tanggal game (+1 hari, +7 hari, +1 bulan)
- Dua bahasa: **Indonesia | English**
- Tampilan responsif, nyaman dibuka di HP maupun desktop

## Teknologi

- **Frontend:** React + TypeScript + Vite
- **Backend dan data:** Firebase Authentication dan Firestore
- **Server pengembangan:** `server.ts` (dijalankan dengan `tsx`)

## Memulai

**Kebutuhan:** Node.js 18 atau lebih baru dan akun Firebase.

```bash
# 1. Salin repo
git clone https://github.com/Ilyasa810/touchline-cm.git
cd touchline-cm

# 2. Pasang dependensi
npm install --legacy-peer-deps

# 3. Siapkan variabel lingkungan
cp .env.example .env

# 4. Jalankan
npm run dev
```

Buka **http://localhost:3000**.

Untuk build produksi:

```bash
npm run build
```

## Konfigurasi

1. Salin `.env.example` menjadi `.env`, lalu isi nilainya. File `.env` tidak ikut ke Git.
2. Isi `firebase-applet-config.json` dengan konfigurasi web Firebase milikmu.
3. Terapkan aturan keamanan dari `firestore.rules` ke project Firebase.
4. Buat indeks komposit Firestore yang diminta aplikasi (tautannya muncul di konsol saat pertama kali dibutuhkan).

> Kunci web Firebase memang publik. Yang melindungi datamu adalah `firestore.rules` dan pembatasan kunci ke domain di Google Cloud Console.

## Struktur Proyek

```
touchline-cm/
├── src/                      # Komponen, halaman, utils, dan kamus bahasa
├── scripts/                  # Skrip bantu (mis. check-i18n.mjs)
├── docs/                     # Dokumentasi dan gambar acuan desain
├── server.ts                 # Server pengembangan
├── firestore.rules           # Aturan keamanan Firestore
├── firebase-blueprint.json
└── TRANSLATION_PROGRESS.md   # Catatan kemajuan terjemahan
```

## Dua Bahasa

Kamus ada di `src/i18n/` (`id.ts` dan `en.ts`). Untuk memeriksa teks yang belum diterjemahkan dan keseimbangan kunci:

```bash
node scripts/check-i18n.mjs
```

Kemajuan terjemahan per komponen dicatat di `TRANSLATION_PROGRESS.md`.

## Desain

Desain dibuat di Figma dengan prinsip sederhana:

- Teks besar dan tipis sebagai pusat perhatian, bukan banner dan dekorasi
- Satu warna aksen klub yang dipakai hemat
- Komponen yang dipakai ulang (kartu KPI, chip, tombol, baris daftar)
- Hanya tombol aksi utama yang berwarna solid

## Peta Jalan

- [x] Login Google, email, dan tamu
- [x] Pilih save karier
- [x] Beranda dengan ringkasan dan identitas klub
- [x] Terjemahan ID | EN untuk header, sidebar, dan Beranda
- [ ] Terjemahan ID | EN untuk halaman lainnya
- [ ] Ganti nama kode menjadi Touchline CM
- [ ] Hosting dan domain
- [ ] Tangkapan layar di README

## Kontribusi

Saran dan laporan bug dipersilakan lewat **Issues**. Untuk perubahan besar, buka issue dulu agar bisa didiskusikan.

## Lisensi

Belum ditentukan.

---

<div align="center">

Dibuat dengan teliti, jujur, dan kompeten, seperti manajer yang kamu mau jadi.

</div>
