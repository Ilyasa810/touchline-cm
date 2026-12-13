import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Server-side Gemini API client
const apiKey = process.env.GEMINI_API_KEY || '';
const ai = new GoogleGenAI({
  apiKey,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Helper to normalize and compare strings (club names, categories, leagues)
const cleanCompare = (str: string): string => {
  return (str || '')
    .toLowerCase()
    .replace(/^(fc|cf|afc|sc|sv|ac|as|ss|rc|cd|ca)\s+/i, '')
    .replace(/\s+(fc|cf|afc|sc|sv|ac|as|ss|rc|cd|ca)$/i, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
};

// Endpoint: AI draft generator for Club History & Achievements
app.post('/api/klub/ai-draft', async (req, res) => {
  try {
    const { clubName, league } = req.body;
    if (!clubName || typeof clubName !== 'string') {
      return res.status(400).json({ error: 'Nama klub harus disertakan.' });
    }

    if (!apiKey) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY belum dikonfigurasi di server.',
      });
    }

    const prompt = `Anda adalah seorang sejarawan dan ahli statistik sepak bola profesional.
Tugas Anda adalah menyusun profil draf sejarah dan prestasi klub sepak bola berikut dalam bahasa Indonesia secara ringkas dan cepat:
Nama Klub: "${clubName}"
Liga: "${league || ''}"

Instruksi Khusus:
1. Ringkasan sejarah (ringkasanSejarah) harus ditulis dengan kata-kata sendiri dalam bahasa Indonesia yang ringkas, padat, berbobot, akurat, dan WAJIB MAKSIMAL 80 KATA. Jangan pernah melebihi 80 kata.
2. Daftar gelar (daftarGelar): cantumkan kompetisi mayor (Liga domestik, Piala domestik, Piala Liga, Kompetisi Kontinental, Piala Dunia Antarklub, dll). Format array of objects:
   - namaKompetisi: string (misal: "Premier League", "FA Cup", "UEFA Champions League", "La Liga", dll)
   - jumlah: number (total gelar diraih)
   - daftarTahun: string (daftar tahun juara dipisahkan koma, misal: "2012, 2014, 2018, 2019, 2021, 2022, 2023, 2024")
3. Posisi liga 5 musim terakhir saja (posisiLigaMusimTerakhir): urutkan hanya 5 musim kompetisi resmi terakhir yang telah selesai (misal: "2023/24", "2022/23", "2021/22", "2020/21", "2019/20"), berisi:
   - musim: string (contoh: "2023/24")
   - posisi: string atau number (contoh: 1 atau "Juara", 2, 3, dsb)
4. Detail klub:
   - nama: "${clubName}"
   - liga: "${league || ''}"
   - tahunBerdiri: number atau string (contoh: 1880)
   - kota: string (kota asal klub)
   - stadion: string (nama stadion kandang)
   - julukan: string (julukan klub, misal "The Citizens")
   - sumber: string (contoh: "Draf disusun oleh AI Gemini berdasarkan arsip publik sejarah klub dan liga.")

Format output HARUS berupa JSON valid tanpa teks tambahan.`;

    // Batas waktu 45 detik per panggilan ke Gemini
    const response: any = await Promise.race([
      ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
        },
      }),
      new Promise((_, reject) =>
        setTimeout(
          () =>
            reject(
              new Error(
                'Batas waktu 45 detik per panggilan ke Gemini terlampaui (timeout 503).'
              )
            ),
          45000
        )
      ),
    ]);

    const rawText = response.text || '{}';
    const parsedData = JSON.parse(rawText);

    return res.json({
      success: true,
      draft: parsedData,
    });
  } catch (error: any) {
    console.error('Error generating AI club draft:', error);
    const errMsg = String(error?.message || '');
    let status =
      error?.status ||
      error?.statusCode ||
      error?.response?.status ||
      500;

    if (
      errMsg.includes('503') ||
      errMsg.includes('UNAVAILABLE') ||
      errMsg.includes('overloaded') ||
      errMsg.includes('timeout') ||
      errMsg.includes('Batas waktu') ||
      errMsg.includes('The service is currently unavailable')
    ) {
      status = 503;
    } else if (
      errMsg.includes('429') ||
      errMsg.includes('RESOURCE_EXHAUSTED') ||
      errMsg.includes('quota') ||
      errMsg.includes('rate limit')
    ) {
      status = 429;
    }

    const httpStatus = status >= 400 && status < 600 ? status : 500;
    return res.status(httpStatus).json({
      error: error?.message || 'Gagal menghasilkan draf dari AI.',
      status: httpStatus,
      rawError: error?.stack || error?.message || String(error),
    });
  }
});

// Endpoint: AI Opponents Generator for World Tour
app.post('/api/world-tour/ai-opponents', async (req, res) => {
  try {
    const {
      club,
      league,
      teamType,
      numDays = 1,
      opponentsPerDay = 1,
      difficulty = 'Seimbang',
      preference = '',
      availableClubs = [],
      availableLeagues = [],
    } = req.body;

    if (!club || typeof club !== 'string') {
      return res.status(400).json({ error: 'Nama klub harus disertakan.' });
    }

    if (!apiKey) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY belum dikonfigurasi di server.',
      });
    }

    const nDays = Math.max(1, Math.min(14, Number(numDays) || 1));
    const nOpponents = Math.max(1, Math.min(6, Number(opponentsPerDay) || 1));

    const hasClubFilter = Array.isArray(availableClubs) && availableClubs.length > 0;
    const hasLeagueFilter = Array.isArray(availableLeagues) && availableLeagues.length > 0;

    let restrictionPrompt = '';
    if (hasClubFilter) {
      const clubNamesList = availableClubs
        .map((c: any) => (typeof c === 'string' ? c.trim() : (c.club || c.name || '').trim()))
        .filter(Boolean);
      restrictionPrompt = `
=== ATURAN WAJIB SUMBER KLUB (SANGAT KETAT) ===
Pengguna telah menyediakan daftar klub yang tersedia di game (${clubNamesList.length} klub):
[${clubNamesList.join(', ')}]

PERATURAN MUTLAK:
1. Anda HANYA BOLEH memilih klub lawan yang ADA PERSIS di dalam daftar klub di atas!
2. DILARANG KERAS menyarankan klub yang tidak ada dalam daftar tersebut.
3. Cantumkan nama klub persis sesuai ejaan di daftar tersebut.
`;
    } else if (hasLeagueFilter) {
      const leaguesList = availableLeagues
        .map((l: string) => String(l || '').trim())
        .filter(Boolean);
      restrictionPrompt = `
=== ATURAN WAJIB SUMBER LIGA (SANGAT KETAT) ===
Pengguna membatasi klub hanya boleh berasal dari liga-liga resmi berikut (${leaguesList.length} liga):
${leaguesList.map((l: string) => `- ${l}`).join('\n')}

PERATURAN MUTLAK:
1. Setiap klub lawan yang disarankan HARUS berasal dari salah satu liga dalam daftar di atas dan ada di game EA FC.
2. DILARANG menyarankan klub dari liga yang tidak tercantum dalam daftar di atas.
3. Wajib sertakan nama liga asal klub pada field "league".
`;
    } else {
      restrictionPrompt = `
=== PERINGATAN BATASAN ===
Tidak ada batasan klub maupun liga yang ditentukan. Pilih klub sepak bola berlisensi resmi yang umum ada di game EA FC. Sertakan nama liganya pada field "league".
`;
    }

    const prompt = `Anda adalah seorang direktur sepak bola dan perencana tur pra-musim (World Tour) untuk klub sepak bola.
Klub pengguna: "${club}"
Liga klub: "${league || 'Tidak diketahui'}"
${teamType ? `Label tipe tim pengguna: "${teamType}"` : ''}

Permintaan Pengguna:
- Jumlah hari tur: ${nDays} hari
- Jumlah lawan per hari: ${nOpponents} lawan per hari (Total: ${nDays * nOpponents} lawan)
- Tingkat kesulitan lawan: "${difficulty}" (Pilihan: Mudah / Seimbang / Sulit)
${preference ? `- Preferensi spesifik pengguna: "${preference}"` : ''}
${restrictionPrompt}

Tugas:
Susun jadwal lawan pra-musim yang realistis dan menarik dalam bahasa Indonesia.
Panduan tingkat kesulitan:
- Mudah: Klub dari liga kasta lebih rendah atau klub berperingkat lebih rendah dari "${club}".
- Seimbang: Klub dengan level sepadan atau reputasi setara dengan "${club}".
- Sulit: Klub top tier, raksasa kontinental, atau klub peringkat jauh lebih tinggi dari "${club}".

Instruksi Format:
Kembalikan JSON valid dengan properti "days" berupa array sepanjang ${nDays} elemen.
Setiap elemen memuat:
- "dayTitle": string (misal: "Hari 1", "Hari 2", dst)
- "opponents": array sebanyak ${nOpponents} objek, masing-masing memuat:
  - "opponentClub": string (nama klub sepak bola nyata)
  - "league": string (nama liga asal klub)
  - "country": string (negara asal klub)
  - "reason": string (alasan singkat SATU KALIMAT dalam bahasa Indonesia mengapa klub ini cocok sebagai lawan tur)
  - "teamType": string atau null (opsional: pilih "Promosi ke kasta tertinggi" atau "Kasta terendah" jika relevan, atau null jika netral)

Format output HARUS berupa JSON valid tanpa teks atau markdown tambahan.`;

    // Batas waktu 45 detik per panggilan ke Gemini
    const response: any = await Promise.race([
      ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
        },
      }),
      new Promise((_, reject) =>
        setTimeout(
          () =>
            reject(
              new Error(
                'Batas waktu 45 detik per panggilan ke Gemini terlampaui (timeout 503).'
              )
            ),
          45000
        )
      ),
    ]);

    const rawText = response.text || '{}';
    const parsedData = JSON.parse(rawText);

    // ==============================================================
    // VALIDASI SISI SERVER:
    // Klub yang tidak ada di daftar klub (atau bukan dari liga yang diizinkan)
    // ditandai "Mungkin tidak ada di game" (isValid: false)
    // ==============================================================
    const parsedDays = Array.isArray(parsedData.days) ? parsedData.days : [];

    if (hasClubFilter) {
      const allowedClubNames: string[] = availableClubs
        .map((c: any) => (typeof c === 'string' ? c.trim() : (c.club || c.name || '').trim()))
        .filter(Boolean);
      const normalizedAllowedSet = new Set(allowedClubNames.map(cleanCompare));

      for (const day of parsedDays) {
        for (const opp of day.opponents || []) {
          const oppNorm = cleanCompare(opp.opponentClub || '');
          const isClubInList =
            normalizedAllowedSet.has(oppNorm) ||
            allowedClubNames.some(
              (c: string) => c.toLowerCase() === (opp.opponentClub || '').trim().toLowerCase()
            );

          if (isClubInList) {
            opp.isValid = true;
            opp.warning = null;
          } else {
            opp.isValid = false;
            opp.warning = 'Mungkin tidak ada di game';
          }
        }
      }
    } else if (hasLeagueFilter) {
      const allowedLeaguesNorm = availableLeagues
        .map((l: string) => cleanCompare(l))
        .filter(Boolean);

      for (const day of parsedDays) {
        for (const opp of day.opponents || []) {
          const oppLeagueNorm = cleanCompare(opp.league || '');
          const isLeagueAllowed = allowedLeaguesNorm.some((al: string) => {
            return (
              (oppLeagueNorm && (al.includes(oppLeagueNorm) || oppLeagueNorm.includes(al))) ||
              cleanCompare(opp.reason || '').includes(al.substring(0, Math.min(al.length, 8)))
            );
          });

          if (isLeagueAllowed) {
            opp.isValid = true;
            opp.warning = null;
          } else {
            opp.isValid = false;
            opp.warning = 'Mungkin tidak ada di game';
          }
        }
      }
    } else {
      for (const day of parsedDays) {
        for (const opp of day.opponents || []) {
          opp.isValid = true;
          opp.warning = null;
        }
      }
    }

    return res.json({
      success: true,
      data: parsedData,
    });
  } catch (error: any) {
    console.error('Error generating AI opponents:', error);
    const errMsg = String(error?.message || '');
    let status =
      error?.status ||
      error?.statusCode ||
      error?.response?.status ||
      500;

    if (
      errMsg.includes('503') ||
      errMsg.includes('UNAVAILABLE') ||
      errMsg.includes('overloaded') ||
      errMsg.includes('timeout') ||
      errMsg.includes('Batas waktu') ||
      errMsg.includes('The service is currently unavailable')
    ) {
      status = 503;
    } else if (
      errMsg.includes('429') ||
      errMsg.includes('RESOURCE_EXHAUSTED') ||
      errMsg.includes('quota') ||
      errMsg.includes('rate limit')
    ) {
      status = 429;
    }

    const httpStatus = status >= 400 && status < 600 ? status : 500;
    return res.status(httpStatus).json({
      error: error?.message || 'Gagal menghasilkan saran lawan dari AI.',
      status: httpStatus,
      rawError: error?.stack || error?.message || String(error),
    });
  }
});

