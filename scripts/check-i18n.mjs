import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ID_FILE = path.join(ROOT, 'src', 'i18n', 'id.ts');
const EN_FILE = path.join(ROOT, 'src', 'i18n', 'en.ts');

function extractKeys(filePath) {
  const src = fs.readFileSync(filePath, 'utf8');
  const keys = new Set();
  const stack = [];
  for (const rawLine of src.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('//')) continue;
    const openMatch = line.match(/^([a-zA-Z0-9_]+)\s*:\s*\{/);
    if (openMatch) {
      stack.push(openMatch[1]);
      continue;
    }
    if (line.startsWith('}')) {
      stack.pop();
      continue;
    }
    const keyMatch = line.match(/^([a-zA-Z0-9_]+)\s*:\s*['"`]/);
    if (keyMatch) {
      keys.add([...stack, keyMatch[1]].join('.'));
    }
  }
  return keys;
}

const idKeys = extractKeys(ID_FILE);
const enKeys = extractKeys(EN_FILE);

const missingInEn = [...idKeys].filter((k) => !enKeys.has(k));
const missingInId = [...enKeys].filter((k) => !idKeys.has(k));

console.log(`Keys in id.ts: ${idKeys.size}, en.ts: ${enKeys.size}`);
if (missingInEn.length) console.log('Missing in en.ts:', missingInEn);
if (missingInId.length) console.log('Missing in id.ts:', missingInId);

const ID_WORDS_RE =
  /\b(Simpan|Batal|Tutup|Hapus|Ubah|Tambah|Cari|Memuat|Memproses|Aktif|Nonaktif|Semua|Buka|Tinjau|Hari ini|Kembali|Konfirmasi|Masuk|Daftar|Kata sandi|Email|Beranda|Halaman Skuad|Registrasi Liga|Kotak Masuk|Kejadian Tak Terduga|Linimasa|Klub Afiliasi|Objektif|Profil Klub|Ciutkan menu|Akun|Pengaturan|Kelola Save|Buat Save|Musim Baru|Ringkasan|Aksi Cepat|Perlu perhatian|Tidak ada|Belum ada|Gagal|Berhasil|Silakan|Periksa|Tunggu|Pemain|Musim|Tanggal|Jadwal|Cedera|Latihan|Keuangan|Aturan)\b/i;

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'i18n' || entry.name === 'node_modules') continue;
      walk(full, out);
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const args = process.argv.slice(2);
const files =
  args.length > 0
    ? args.map((a) => (path.isAbsolute(a) ? a : path.join(ROOT, a)))
    : walk(path.join(ROOT, 'src'));
let totalFindings = 0;

for (const file of files) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const hits = [];
  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('*')) return;
    if (ID_WORDS_RE.test(trimmed)) {
      hits.push({ line: idx + 1, text: trimmed.slice(0, 100) });
    }
  });
  if (hits.length > 0) {
    totalFindings += hits.length;
    console.log(`\n${path.relative(ROOT, file)} (${hits.length})`);
    for (const h of hits.slice(0, 5)) {
      console.log(`  L${h.line}: ${h.text}`);
    }
    if (hits.length > 5) {
      console.log(`  ... and ${hits.length - 5} more`);
    }
  }
}

console.log(`\nTotal findings: ${totalFindings}`);
process.exit(missingInEn.length || missingInId.length ? 1 : 0);
