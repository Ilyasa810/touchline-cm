// Cloudflare Worker: menyajikan situs (dist) dan endpoint AI /api/klub/ai-draft.

interface Env {
  GEMINI_API_KEY?: string;
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const MODEL = 'gemini-3.8-flash';
const TIMEOUT_MS = 20000;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });

  // Kunci web Firebase (publik, sama dengan firebase-applet-config.json)
const FIREBASE_API_KEY = 'AIzaSyCEN44oVDcBnpDRq-WpooqGa06N2mfvpDU';

async function isLoggedIn(request: Request): Promise<boolean> {
  const header = request.headers.get('Authorization') || '';
  if (!header.startsWith('Bearer ')) return false;

  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: header.slice(7) }),
    }
  );
  if (!res.ok) return false;

  const data: any = await res.json();
  return Boolean(data?.users?.[0]?.email); // akun tamu tanpa email ditolak
}

async function handleAiDraft(request: Request, env: Env): Promise<Response> {
  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Permintaan tidak valid.' }, 400);
  }

  const { clubName, league } = body || {};
  if (!clubName || typeof clubName !== 'string') {
    return json({ error: 'Nama klub harus disertakan.' }, 400);
  }
  if (clubName.length > 120 || (typeof league === 'string' && league.length > 120)) {
    return json({ error: 'Nama klub atau liga terlalu panjang.' }, 400);
  }
  if (!env.GEMINI_API_KEY) {
    return json({ error: 'GEMINI_API_KEY belum dikonfigurasi di server.' }, 500);
  }

  const leagueText = typeof league === 'string' ? league : '';

  const prompt = `Anda adalah seorang sejarawan dan ahli statistik sepak bola profesional.
Tugas Anda adalah menyusun profil draf sejarah dan prestasi klub sepak bola berikut dalam bahasa Indonesia secara ringkas dan cepat:
Nama Klub: "${clubName}"
Liga: "${leagueText}"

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
   - liga: "${leagueText}"
   - tahunBerdiri: number atau string (contoh: 1880)
   - kota: string (kota asal klub)
   - stadion: string (nama stadion kandang)
   - julukan: string (julukan klub, misal "The Citizens")
   - sumber: string (contoh: "Draf disusun oleh AI Gemini berdasarkan arsip publik sejarah klub dan liga.")

Format output HARUS berupa JSON valid tanpa teks tambahan.`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
                    generationConfig: {
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: 'low' },
          },
        }),
        signal: controller.signal,
      }
    );

    if (!res.ok) {
      if (res.status === 429) {
        return json({ error: 'Kuota Gemini sedang penuh. Coba lagi beberapa saat.' }, 429);
      }
      if (res.status >= 500) {
        return json({ error: 'Layanan Gemini sedang sibuk. Coba lagi.' }, 503);
      }
      return json({ error: 'Permintaan ke Gemini ditolak.' }, 502);
    }

    const data: any = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const rawText = parts.map((p: any) => p?.text || '').join('') || '{}';
    const cleaned = rawText.replace(/^```json\s*|^```\s*|```\s*$/g, '').trim();

    let draft: unknown;
    try {
      draft = JSON.parse(cleaned);
    } catch {
      return json({ error: 'Respons AI tidak valid. Coba lagi.' }, 502);
    }

    return json({ success: true, draft });
  } catch (error: any) {
    if (error?.name === 'AbortError') {
      return json(
        { error: 'Batas waktu 45 detik per panggilan ke Gemini terlampaui (timeout 503).' },
        503
      );
    }
    return json({ error: 'Gagal membuat draf AI. Coba lagi.' }, 500);
  } finally {
    clearTimeout(timer);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/klub/ai-draft') {
      if (request.method !== 'POST') {
        return json({ error: 'Metode tidak didukung.' }, 405);
      }
            if (!(await isLoggedIn(request))) {
        return json({ error: 'Silakan masuk terlebih dahulu.' }, 401);
      } 
      return handleAiDraft(request, env);
    }

    if (url.pathname.startsWith('/api/')) {
      return json({ error: 'Tidak ditemukan.' }, 404);
    }

    return env.ASSETS.fetch(request);
  },
};