// Endpoint: AI Store Rewards Generator for World Tour Token Store
app.post('/api/world-tour/ai-store-rewards', async (req, res) => {
  try {
    const {
      club,
      league,
      matchCount = 0,
      maxPossiblePoints,
      existingItems = [],
      catalog = [],
      wantedReward = '',
      goal = '',
    } = req.body;

    if (!club || typeof club !== 'string') {
      return res.status(400).json({ error: 'Nama klub harus disertakan.' });
    }

    if (!apiKey) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY belum dikonfigurasi di server.',
      });
    }

    // Saldo maksimal yang mungkin diraih: jumlah pertandingan x 4 (minimal 4 poin jika jadwal baru)
    const calculatedMax = Math.max(4, Number(matchCount) * 4);
    const maxPts = Math.max(calculatedMax, Number(maxPossiblePoints) || calculatedMax);

    // Katalog default jika klien belum memiliki kustomisasi
    const defaultCatalog = [
      { name: 'Tambahan budget klub', description: 'Menambah anggaran transfer atau kas klub', unitNote: 'nilai dalam £' },
      { name: 'Slot klub afiliasi', description: 'Membuka satu slot klub afiliasi baru', unitNote: 'membuka satu slot' },
      { name: 'Level Nutritionist', description: 'Meningkatkan staf nutrisi dan stamina pemain', unitNote: 'naik satu level' },
      { name: 'Youth Staff', description: 'Menambah staf pencari bakat / pelatih pemuda', unitNote: 'tambah staf pemuda' },
      { name: 'Potential Boost', description: 'Tambahan potensi untuk satu pemain', unitNote: 'tambahan potensi untuk satu pemain, dalam angka' },
      { name: 'Slot Training Camp', description: 'Membuka slot pemusatan latihan tambahan', unitNote: 'membuka satu slot latihan' },
      { name: 'Slot Gym', description: 'Membuka slot latihan gym fisik pemain', unitNote: 'membuka satu slot gym' },
      { name: 'Level Medical Center', description: 'Meningkatkan fasilitas medis untuk pemulihan cedera', unitNote: 'naik satu level' },
      { name: 'Permanenkan pemain pinjaman', description: 'Satu pemain yang sedang dipinjam langsung menjadi permanen di tim (pengguna menulis nama pemainnya)', unitNote: 'satu pemain pinjaman' },
      { name: 'Pemain tambahan masuk tim', description: 'Satu pemain baru langsung bergabung ke tim (pengguna menulis nama pemainnya)', unitNote: 'satu pemain baru' },
    ];

    // Migrasikan jika katalog klien masih memiliki "Pemain khusus"
    const inputCatalog = Array.isArray(catalog) && catalog.length > 0 ? catalog : defaultCatalog;
    const migratedCatalog: any[] = [];
    inputCatalog.forEach((c: any) => {
      const cName = String(c.name || '').trim();
      if (cName.toLowerCase() === 'pemain khusus' || c.id === 'cat_special_player') {
        const hasLoanPerm = inputCatalog.some((x: any) => String(x.name || '').trim().toLowerCase() === 'permanenkan pemain pinjaman');
        const hasAddPlayer = inputCatalog.some((x: any) => String(x.name || '').trim().toLowerCase() === 'pemain tambahan masuk tim');
        if (!hasLoanPerm) {
          migratedCatalog.push({
            name: 'Permanenkan pemain pinjaman',
            description: 'Satu pemain yang sedang dipinjam langsung menjadi permanen di tim (pengguna menulis nama pemainnya)',
            unitNote: 'satu pemain pinjaman',
          });
        }
        if (!hasAddPlayer) {
          migratedCatalog.push({
            name: 'Pemain tambahan masuk tim',
            description: 'Satu pemain baru langsung bergabung ke tim (pengguna menulis nama pemainnya)',
            unitNote: 'satu pemain baru',
          });
        }
      } else if (cName) {
        migratedCatalog.push(c);
      }
    });
    const effectiveCatalog = migratedCatalog.length > 0 ? migratedCatalog : defaultCatalog;

    const catalogDesc = effectiveCatalog
      .map((c: any, i: number) => `${i + 1}. Jenis: "${c.name}" — Efek di Game: ${c.description} (Satuan Nilai: ${c.unitNote})`)
      .join('\n');

    const existingListDesc = Array.isArray(existingItems) && existingItems.length > 0
      ? existingItems.map((it: any) => `- "${it.name}" -> Biaya: ${it.pointCost} poin (${it.isRepeatable ? 'Bisa berulang' : 'Sekali tukar'})`).join('\n')
      : 'Belum ada item kustom.';

    const prompt = `Anda adalah game designer ahli career mode sepak bola (seperti EA FC Career Mode).
Klub Manajer: "${club}" (${league || ''})
Jumlah Pertandingan di World Tour: ${matchCount} pertandingan.
Sistem Poin Pertandingan: Menang = 4 poin tim per laga.
SALDO TOKEN TIM MAKSIMAL YANG MUNGKIN DIRAIS (JUMLAH PERTANDINGAN x 4 POIN): ${maxPts} POIN.

KATALOG RESMI JENIS HADIAH (MUTLAK WAJIB DIPILIH DARI DAFTAR INI):
${catalogDesc}

ATURAN KATALOG SANGAT KETAT:
1. Anda HANYA BOLEH memilih jenis hadiah yang ADA dalam katalog resmi di atas!
2. DILARANG KERAS membuat atau mengarang jenis hadiah di luar katalog di atas.
3. Properti "category" pada setiap item yang dihasilkan WAJIB PERSIS sama dengan salah satu nama "Jenis" pada katalog di atas.

ATURAN KHUSUS UNTUK HADIAH PEMAIN ("Permanenkan pemain pinjaman" dan "Pemain tambahan masuk tim"):
1. DILARANG KERAS MENYEBUT NAMA PEMAIN NYATA untuk dua jenis ini! (Jangan tulis nama pemain nyata seperti Mbappe, Haaland, Bellingham, dsb).
2. Untuk jenis "Permanenkan pemain pinjaman":
   - Properti "category": WAJIB persis "Permanenkan pemain pinjaman"
   - Properti "name": WAJIB TULIS PERSIS "Pemain pinjaman pilihanmu"
   - Properti "isRepeatable": WAJIB false (tidak berulang secara default)
   - Properti "effectValue": "1 pemain pinjaman permanen"
3. Untuk jenis "Pemain tambahan masuk tim":
   - Properti "category": WAJIB persis "Pemain tambahan masuk tim"
   - Properti "name": WAJIB TULIS PERSIS "Pemain tambahan pilihanmu"
   - Properti "isRepeatable": WAJIB false (tidak berulang secara default)
   - Properti "effectValue": "1 pemain tambahan masuk tim"
4. Pengguna akan mengisi namanya sendiri saat menambahkan hadiah ini ke toko.

ATURAN SKALA HARGA POIN (PROPORSIONAL TERHADAP MAKSIMAL ${maxPts} POIN):
Gunakan item toko yang sudah ada saat ini sebagai patokan skala harga & gaya:
${existingListDesc}
- DILARANG MELEBIHI saldo maksimal ${maxPts} poin. Maksimal batas biaya adalah ${maxPts} poin.
- Hadiah ber-efek besar (misal: anggaran besar, pemain baru masuk tim / permanen pinjaman, slot afiliasi baru): harga mendekati saldo maksimal (${Math.round(maxPts * 0.65)} - ${maxPts} poin).
- Hadiah ber-efek menengah (misal: level staf medis/gizi, training camp): harga menengah (${Math.max(2, Math.round(maxPts * 0.3))} - ${Math.round(maxPts * 0.6)} poin).
- Hadiah ber-efek kecil atau rutin/berulang (misal: boost potensi pemain +1/+2, sesi gym): harga rendah (${Math.max(1, Math.round(maxPts * 0.08))} - ${Math.max(3, Math.round(maxPts * 0.25))} poin).

${wantedReward ? `PRIORITAS PERMINTAAN KHUSUS MANAJER ("Hadiah yang kamu mau"):
Pengguna menuliskan: "${wantedReward}".
PRIORITASKAN jenis dan isi hadiah dari katalog yang relevan dengan keinginan pengguna di atas!` : ''}

${goal ? `Catatan / Target tambahan: "${goal}"` : ''}

Tugas:
Buat antara 5 sampai 8 saran item hadiah baru untuk Toko Token World Tour dalam bahasa Indonesia.

Instruksi Output JSON:
Kembalikan JSON valid dengan properti "rewards" berupa array of objects (5 sampai 8 item):
{
  "rewards": [
    {
      "category": "string (wajib persis salah satu nama jenis dari katalog resmi)",
      "name": "string (nama spesifik hadiah yang menarik, misal: 'Dana Hibah Sponsor £10M', 'Slot Klub Afiliasi Amerika', 'Nutritionist Kepala Spesialis')",
      "effectValue": "string (besaran atau nilai efek sesuai satuan nilai di katalog, misal: '£10,000,000', '+1 Slot', '+1 Level', '+2 Potensi', '1 Pemain Wonderkid')",
      "pointCost": number (integer biaya poin token, minimal 1 dan tidak boleh melebihi ${maxPts}),
      "isRepeatable": boolean (true jika masuk akal ditukar berulang kali; false jika hanya sekali tukar),
      "reason": "string (alasan singkat satu kalimat mengapa hadiah ini relevan dan proporsional untuk karir klub)"
    }
  ]
}

Format output HARUS berupa JSON valid tanpa teks atau markdown tambahan.`;

    // Batas waktu 45 detik per panggilan ke Gemini
    const response: any = await Promise.race([
      ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
        },
      }),
      new Promise((_, reject) =>
        setTimeout(
          () =>
            reject(
              new Error(
                'Batas waktu 45 detik per panggilan ke Gemini terlampaui (timeout 503).'
              )
            ),
          45000
        )
      ),
    ]);

    const rawText = response.text || '{}';
    const parsedData = JSON.parse(rawText);
    const parsedRewards = Array.isArray(parsedData.rewards) ? parsedData.rewards : [];

    // Validasi di sisi server:
    // usulan yang jenisnya tidak ada di katalog atau harganya melebihi saldo maksimal ditandai "Perlu dicek" dan tidak dicentang otomatis
    const validCatalogMap = new Map<string, any>();
    effectiveCatalog.forEach((c: any) => {
      const cName = String(c.name || '').trim();
      if (cName) {
        validCatalogMap.set(cName.toLowerCase(), c);
        validCatalogMap.set(cleanCompare(cName), c);
      }
    });

    const validatedRewards = parsedRewards.map((rw: any, idx: number) => {
      const rawCategory = String(rw.category || '').trim();
      const pointCost = Math.round(Number(rw.pointCost)) || 1;

      // Cek apakah jenis ada di katalog
      const matchedCat = validCatalogMap.get(rawCategory.toLowerCase()) || validCatalogMap.get(cleanCompare(rawCategory));
      const isCategoryValid = Boolean(matchedCat);
      const isCostValid = pointCost > 0 && pointCost <= maxPts;

      const isValid = isCategoryValid && isCostValid;
      let warning: string | null = null;
      if (!isCategoryValid && !isCostValid) {
        warning = `Perlu dicek: Jenis "${rawCategory || 'Tidak diketahui'}" tidak ada di katalog dan biaya (${pointCost} poin) melebihi saldo maksimal (${maxPts} poin).`;
      } else if (!isCategoryValid) {
        warning = `Perlu dicek: Jenis "${rawCategory || 'Tidak diketahui'}" tidak ada di katalog jenis hadiah.`;
      } else if (!isCostValid) {
        warning = `Perlu dicek: Biaya (${pointCost} poin) melebihi batas saldo maksimal (${maxPts} poin).`;
      }

      const effectValueStr = rw.effectValue ? String(rw.effectValue).trim() : null;
      const reasonStr = rw.reason ? String(rw.reason).trim() : (rw.notes ? String(rw.notes).trim() : '');

      const notesCombined = [
        effectValueStr ? `[Efek: ${effectValueStr}]` : '',
        reasonStr,
      ].filter(Boolean).join(' ') || null;

      const resolvedCategory = matchedCat ? matchedCat.name : (rawCategory || 'Lainnya');
      let finalName = String(rw.name || '').trim();
      let finalIsRepeatable = Boolean(rw.isRepeatable);

      // Enforce aturan khusus untuk jenis hadiah pemain
      const isPlayerRewardCategory =
        resolvedCategory === 'Permanenkan pemain pinjaman' ||
        resolvedCategory === 'Pemain tambahan masuk tim';

      if (isPlayerRewardCategory) {
        // Dua jenis hadiah pemain ini tidak berulang secara default
        finalIsRepeatable = false;

        // AI tidak boleh menyebut nama pemain nyata untuk dua jenis ini. Cukup tulis 'Pemain pinjaman pilihanmu' atau 'Pemain tambahan pilihanmu'
        if (resolvedCategory === 'Permanenkan pemain pinjaman') {
          finalName = 'Pemain pinjaman pilihanmu';
        } else if (resolvedCategory === 'Pemain tambahan masuk tim') {
          finalName = 'Pemain tambahan pilihanmu';
        }
      }

      return {
        id: `sug_reward_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
        category: resolvedCategory,
        name: finalName || (resolvedCategory === 'Permanenkan pemain pinjaman' ? 'Pemain pinjaman pilihanmu' : resolvedCategory === 'Pemain tambahan masuk tim' ? 'Pemain tambahan pilihanmu' : 'Hadiah Toko'),
        effectValue: effectValueStr,
        pointCost: pointCost,
        isRepeatable: finalIsRepeatable,
        notes: notesCombined,
        reason: reasonStr,
        isValid,
        warning,
        selected: isValid, // Jika tidak valid, TIDAK dicentang otomatis
      };
    });

    return res.json({
      success: true,
      data: {
        rewards: validatedRewards,
      },
    });
  } catch (error: any) {
    console.error('Error generating AI store rewards:', error);
    const errMsg = String(error?.message || '');
    let status =
      error?.status ||
      error?.statusCode ||
      error?.response?.status ||
      500;

    if (
      errMsg.includes('503') ||
      errMsg.includes('UNAVAILABLE') ||
      errMsg.includes('overloaded') ||
      errMsg.includes('timeout') ||
      errMsg.includes('Batas waktu') ||
      errMsg.includes('The service is currently unavailable')
    ) {
      status = 503;
    } else if (
      errMsg.includes('429') ||
      errMsg.includes('RESOURCE_EXHAUSTED') ||
      errMsg.includes('quota') ||
      errMsg.includes('rate limit')
    ) {
      status = 429;
    }

    const httpStatus = status >= 400 && status < 600 ? status : 500;
    return res.status(httpStatus).json({
      error: error?.message || 'Gagal menghasilkan saran hadiah dari AI.',
      status: httpStatus,
      rawError: error?.stack || error?.message || String(error),
    });
  }
});

// Endpoint: AI Injury Category Classifier for Medical Center
app.post('/api/medical/classify-injury', async (req, res) => {
  try {
    const { injuryName, categories } = req.body || {};

    if (!injuryName || typeof injuryName !== 'string' || !injuryName.trim()) {
      return res.status(400).json({ error: 'Nama cedera harus diisi.' });
    }
    const cleanInjuryName = injuryName.trim();
    if (cleanInjuryName.length > 120) {
      return res.status(400).json({ error: 'Nama cedera terlalu panjang (maksimal 120 karakter).' });
    }

    if (!Array.isArray(categories) || categories.length === 0 || categories.length > 50) {
      return res.status(400).json({ error: 'Daftar golongan cedera harus valid.' });
    }

    const sanitizedCategories: { id: string; name: string; effectivenessPercent: number }[] = [];
    for (const c of categories) {
      if (!c || typeof c.id !== 'string' || typeof c.name !== 'string') continue;
      const id = c.id.trim();
      const name = c.name.trim();
      if (!id || !name) continue;
      sanitizedCategories.push({
        id,
        name,
        effectivenessPercent: Number(c.effectivenessPercent) || 0,
      });
    }

    if (sanitizedCategories.length === 0) {
      return res.status(400).json({ error: 'Tidak ada golongan cedera yang valid.' });
    }

    if (!apiKey) {
      return res.status(500).json({
        error: 'Layanan AI belum dikonfigurasi di server.',
      });
    }

    const categoryListText = sanitizedCategories
      .map(
        (c, idx) =>
          `${idx + 1}. id: "${c.id}" | nama: "${c.name}" (efektivitas ${c.effectivenessPercent}%)`
      )
      .join('\n');

    const prompt = `Anda adalah dokter tim sepak bola yang mengklasifikasikan nama cedera pemain (bisa berbahasa Inggris atau Indonesia) ke dalam salah satu golongan cedera yang sudah tersedia.

Nama cedera yang dimasukkan: "${cleanInjuryName}"

Daftar golongan cedera yang TERSEDIA (MUTLAK HANYA BOLEH MEMILIH SATU DARI DAFTAR INI):
${categoryListText}

Aturan Wajib:
1. Anda HANYA BOLEH memilih tepat satu golongan yang ADA di daftar di atas. DILARANG membuat atau mengarang golongan baru di luar daftar.
2. Isi "categoryId" dengan persis nilai id golongan terpilih, dan "categoryName" dengan persis nilai nama golongan terpilih.
3. Isi "reason" dengan tepat SATU kalimat singkat dalam bahasa Indonesia yang menjelaskan alasan pemilihan golongan tersebut.`;

    // Batas waktu 45 detik per panggilan ke Gemini
    const response: any = await Promise.race([
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              categoryId: { type: Type.STRING },
              categoryName: { type: Type.STRING },
              reason: { type: Type.STRING },
            },
            required: ['categoryId', 'categoryName', 'reason'],
          },
        },
      }),
      new Promise((_, reject) =>
        setTimeout(
          () =>
            reject(
              new Error(
                'Batas waktu 45 detik per panggilan ke Gemini terlampaui (timeout 503).'
              )
            ),
          45000
        )
      ),
    ]);

    const rawText = response.text || '{}';
    const parsedData = JSON.parse(rawText);

    const rawId = String(parsedData?.categoryId || '').trim();
    const rawName = String(parsedData?.categoryName || '').trim();
    const rawReason = String(parsedData?.reason || '').trim();

    // Validasi sisi server: hasil harus cocok persis dengan salah satu golongan yang dikirim klien
    const matchedCategory =
      sanitizedCategories.find((c) => c.id === rawId) ||
      sanitizedCategories.find((c) => c.name.toLowerCase() === rawName.toLowerCase()) ||
      sanitizedCategories.find((c) => cleanCompare(c.name) === cleanCompare(rawName));

    if (!matchedCategory) {
      return res.status(502).json({
        error: 'Layanan AI memberikan golongan di luar daftar yang tersedia.',
        status: 502,
      });
    }

    return res.json({
      success: true,
      suggestion: {
        categoryId: matchedCategory.id,
        categoryName: matchedCategory.name,
        reason:
          rawReason ||
          `Cedera "${cleanInjuryName}" paling sesuai masuk ke golongan ${matchedCategory.name}.`,
      },
    });
  } catch (error: any) {
    console.error('Error classifying injury with AI:', error);
    const errMsg = String(error?.message || '');
    let status =
      error?.status ||
      error?.statusCode ||
      error?.response?.status ||
      500;

    if (
      errMsg.includes('503') ||
      errMsg.includes('UNAVAILABLE') ||
      errMsg.includes('overloaded') ||
      errMsg.includes('timeout') ||
      errMsg.includes('Batas waktu') ||
      errMsg.includes('The service is currently unavailable')
    ) {
      status = 503;
    } else if (
      errMsg.includes('429') ||
      errMsg.includes('RESOURCE_EXHAUSTED') ||
      errMsg.includes('quota') ||
      errMsg.includes('rate limit')
    ) {
      status = 429;
    }

    const httpStatus = status >= 400 && status < 600 ? status : 500;
    return res.status(httpStatus).json({
      error: 'Layanan AI sedang sibuk, pilih golongan manual',
      status: httpStatus,
    });
  }
});

// Endpoint: AI Achievement Evaluator for Owner Objectives Trust Meter
app.post('/api/owner-objectives/evaluate-achievement', async (req, res) => {
  try {
    const {
      achievementName,
      catalog,
      minPoints,
      maxPoints,
      useFallbackModel,
    } = req.body || {};

    if (
      !achievementName ||
      typeof achievementName !== 'string' ||
      !achievementName.trim()
    ) {
      return res.status(400).json({ error: 'Nama pencapaian harus diisi.' });
    }
    const cleanAchievementName = achievementName.trim();
    if (cleanAchievementName.length > 160) {
      return res.status(400).json({
        error: 'Nama pencapaian terlalu panjang (maksimal 160 karakter).',
      });
    }

    const parsedMin = Number.isFinite(Number(minPoints))
      ? Math.round(Number(minPoints))
      : -30;
    const parsedMax = Number.isFinite(Number(maxPoints))
      ? Math.round(Number(maxPoints))
      : 30;
    const boundMin = Math.max(-100, Math.min(0, parsedMin));
    const boundMax = Math.min(100, Math.max(boundMin, parsedMax));

    const sanitizedCatalog: {
      keyword: string;
      tierName: string;
      points: number;
    }[] = [];
    if (Array.isArray(catalog)) {
      for (const row of catalog.slice(0, 100)) {
        if (!row || typeof row !== 'object') continue;
        const kw = String(row.keyword ?? '').trim();
        const tier = String(row.tierName ?? '').trim();
        const pts = Number.isFinite(Number(row.points))
          ? Math.round(Number(row.points))
          : 0;
        if (kw && tier) {
          sanitizedCatalog.push({ keyword: kw, tierName: tier, points: pts });
        }
      }
    }

    if (!apiKey) {
      return res.status(500).json({
        error: 'Layanan AI belum dikonfigurasi di server.',
      });
    }

    const uniqueTiersMap = new Map<
      string,
      { tierName: string; examples: string[]; minPts: number; maxPts: number }
    >();
    for (const item of sanitizedCatalog) {
      const key = item.tierName.toLowerCase();
      const existing = uniqueTiersMap.get(key);
      const ptsLabel = item.points > 0 ? `+${item.points}` : `${item.points}`;
      if (!existing) {
        uniqueTiersMap.set(key, {
          tierName: item.tierName,
          examples: [`"${item.keyword}" (${ptsLabel})`],
          minPts: item.points,
          maxPts: item.points,
        });
      } else {
        existing.examples.push(`"${item.keyword}" (${ptsLabel})`);
        existing.minPts = Math.min(existing.minPts, item.points);
        existing.maxPts = Math.max(existing.maxPts, item.points);
      }
    }

    const scaleText =
      uniqueTiersMap.size > 0
        ? Array.from(uniqueTiersMap.values())
            .map((t, idx) => {
              const rangeLabel =
                t.minPts === t.maxPts
                  ? `${t.minPts > 0 ? `+${t.minPts}` : t.minPts}`
                  : `${t.minPts > 0 ? `+${t.minPts}` : t.minPts} s.d. ${t.maxPts > 0 ? `+${t.maxPts}` : t.maxPts}`;
              return `${idx + 1}. Tingkat "${t.tierName}" (skala ${rangeLabel} poin): ${t.examples.join(', ')}`;
            })
            .join('\n')
        : 'Belum ada contoh kamus; gunakan skala standar sepak bola.';

    const allowedTierNames =
      uniqueTiersMap.size > 0
        ? Array.from(uniqueTiersMap.values()).map((t) => t.tierName)
        : ['Luar biasa', 'Besar', 'Sedang', 'Kecil', 'Negatif'];

    const prompt = `Anda adalah asisten direktur klub sepak bola (Career Mode) yang menilai dampak pencapaian atau kejadian klub terhadap meter kepercayaan owner (skala meter 0–100).

Pencapaian / kejadian yang dilaporkan pengguna (bisa berbahasa Inggris atau Indonesia):
"${cleanAchievementName}"

Patokan tingkat dan poin dari kamus saat ini:
${scaleText}

Daftar nama tingkat yang tersedia:
${allowedTierNames.map((t) => `- ${t}`).join('\n')}

Aturan Wajib:
1. Pilih SATU nama tingkat ("tierName") yang paling sesuai dari daftar tingkat di atas.
2. Tentukan nilai "points" berupa bilangan bulat (integer) di antara ${boundMin} sampai ${boundMax} (inklusif), proporsional terhadap patokan skala kamus di atas. Kejadian positif bernilai positif, kejadian buruk/kegagalan bernilai negatif.
3. Tulis "reason" berupa tepat SATU kalimat singkat dalam bahasa Indonesia yang menjelaskan alasan pemilihan tingkat dan poin tersebut.`;

    const selectedModel = useFallbackModel
      ? 'gemini-3.1-flash-lite'
      : 'gemini-4-hydrogen';

    // Batas waktu 45 detik per panggilan ke Gemini
    const response: any = await Promise.race([
      ai.models.generateContent({
        model: selectedModel,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              tierName: { type: Type.STRING },
              points: { type: Type.INTEGER },
              reason: { type: Type.STRING },
            },
            required: ['tierName', 'points', 'reason'],
          },
        },
      }),
      new Promise((_, reject) =>
        setTimeout(
          () =>
            reject(
              new Error(
                'Batas waktu 45 detik per panggilan ke Gemini terlampaui (timeout 503).'
              )
            ),
          45000
        )
      ),
    ]);

    const rawText = response.text || '{}';
    const parsedData = JSON.parse(rawText);

    const rawTier = String(parsedData?.tierName || '').trim();
    const matchedTier =
      allowedTierNames.find((t) => t.toLowerCase() === rawTier.toLowerCase()) ||
      allowedTierNames.find((t) => cleanCompare(t) === cleanCompare(rawTier)) ||
      rawTier ||
      allowedTierNames[0];

    const rawPoints = Number(parsedData?.points);
    const safePoints = Number.isFinite(rawPoints)
      ? Math.max(boundMin, Math.min(boundMax, Math.round(rawPoints)))
      : 0;

    const rawReason = String(parsedData?.reason || '').trim();

    return res.json({
      success: true,
      modelUsed: selectedModel,
      suggestion: {
        tierName: matchedTier,
        points: safePoints,
        reason:
          rawReason ||
          `Pencapaian "${cleanAchievementName}" dinilai masuk tingkat ${matchedTier} (${safePoints > 0 ? `+${safePoints}` : safePoints} poin).`,
      },
    });
  } catch (error: any) {
    console.error('Error evaluating achievement with AI:', error);
    const errMsg = String(error?.message || '');
    let status =
      error?.status ||
      error?.statusCode ||
      error?.response?.status ||
      500;

    if (
      errMsg.includes('503') ||
      errMsg.includes('UNAVAILABLE') ||
      errMsg.includes('overloaded') ||
      errMsg.includes('timeout') ||
      errMsg.includes('Batas waktu') ||
      errMsg.includes('The service is currently unavailable')
    ) {
      status = 503;
    } else if (
      errMsg.includes('429') ||
      errMsg.includes('RESOURCE_EXHAUSTED') ||
      errMsg.includes('quota') ||
      errMsg.includes('rate limit')
    ) {
      status = 429;
    }

    const httpStatus = status >= 400 && status < 600 ? status : 500;
    return res.status(httpStatus).json({
      error: 'Layanan AI sedang sibuk, coba lagi nanti atau pilih tingkat manual',
      status: httpStatus,
    });
  }
});

// Endpoint: AI Fictional Sponsor Name Proposer for Assistant Objectives
app.post('/api/assistant-objectives/ai-sponsors', async (req, res) => {
  try {
    const { theme = '', excludeNames = [] } = req.body || {};

    const cleanTheme =
      typeof theme === 'string' ? theme.trim().slice(0, 120) : '';
    const sanitizedExclude: string[] = Array.isArray(excludeNames)
      ? excludeNames
          .slice(0, 50)
          .map((n: any) => String(n ?? '').trim())
          .filter(Boolean)
      : [];

    if (!apiKey) {
      return res.status(500).json({
        error: 'Layanan AI belum dikonfigurasi di server.',
      });
    }

    const excludeInstruction =
      sanitizedExclude.length > 0
        ? `\nJangan gunakan atau menyerupai nama sponsor berikut yang sudah dipakai: ${sanitizedExclude.join(', ')}.`
        : '';

    const themeInstruction = cleanTheme
      ? `Tema atau sektor sponsor yang diminta: "${cleanTheme}".`
      : 'Buat campuran nama sponsor fiktif yang cocok untuk dunia sepak bola (misalnya olahraga, energi, teknologi, makanan/minuman, keuangan, otomotif, media, atau logistik).';

    const prompt = `Anda adalah perancang dunia fiksi untuk game simulasi manajer sepak bola.
Usulkan tepat 5 nama merek sponsor FIKTIF yang terdengar meyakinkan untuk kerja sama sponsor klub.

${themeInstruction}
${excludeInstruction}

ATURAN WAJIB:
1. Semua 5 nama HARUS 100% FIKTIF dan orisinal. DILARANG KERAS memakai nama merek, perusahaan, bank, maskapai, atau produk nyata yang benar-benar ada di dunia nyata (seperti Nike, Adidas, Puma, Emirates, Etihad, Red Bull, Sony, Samsung, Allianz, Spotify, AIA, Standard Chartered, Rakuten, Qatar Airways, dsb).
2. Setiap nama harus PENDEK: MAKSIMAL 3 KATA per nama (lebih baik 1 sampai 2 kata).
3. Variasikan gaya penamaan (gabungan dua kata, satu kata modern, atau tanda hubung) agar terasa alami dan profesional.
4. Kembalikan tepat 5 nama unik dalam array JSON "sponsors".`;

    // Batas waktu 45 detik per panggilan ke Gemini
    const response: any = await Promise.race([
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              sponsors: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['sponsors'],
          },
        },
      }),
      new Promise((_, reject) =>
        setTimeout(
          () =>
            reject(
              new Error(
                'Batas waktu 45 detik per panggilan ke Gemini terlampaui (timeout 503).'
              )
            ),
          45000
        )
      ),
    ]);

    const rawText = response.text || '{}';
    const parsed = JSON.parse(rawText);
    const rawList = Array.isArray(parsed?.sponsors) ? parsed.sponsors : [];

    const excludeSet = new Set(sanitizedExclude.map((s) => s.toLowerCase()));
    const seen = new Set<string>();
    const cleanSponsors: string[] = [];

    for (const item of rawList) {
      const cleaned = String(item ?? '')
        .replace(/^[\d.\-\s*]+/, '')
        .replace(/^["'`]+|["'`]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!cleaned) continue;
      const words = cleaned.split(/\s+/);
      const bounded = words.length > 3 ? words.slice(0, 3).join(' ') : cleaned;
      const lower = bounded.toLowerCase();
      if (excludeSet.has(lower) || seen.has(lower)) continue;
      seen.add(lower);
      cleanSponsors.push(bounded);
      if (cleanSponsors.length >= 5) break;
    }

    if (cleanSponsors.length === 0) {
      return res.status(502).json({
        error: 'AI tidak mengembalikan nama sponsor yang valid.',
        status: 502,
      });
    }

    return res.json({
      success: true,
      sponsors: cleanSponsors,
    });
  } catch (error: any) {
    console.error('Error generating AI sponsors:', error);
    const errMsg = String(error?.message || '');
    let status =
      error?.status ||
      error?.statusCode ||
      error?.response?.status ||
      500;

    if (
      errMsg.includes('503') ||
      errMsg.includes('UNAVAILABLE') ||
      errMsg.includes('overloaded') ||
      errMsg.includes('timeout') ||
      errMsg.includes('Batas waktu') ||
      errMsg.includes('The service is currently unavailable')
    ) {
      status = 503;
    } else if (
      errMsg.includes('429') ||
      errMsg.includes('RESOURCE_EXHAUSTED') ||
      errMsg.includes('quota') ||
      errMsg.includes('rate limit')
    ) {
      status = 429;
    }

    const httpStatus = status >= 400 && status < 600 ? status : 500;
    return res.status(httpStatus).json({
      error: 'Layanan AI sedang sibuk, gunakan generator lokal.',
      status: httpStatus,
    });
  }
});

