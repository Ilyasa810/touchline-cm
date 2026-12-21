const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/svg+xml',
  'image/webp',
]);

const MAX_INPUT_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_OUTPUT_BYTES = 60 * 1024; // 60 KB
const MAX_DIMENSION = 192;

function toHex(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0');
}

export function getContrastTextColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#ffffff';
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const L = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return L > 0.42 ? '#0f172a' : '#ffffff';
}

export async function processLogoFile(
  file: File,
  t?: (key: string, params?: Record<string, string | number>) => string
): Promise<string> {
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error(
      t ? t('logo.errors.format') : 'Format file harus PNG, JPG, SVG, atau WebP.'
    );
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error(t ? t('logo.errors.size') : 'Ukuran file maksimal 2 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(t ? t('logo.errors.read') : 'Gagal membaca gambar logo.'));
      el.src = objectUrl;
    });

    const w = img.naturalWidth || MAX_DIMENSION;
    const h = img.naturalHeight || MAX_DIMENSION;
    const scale = Math.min(1, MAX_DIMENSION / Math.max(w, h));
    const targetW = Math.max(1, Math.round(w * scale));
    const targetH = Math.max(1, Math.round(h * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error(t ? t('logo.errors.canvas') : 'Canvas tidak didukung di browser ini.');

    ctx.drawImage(img, 0, 0, targetW, targetH);

    let dataUrl = canvas.toDataURL('image/webp', 0.86);
    if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > MAX_OUTPUT_BYTES * 1.37) {
      dataUrl = canvas.toDataURL('image/png');
    }
    if (dataUrl.length > MAX_OUTPUT_BYTES * 1.37) {
      dataUrl = canvas.toDataURL('image/webp', 0.65);
    }
    if (dataUrl.length > MAX_OUTPUT_BYTES * 1.37) {
      throw new Error(
        t
          ? t('logo.errors.tooLarge')
          : 'Hasil kompresi logo masih melebihi 60 KB. Gunakan gambar yang lebih sederhana.'
      );
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function extractDominantColorsFromLogo(
  dataUrl: string,
  t?: (key: string, params?: Record<string, string | number>) => string
): Promise<{ primary: string; secondary: string }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () =>
      reject(new Error(t ? t('logo.errors.colorLoad') : 'Gagal memuat logo untuk ekstraksi warna.'));
    el.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { primary: '#10b981', secondary: '#0ea5e9' };

  ctx.drawImage(img, 0, 0, 32, 32);
  const { data } = ctx.getImageData(0, 0, 32, 32);

  const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 128) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    // Skip near-white, near-black, or pure gray
    if (max - min < 22 || max < 30 || min > 230) continue;

    const key = `${Math.round(r / 32)}-${Math.round(g / 32)}-${Math.round(b / 32)}`;
    const prev = buckets.get(key);
    if (prev) {
      prev.count += 1;
      prev.r += r;
      prev.g += g;
      prev.b += b;
    } else {
      buckets.set(key, { count: 1, r, g, b });
    }
  }

  const sorted = [...buckets.values()].sort((a, b) => b.count - a.count);
  if (sorted.length === 0) {
    return { primary: '#10b981', secondary: '#0ea5e9' };
  }
  const p = sorted[0];
  const primary = `#${toHex(p.r / p.count)}${toHex(p.g / p.count)}${toHex(p.b / p.count)}`;
  const s = sorted[1] || sorted[0];
  const secondary = `#${toHex(s.r / s.count)}${toHex(s.g / s.count)}${toHex(s.b / s.count)}`;
  return { primary, secondary };
}
