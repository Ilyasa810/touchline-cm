<div align="center">

# Touchline <span style="color:#e11d48">CM</span>

**Pendamping Career Mode untuk manajer yang teliti.**
Pantau skuad, transfer, akademi, dan setiap kejadian musim, semuanya di satu tempat.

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

| Modul | Fungsi |
|---|---|
| **Beranda** | Tanggal game sebagai pusat tampilan, ringkasan KPI, filter, dan daftar "Perlu perhatian" |
| **Skuad** | Daftar pemain, cedera, dan pemain homegrown |
| **Registrasi Liga** | Pantau kuota pemain terdaftar (misalnya 18 dari 25) |
| **Akademi** | Pantau pemain muda dan perkembangannya |
| **Klub** | Identitas klub per save: logo dan warna |
| **Kejadian** | Catatan peristiwa dan tugas yang tertunda |
| **Transfer dan Owner** | Transfer budget, meter kepercayaan owner, dan objektif aktif |
| **Fitur Karier** | Aktifkan atau nonaktifkan modul sesuai gaya mainmu |

Fitur umum:

- Login dengan **Google**, **email**, atau **Main sebagai Tamu**
- Beberapa **save karier** dalam satu akun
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
├── src/                      # Komponen, halaman, dan kamus bahasa
├── scripts/                  # Skrip bantu (mis. check-i18n.mjs)
├── docs/                     # Dokumentasi dan gambar acuan desain
├── server.ts                 # Server pengembangan
├── firestore.rules           # Aturan keamanan Firestore
├── firebase-blueprint.json
└── TRANSLATION_PROGRESS.md   # Catatan kemajuan terjemahan
```

## Dua Bahasa

Kamus ada di `src/` (berkas `id.ts` dan `en.ts`). Untuk memeriksa teks yang belum diterjemahkan dan keseimbangan kunci:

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
- [x] Beranda dengan KPI nyata dan identitas klub
- [ ] Terjemahan ID | EN untuk seluruh aplikasi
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