// Endpoint: AI Story & Structured Tasks Generator for "Kejadian Tak Terduga"
const UNEXPECTED_AI_CATEGORIES = new Set([
  'FINANCE',
  'SQUAD',
  'MATCH',
  'MEDIA',
  'FACILITY',
  'OPPORTUNITY',
  'OFF_PITCH',
  'STAFF_CLUB',
  'FANS_SOCIAL',
  'TRAVEL_LOGISTICS',
  'COMMUNITY_EVENTS',
]);

const UNEXPECTED_AI_SEVERITY_RANK: Record<string, number> = {
  LIGHT: 1,
  MEDIUM: 2,
  HEAVY: 3,
  BRUTAL: 4,
};

const UNEXPECTED_AI_SAFETY_PATTERNS: RegExp[] = [
  /\b(pembunuhan|membunuh|dibunuh|terbunuh|penikaman|penembakan|kekerasan seksual|pemerkosaan|pelecehan seksual|pelecehan|kdrt|penculikan|perampokan|teroris|terorisme|penjara|dipenjara|ditangkap polisi|kasus pidana|kriminal|kejahatan berat|suap|penggelapan|pencucian uang)\b/i,
  /\b(narkoba|narkotika|kokain|heroin|ganja|sabu|ekstasi|alkohol|mabuk|minuman keras|miras|overdosis|doping)\b/i,
  /\b(bunuh diri|menyakiti diri|depresi berat|gangguan jiwa|skizofrenia|penyakit kronis|kanker|leukemia|tumor|serangan jantung|stroke|sekarat|meninggal dunia|kematian|wafat|tewas|tragedi keluarga|duka cita)\b/i,
  /\b(rasis|rasisme|ujaran kebencian|diskriminasi|penistaan agama|politik praktis|partai politik|pemilihan presiden|kampanye politik)\b/i,
  /\b(murder|assault|sexual abuse|rape|harassment|drugs|cocaine|alcohol|drunk|suicide|self-harm|cancer|terminal illness|death|died|racist|racism|politics|religion)\b/i,
];

function containsUnsafeUnexpectedContent(text: string): string | null {
  const s = String(text || '');
  for (const re of UNEXPECTED_AI_SAFETY_PATTERNS) {
    const m = s.match(re);
    if (m) return m[0];
  }
  return null;
}

function countWords(text: string): number {
  const cleaned = String(text || '').trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

function isRetryableGeminiStatus(error: any): boolean {
  const errMsg = String(error?.message || '');
  const status = Number(
    error?.status || error?.statusCode || error?.response?.status || 0
  );
  if (status === 503 || status === 429) return true;
  if (
    errMsg.includes('503') ||
    errMsg.includes('429') ||
    errMsg.includes('UNAVAILABLE') ||
    errMsg.includes('RESOURCE_EXHAUSTED') ||
    errMsg.includes('overloaded') ||
    errMsg.includes('rate limit') ||
    errMsg.includes('quota') ||
    errMsg.includes('timeout') ||
    errMsg.includes('Batas waktu')
  ) {
    return true;
  }
  return false;
}

async function sleepMs(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function callUnexpectedGeminiSingleModel(params: {
  model: string;
  systemInstruction: string;
  prompt: string;
  responseSchema: any;
}): Promise<string> {
  const response: any = await Promise.race([
    ai.models.generateContent({
      model: params.model,
      contents: params.prompt,
      config: {
        systemInstruction: params.systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: params.responseSchema,
      },
    }),
    new Promise((_, reject) =>
      setTimeout(
        () =>
          reject(
            new Error('Batas waktu 45 detik per panggilan ke Gemini terlampaui (503).')
          ),
        45000
      )
    ),
  ]);
  return String(response?.text || '{}');
}

async function callUnexpectedGeminiResilient(params: {
  systemInstruction: string;
  prompt: string;
  responseSchema: any;
}): Promise<{ rawText: string; modelUsed: string }> {
  const primaryModel = 'gemini-4-hydrogen';
  const fallbackModel = 'gemini-3.1-flash-lite';
  const retryDelays = [2000, 5000, 10000];
  let lastError: any = null;

  for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
    try {
      const rawText = await callUnexpectedGeminiSingleModel({
        model: primaryModel,
        systemInstruction: params.systemInstruction,
        prompt: params.prompt,
        responseSchema: params.responseSchema,
      });
      return { rawText, modelUsed: primaryModel };
    } catch (err: any) {
      lastError = err;
      if (isRetryableGeminiStatus(err) && attempt < retryDelays.length) {
        await sleepMs(retryDelays[attempt]);
        continue;
      }
      break;
    }
  }

  // Cadangan satu kali ke model Gemini yang lebih ringan
  try {
    const rawText = await callUnexpectedGeminiSingleModel({
      model: fallbackModel,
      systemInstruction: params.systemInstruction,
      prompt: params.prompt,
      responseSchema: params.responseSchema,
    });
    return { rawText, modelUsed: fallbackModel };
  } catch (fallbackErr: any) {
    throw fallbackErr || lastError;
  }
}

app.post('/api/unexpected-events/ai-generate', async (req, res) => {
  try {
    if (!apiKey) {
      return res.json({
        success: false,
        fallbackRequired: true,
        reason: 'GEMINI_API_KEY belum dikonfigurasi di server.',
      });
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const club = String(body.club ?? '').trim().slice(0, 80);
    const league = String(body.league ?? '').trim().slice(0, 80);
    const seasonYear = String(body.seasonYear ?? '').trim().slice(0, 20);
    const eventDate = String(body.eventDate ?? '').trim().slice(0, 20);
    const deadlineDate = String(body.deadlineDate ?? '').trim().slice(0, 20);
    const rolledCategory = String(body.rolledCategory ?? 'OFF_PITCH').trim();
    const maxSeverity = String(body.maxSeverity ?? 'HEAVY').trim();
    const intensity = String(body.intensity ?? 'MEDIUM').trim();
    const creativity = ['LOW', 'MEDIUM', 'HIGH'].includes(String(body.creativity))
      ? String(body.creativity)
      : 'HIGH';
    const usePlayerNames = body.usePlayerNames !== false;
    const maxTaskSlots = Math.max(1, Math.min(3, Math.round(Number(body.maxTaskSlots) || 2)));

    if (!club || !UNEXPECTED_AI_CATEGORIES.has(rolledCategory)) {
      return res.json({
        success: false,
        fallbackRequired: true,
        reason: 'Parameter konteks kejadian AI tidak lengkap.',
      });
    }
    if (!UNEXPECTED_AI_SEVERITY_RANK[maxSeverity]) {
      return res.json({
        success: false,
        fallbackRequired: true,
        reason: 'Batas keparahan tidak valid.',
      });
    }

    const enabledCategoriesSet = new Set<string>();
    if (Array.isArray(body.enabledCategories)) {
      for (const c of body.enabledCategories) {
        const cs = String(c ?? '').trim();
        if (UNEXPECTED_AI_CATEGORIES.has(cs)) enabledCategoriesSet.add(cs);
      }
    }
    if (enabledCategoriesSet.size === 0) {
      enabledCategoriesSet.add(rolledCategory);
    }

    const rolledInjuryRaw =
      body.rolledInjury && typeof body.rolledInjury === 'object' ? body.rolledInjury : null;
    const rolledInjury =
      rolledInjuryRaw && String(rolledInjuryRaw.nameEn ?? '').trim()
        ? {
            nameEn: String(rolledInjuryRaw.nameEn ?? '').trim().slice(0, 100),
            nameId: String(rolledInjuryRaw.nameId ?? '').trim().slice(0, 100),
            originalDurationDays: Math.max(
              1,
              Math.round(Number(rolledInjuryRaw.originalDurationDays) || 7)
            ),
            newDurationDays: Math.max(
              1,
              Math.round(Number(rolledInjuryRaw.newDurationDays) || 7)
            ),
            daysSaved: Math.max(0, Math.round(Number(rolledInjuryRaw.daysSaved) || 0)),
            cause: String(rolledInjuryRaw.cause ?? 'TRAINING').trim(),
            causeLabel: String(rolledInjuryRaw.causeLabel ?? 'Latihan').trim().slice(0, 40),
            injuryTypeName: String(
              rolledInjuryRaw.injuryTypeName ?? 'Otot / jaringan lunak'
            )
              .trim()
              .slice(0, 80),
            displayLabel: String(rolledInjuryRaw.displayLabel ?? '').trim().slice(0, 180),
          }
        : null;

    const rawCatalog = Array.isArray(body.actionCatalog) ? body.actionCatalog : [];
    const catalogItems = rawCatalog
      .filter((a: any) => a && typeof a === 'object' && a.enabled !== false)
      .slice(0, 30)
      .map((a: any) => {
        const actionType = String(a.actionType ?? '').trim();
        let minValue = Math.max(0, Math.round(Number(a.minValue) || 0));
        let maxValue = Math.max(minValue, Math.round(Number(a.maxValue) || 0));
        if (
          rolledInjury &&
          (actionType === 'ADJUST_INJURY_DURATION' || actionType === 'PLAYER_UNAVAILABLE_DAYS')
        ) {
          minValue = Math.min(
            minValue,
            rolledInjury.newDurationDays,
            rolledInjury.originalDurationDays
          );
          maxValue = Math.max(
            maxValue,
            rolledInjury.newDurationDays,
            rolledInjury.originalDurationDays
          );
        }
        return {
          id: String(a.id ?? '').trim(),
          actionType,
          name: String(a.name ?? '').trim().slice(0, 100),
          description: String(a.description ?? '').trim().slice(0, 220),
          direction: ['UP', 'DOWN', 'BOTH', 'NONE'].includes(String(a.direction))
            ? String(a.direction)
            : 'NONE',
          minValue,
          maxValue,
          secondaryMinValue:
            a.secondaryMinValue !== null && a.secondaryMinValue !== undefined
              ? Math.max(0, Math.round(Number(a.secondaryMinValue) || 0))
              : null,
          secondaryMaxValue:
            a.secondaryMaxValue !== null && a.secondaryMaxValue !== undefined
              ? Math.max(
                  a.secondaryMinValue !== null && a.secondaryMinValue !== undefined
                    ? Math.max(0, Math.round(Number(a.secondaryMinValue) || 0))
                    : 0,
                  Math.round(Number(a.secondaryMaxValue) || 0)
                )
              : null,
          options: Array.isArray(a.options)
            ? a.options.map((o: unknown) => String(o ?? '').trim()).filter(Boolean).slice(0, 20)
            : [],
          liveEditorHint: String(a.liveEditorHint ?? '').trim().slice(0, 140),
        };
      })
      .filter((a: any) => a.id && a.name);

    if (catalogItems.length === 0) {
      return res.json({
        success: false,
        fallbackRequired: true,
        reason: 'Tidak ada katalog aksi aktif yang tersedia.',
      });
    }

    const catalogById = new Map<string, any>();
    for (const item of catalogItems) {
      catalogById.set(item.id, item);
    }

    const ing = body.rolledIngredients && typeof body.rolledIngredients === 'object'
      ? body.rolledIngredients
      : {};
    const rolledLocation = String(ing.location ?? 'markas latihan').trim().slice(0, 80);
    const rolledIncident = String(ing.incident ?? 'momen tak terduga').trim().slice(0, 80);
    const rolledImpactType = String(ing.impactType ?? 'disiplin').trim().slice(0, 80);
    const rolledTone = String(ing.tone ?? 'lucu').trim().slice(0, 40);

    const targetPlayer =
      body.targetPlayer && typeof body.targetPlayer === 'object' ? body.targetPlayer : null;
    const secondaryPlayer =
      body.secondaryPlayer && typeof body.secondaryPlayer === 'object'
        ? body.secondaryPlayer
        : null;
    const hasAnyPlayer = Boolean(targetPlayer);

    const followUp =
      body.followUpEvent && typeof body.followUpEvent === 'object'
        ? body.followUpEvent
        : null;

    const ownerTrust =
      body.ownerTrust && typeof body.ownerTrust === 'object'
        ? body.ownerTrust
        : { value: 50, min: 0, max: 100 };
    const affiliatesSummary = Array.isArray(body.affiliates)
      ? body.affiliates.slice(0, 8).map((a: any) => String(a ?? '').trim()).filter(Boolean)
      : [];
    const facilitiesSummary = Array.isArray(body.facilities)
      ? body.facilities.slice(0, 6).map((f: any) => String(f ?? '').trim()).filter(Boolean)
      : [];
    const squadSummary = Array.isArray(body.squadSummary)
      ? body.squadSummary.slice(0, 30).map((s: any) => String(s ?? '').trim()).filter(Boolean)
      : [];
    const objectivesSummary = Array.isArray(body.activeObjectives)
      ? body.activeObjectives.slice(0, 10).map((o: any) => String(o ?? '').trim()).filter(Boolean)
      : [];
    const recentEvents = Array.isArray(body.recentEvents)
      ? body.recentEvents.slice(0, 8).map((r: any) => String(r ?? '').trim()).filter(Boolean)
      : [];

    const creativityInstruction =
      creativity === 'LOW'
        ? 'Gaya penulisan: lugas, tenang, realistis, membumi, dan langsung ke inti persoalan.'
        : creativity === 'MEDIUM'
        ? 'Gaya penulisan: hidup, cukup imajinatif, wajar di dunia sepak bola modern, dengan detail keseharian yang menarik.'
        : 'Gaya penulisan: sangat kreatif, penuh warna kehidupan sehari-hari di sekitar klub, segar, tak terduga namun tetap logis dan realistis dalam dunia karier manajer.';

    const playerNamingRule = usePlayerNames
      ? `Anda BOLEH menyebut nama pemain terpilih secara langsung (${targetPlayer?.label || 'tidak ada'}${
          secondaryPlayer ? ` dan ${secondaryPlayer.label}` : ''
        }). Jangan mengarang pemain di luar daftar skuad.`
      : `ATURAN ANONIMITAS MUTLAK: Jangan menyebut nama pemain asli atau nama pesepak bola dunia nyata siapa pun di judul, cerita, alasan, maupun teks tugas! Gunakan sebutan anonim seperti "${
          targetPlayer?.label || 'Pemain A'
        }"${secondaryPlayer ? ` dan "${secondaryPlayer.label}"` : ''} atau sebutan perannya.`;

    const injuryRuleLine = rolledInjury
      ? `3. ATURAN CEDERA KATALOG (WAJIB): Kode SUDAH mengundi cedera olahraga fiktif "${
          rolledInjury.displayLabel || `${rolledInjury.nameEn} (${rolledInjury.nameId}), ${rolledInjury.originalDurationDays} hari`
        }" (Penyebab: ${rolledInjury.causeLabel}, Golongan: ${
          rolledInjury.injuryTypeName
        }). Anda WAJIB menceritakan cedera persis ini dengan durasi asli ${
          rolledInjury.originalDurationDays
        } hari sesuai konteks penyebabnya (${rolledInjury.causeLabel}). DILARANG mengganti nama cedera atau mengubah jumlah hari!`
      : `3. Kejadian ini BUKAN kejadian cedera; jangan mengarang cedera fisik pemain dalam cerita maupun tugas.`;

    const systemInstruction = `Anda adalah penulis naratif kejadian fiktif ringan untuk aplikasi pendamping game karier sepak bola berbahasa Indonesia.
Kode aplikasi SUDAH mengundi semua faktor acak; tugas Anda HANYA merangkai cerita fiktif dan memilih 1 sampai ${maxTaskSlots} tugas yang masuk akal dari Katalog Aksi yang disediakan.

ATURAN KEAMANAN KONTEN (MUTLAK):
1. Cerita bersifat FIKSI olahraga yang wajar, humoris, canggung, menegangkan di lapangan, atau netral seputar sepak bola dan kehidupan sehari-hari.
2. DILARANG KERAS memuat tuduhan kriminal, kekerasan berat, pelecehan/kekerasan seksual, narkoba/alkohol, penyakit serius/kronis non-olahraga, kematian atau tragedi keluarga, masalah kesehatan mental, diskriminasi/SARA, politik, atau agama.
${injuryRuleLine}
4. Semua tugas HARUS menggunakan actionId yang ADA di katalog aksi dengan parameter angka/opsi di dalam rentang yang diizinkan. Jangan membuat syarat di luar kemampuan game.
5. Cerita ("story") WAJIB MAKSIMAL 90 KATA.
${playerNamingRule}
${creativityInstruction}`;

    const catalogText = catalogItems
      .map((a: any) => {
        const secStr =
          a.secondaryMinValue !== null && a.secondaryMaxValue !== null
            ? `, secondaryValue: ${a.secondaryMinValue}..${a.secondaryMaxValue}`
            : '';
        const optStr = a.options.length > 0 ? `, options: [${a.options.join(', ')}]` : '';
        return `- id="${a.id}" | jenis=${a.actionType} | nama="${a.name}" | arah=${a.direction} | primaryValue: ${a.minValue}..${a.maxValue}${secStr}${optStr} | hint="${a.liveEditorHint}"`;
      })
      .join('\n');

    const rolledInjuryPromptBlock = rolledInjury
      ? `\n=== CEDERA KATALOG YANG SUDAH DIUNDI KODE (WAJIB DIPAKAI APA ADANYA) ===
- Nama cedera: ${rolledInjury.nameEn}${rolledInjury.nameId ? ` (${rolledInjury.nameId})` : ''}
- Tampilan wajib: ${rolledInjury.displayLabel || `${rolledInjury.nameEn} (${rolledInjury.nameId}), ${rolledInjury.originalDurationDays} hari`}
- Penyebab cedera: ${rolledInjury.causeLabel}
- Golongan Medical Center: ${rolledInjury.injuryTypeName}
- Durasi asli cedera: ${rolledInjury.originalDurationDays} hari
- Durasi akhir di game (setelah aturan Medical Center): ${rolledInjury.newDurationDays} hari (dihemat ${rolledInjury.daysSaved} hari)
- INSTRUKSI KETAT: Ceritakan mengapa pemain mengalami cedera tersebut saat ${rolledInjury.causeLabel.toLowerCase()}, sebutkan cedera "${rolledInjury.nameEn}"${rolledInjury.nameId ? ` / "${rolledInjury.nameId}"` : ''} dan durasi aslinya ${rolledInjury.originalDurationDays} hari. Untuk array "tasks", cukup berikan 1 tugas menggunakan actionId "uact_injury_duration" dengan primaryValue=${rolledInjury.newDurationDays} dan direction="UP". Jangan ubah nama cedera ataupun jumlah harinya!`
      : '';

    const basePrompt = `=== KONTEKS KLUB & SAVE ===
Klub: ${club} (${league || 'Liga'}, Musim ${seasonYear || '-'})
Tanggal Kejadian: ${eventDate} · Tenggat: ${deadlineDate}
Intensitas Pengaturan: ${intensity} · Keparahan Maksimum Diizinkan: ${maxSeverity}
Kepercayaan Owner: ${ownerTrust.value} (skala ${ownerTrust.min}..${ownerTrust.max})
Fasilitas Klub: ${facilitiesSummary.join('; ') || 'Standar'}
Klub Afiliasi: ${affiliatesSummary.join('; ') || 'Tidak ada'}
Objektif Aktif: ${objectivesSummary.join('; ') || 'Belum ada'}
Ringkasan Skuad: ${squadSummary.join(' | ') || 'Skuad utama'}

=== MEMORI 8 KEJADIAN TERAKHIR ===
${recentEvents.length > 0 ? recentEvents.map((e: string, i: number) => `${i + 1}. ${e}`).join('\n') : 'Belum ada riwayat kejadian sebelumnya.'}

=== BAHAN ACAK WAJIB (SUDAH DIUNDI KODE) ===
- Kategori wajib: ${rolledCategory}
- Lokasi: ${rolledLocation}
- Kejadian inti: ${rolledIncident}
- Dampak utama: ${rolledImpactType}
- Nada cerita: ${rolledTone}
- Pemain terpilih 1: ${targetPlayer ? targetPlayer.label : 'Tidak ada (kejadian umum klub)'}
- Pemain terpilih 2: ${secondaryPlayer ? secondaryPlayer.label : 'Tidak ada'}
- Fasilitas terkait (jika butuh fasilitas): ${String(body.pickedFacility || 'Training Camp')}
- Klub afiliasi terkait (jika butuh): ${String(body.targetAffiliateName || 'Tidak ada')}${rolledInjuryPromptBlock}
${
  followUp
    ? `\n=== KEJADIAN LANJUTAN (WAJIB DISAMBUNGKAN) ===\nKejadian ini adalah KELANJUTAN langsung dari kejadian sebelumnya pada ${followUp.gameDate}: "${followUp.title}" (${followUp.category}) — "${followUp.story}". Jadikan cerita kali ini perkembangan/buntut lanjutan dari peristiwa tersebut!`
    : ''
}

=== KATALOG AKSI YANG BOLEH DIPILIH (1 s.d. ${maxTaskSlots} TUGAS) ===
${catalogText}

Instruksi:
1. Rangkai cerita dalam Bahasa Indonesia yang alami sesuai Lokasi, Kejadian inti, Dampak utama, dan Nada di atas (MAKSIMAL 90 KATA).
2. Field "category" HARUS persis "${rolledCategory}".
3. Field "severity" hanya boleh dari tingkat keparahan yang rank-nya <= "${maxSeverity}" (LIGHT <= MEDIUM <= HEAVY <= BRUTAL).
4. Field "reason" berisi tepat 1 kalimat singkat menjelaskan mengapa kejadian dan tugas ini masuk akal terjadi pada klub saat ini.
5. Pilih 1 sampai ${maxTaskSlots} tugas dari Katalog Aksi di atas yang nyambung dengan dampak cerita (jika memilih aksi bertarget pemain, pastikan target pemain tersedia: ${hasAnyPlayer ? 'ya' : 'tidak'}).
6. Nilai "primaryValue" dan "secondaryValue" WAJIB angka bulat di dalam rentang katalog aksi yang dipilih. Jika aksi memakai daftar "options", pilih salah satu persis dari "options".`;

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        story: { type: Type.STRING },
        category: { type: Type.STRING },
        severity: { type: Type.STRING },
        reason: { type: Type.STRING },
        tasks: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              actionId: { type: Type.STRING },
              direction: { type: Type.STRING },
              primaryValue: { type: Type.INTEGER },
              secondaryValue: { type: Type.INTEGER, nullable: true },
              option: { type: Type.STRING, nullable: true },
              instructionText: { type: Type.STRING },
            },
            required: ['actionId', 'direction', 'primaryValue', 'instructionText'],
          },
        },
        missReasonSummary: { type: Type.STRING, nullable: true },
        completeRewardSummary: { type: Type.STRING, nullable: true },
      },
      required: ['title', 'story', 'category', 'severity', 'reason', 'tasks'],
    };

    const validateAiOutput = (rawText: string): { valid: boolean; data?: any; errorReason?: string } => {
      let parsed: any;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        return { valid: false, errorReason: 'Output bukan JSON valid.' };
      }
      if (!parsed || typeof parsed !== 'object') {
        return { valid: false, errorReason: 'Objek JSON kosong.' };
      }

      const title = String(parsed.title ?? '').trim();
      const story = String(parsed.story ?? '').trim();
      const category = String(parsed.category ?? '').trim();
      const severity = String(parsed.severity ?? '').trim();
      const reason = String(parsed.reason ?? '').trim();
      const tasks = Array.isArray(parsed.tasks) ? parsed.tasks : [];

      if (!title || title.length > 140) {
        return { valid: false, errorReason: 'Judul kosong atau terlalu panjang.' };
      }
      if (!story || countWords(story) > 90) {
        return {
          valid: false,
          errorReason: `Cerita kosong atau melebihi batas 90 kata (${countWords(story)} kata).`,
        };
      }
      if (!reason) {
        return { valid: false, errorReason: 'Alasan 1 kalimat ("reason") wajib diisi.' };
      }
      if (category !== rolledCategory || !enabledCategoriesSet.has(category)) {
        return {
          valid: false,
          errorReason: `Kategori "${category}" harus persis "${rolledCategory}".`,
        };
      }
      const sevRank = UNEXPECTED_AI_SEVERITY_RANK[severity];
      const maxSevRank = UNEXPECTED_AI_SEVERITY_RANK[maxSeverity] || 3;
      if (!sevRank || sevRank > maxSevRank) {
        return {
          valid: false,
          errorReason: `Keparahan "${severity}" melebihi batas maksimum "${maxSeverity}".`,
        };
      }
      if (tasks.length < 1 || tasks.length > maxTaskSlots) {
        return {
          valid: false,
          errorReason: `Jumlah tugas harus antara 1 sampai ${maxTaskSlots}.`,
        };
      }

      const unsafeFields = [title, story, reason, ...tasks.map((t: any) => String(t?.instructionText || ''))];
      for (const f of unsafeFields) {
        const hit = containsUnsafeUnexpectedContent(f);
        if (hit) {
          return {
            valid: false,
            errorReason: `Konten melanggar aturan keamanan ("${hit}").`,
          };
        }
      }

      const validatedTasks: any[] = [];
      for (const t of tasks) {
        const actionId = String(t?.actionId ?? '').trim();
        const catItem = catalogById.get(actionId);
        if (!catItem) {
          return {
            valid: false,
            errorReason: `actionId "${actionId}" tidak ada di katalog aktif.`,
          };
        }

        const needsPlayer = [
          'SELL_PLAYER',
          'LOAN_OUT_PLAYER',
          'ADJUST_PLAYER_CONTRACT',
          'MUST_PLAY_PLAYER',
          'BENCH_PLAYER',
          'ADJUST_INJURY_DURATION',
          'ADJUST_PLAYER_ATTRIBUTE_OR_POTENTIAL',
          'PLAYER_UNAVAILABLE_DAYS',
        ].includes(catItem.actionType);
        if (needsPlayer && !hasAnyPlayer) {
          return {
            valid: false,
            errorReason: `Aksi "${actionId}" memerlukan target pemain tetapi skuad kosong.`,
          };
        }

        let dir = String(t?.direction ?? 'NONE').trim().toUpperCase();
        if (catItem.direction === 'UP' || catItem.direction === 'DOWN' || catItem.direction === 'NONE') {
          dir = catItem.direction;
        } else if (catItem.direction === 'BOTH' && dir !== 'UP' && dir !== 'DOWN') {
          return {
            valid: false,
            errorReason: `Arah tugas untuk "${actionId}" harus UP atau DOWN.`,
          };
        }

        const rawPrimary = Number(t?.primaryValue);
        if (!Number.isFinite(rawPrimary)) {
          return { valid: false, errorReason: `primaryValue tidak valid pada "${actionId}".` };
        }
        let primaryValue = Math.round(rawPrimary);
        if (
          rolledInjury &&
          (catItem.actionType === 'ADJUST_INJURY_DURATION' ||
            catItem.actionType === 'PLAYER_UNAVAILABLE_DAYS')
        ) {
          primaryValue = rolledInjury.newDurationDays;
        } else if (primaryValue < catItem.minValue || primaryValue > catItem.maxValue) {
          return {
            valid: false,
            errorReason: `primaryValue (${primaryValue}) pada "${actionId}" di luar rentang ${catItem.minValue}..${catItem.maxValue}.`,
          };
        }

        let secondaryValue: number | null = null;
        if (catItem.secondaryMinValue !== null && catItem.secondaryMaxValue !== null) {
          const rawSec = Number(t?.secondaryValue);
          if (!Number.isFinite(rawSec)) {
            return {
              valid: false,
              errorReason: `secondaryValue wajib diisi untuk "${actionId}".`,
            };
          }
          secondaryValue = Math.round(rawSec);
          if (
            secondaryValue < catItem.secondaryMinValue ||
            secondaryValue > catItem.secondaryMaxValue
          ) {
            return {
              valid: false,
              errorReason: `secondaryValue (${secondaryValue}) pada "${actionId}" di luar rentang ${catItem.secondaryMinValue}..${catItem.secondaryMaxValue}.`,
            };
          }
        }

        let optionStr = String(t?.option ?? '').trim();
        if (catItem.options && catItem.options.length > 0) {
          const matchedOpt = catItem.options.find(
            (o: string) => o.toLowerCase() === optionStr.toLowerCase()
          );
          if (!matchedOpt) {
            optionStr = catItem.options[0];
          } else {
            optionStr = matchedOpt;
          }
        } else {
          optionStr = '';
        }

        const instructionText = String(t?.instructionText ?? '').trim();
        if (!instructionText || instructionText.length > 260) {
          return { valid: false, errorReason: `instructionText kosong atau terlalu panjang.` };
        }

        validatedTasks.push({
          actionId: catItem.id,
          actionType: catItem.actionType,
          direction: dir,
          primaryValue,
          secondaryValue,
          option: optionStr,
          instructionText,
        });
      }

      return {
        valid: true,
        data: {
          title,
          story,
          category,
          severity,
          reason,
          tasks: validatedTasks,
          missReasonSummary: String(parsed.missReasonSummary ?? '').trim().slice(0, 180),
          completeRewardSummary: String(parsed.completeRewardSummary ?? '').trim().slice(0, 180),
        },
      };
    };

    let attemptPrompt = basePrompt;
    let lastValidationError = '';
    let modelUsed = '';

    for (let vTry = 0; vTry < 2; vTry++) {
      const geminiRes = await callUnexpectedGeminiResilient({
        systemInstruction,
        prompt: attemptPrompt,
        responseSchema,
      });
      modelUsed = geminiRes.modelUsed;
      const check = validateAiOutput(geminiRes.rawText);
      if (check.valid && check.data) {
        return res.json({
          success: true,
          modelUsed,
          retries: vTry,
          event: check.data,
        });
      }
      lastValidationError = check.errorReason || 'Validasi gagal.';
      attemptPrompt = `${basePrompt}\n\nPERBAIKAN WAJIB (percobaan sebelumnya ditolak karena: ${lastValidationError}). Pastikan mematuhi batas kata (<=90 kata), kategori "${rolledCategory}", keparahan <= "${maxSeverity}", keamanan konten, dan rentang nilai katalog aksi.`;
    }

    return res.json({
      success: false,
      fallbackRequired: true,
      modelUsed,
      reason: lastValidationError || 'Output AI tidak memenuhi validasi.',
    });
  } catch (error: any) {
    console.error('Error generating AI unexpected event:', error);
    return res.json({
      success: false,
      fallbackRequired: true,
      reason: error?.message || 'Layanan AI gagal atau timeout, beralih ke templat lokal.',
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
