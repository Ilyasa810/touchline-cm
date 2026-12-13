import { UnexpectedInjuryCatalogItem } from '../types';

const IRREGULAR_SINGULARS: Record<string, string> = {
  bruises: 'bruise',
  calves: 'calf',
  crutches: 'crutch',
  stretches: 'stretch',
  scratches: 'scratch',
  dislocations: 'dislocation',
  fractures: 'fracture',
  sprains: 'sprain',
  strains: 'strain',
  tears: 'tear',
  spasms: 'spasm',
  contusions: 'contusion',
  concussions: 'concussion',
  lacerations: 'laceration',
  abrasions: 'abrasion',
  blisters: 'blister',
  cramps: 'cramp',
  knocks: 'knock',
  toes: 'toe',
  ankles: 'ankle',
  knees: 'knee',
  shoulders: 'shoulder',
  hips: 'hip',
  hamstrings: 'hamstring',
  groins: 'groin',
  quads: 'quad',
  ribs: 'rib',
  fingers: 'finger',
  wrists: 'wrist',
  elbows: 'elbow',
  muscles: 'muscle',
  ligaments: 'ligament',
  tendons: 'tendon',
  bones: 'bone',
  joints: 'joint',
  feet: 'foot',
  injuries: 'injury',
};

const KEEP_TRAILING_S_WORDS = new Set([
  'achilles',
  'meniscus',
  'pelvis',
  'bursitis',
  'tendinitis',
  'tendonitis',
  'fasciitis',
  'arthritis',
  'capsulitis',
  'chondritis',
  'myositis',
  'osteitis',
  'synovitis',
  'periostitis',
  'spondylosis',
  'spondylolysis',
  'fibrosis',
  'thrombosis',
  'necrosis',
  'stenosis',
  'sepsis',
  'sciatica',
  'abscess',
  'stress',
  'illness',
  'soreness',
  'stiffness',
  'tightness',
  'weakness',
  'numbness',
  'bruise',
  'quadriceps',
  'triceps',
  'biceps',
  'gastrocnemius',
  'rectus',
  'femoris',
  'vastus',
  'medialis',
  'lateralis',
  'gluteus',
  'maximus',
  'medius',
  'piriformis',
  'iliopsoas',
  'psoas',
  'deltoid',
  'radius',
  'humerus',
  'clavicle',
  'tarsus',
  'metatarsus',
  'hallux',
  'pollex',
]);

function singularizeToken(token: string): string {
  if (!token || token.length < 3) return token;

  // Bentuk ulang kata bahasa Indonesia, mis. memar-memar -> memar
  if (token.includes('-')) {
    const parts = token.split('-').filter(Boolean);
    if (parts.length === 2 && parts[0] === parts[1]) {
      return singularizeToken(parts[0]);
    }
    return parts.map(singularizeToken).join('-');
  }

  if (IRREGULAR_SINGULARS[token]) {
    return IRREGULAR_SINGULARS[token];
  }
  if (KEEP_TRAILING_S_WORDS.has(token)) {
    return token;
  }

  // -ies -> -y (mis. injuries -> injury)
  if (token.length >= 5 && token.endsWith('ies')) {
    return `${token.slice(0, -3)}y`;
  }
  // -ves -> -f (mis. calves -> calf)
  if (token.length >= 5 && token.endsWith('ves')) {
    return `${token.slice(0, -3)}f`;
  }
  // -shes / -ches / -xes -> drop -es
  if (
    token.length >= 5 &&
    (token.endsWith('shes') || token.endsWith('ches') || token.endsWith('xes'))
  ) {
    return token.slice(0, -2);
  }
  // Regular plural -s (hindari -ss, -us, -is, -as)
  if (
    token.length >= 4 &&
    token.endsWith('s') &&
    !token.endsWith('ss') &&
    !token.endsWith('us') &&
    !token.endsWith('is') &&
    !token.endsWith('as') &&
    !token.endsWith('os')
  ) {
    return token.slice(0, -1);
  }

  return token;
}

/**
 * Merapikan nama cedera: huruf kecil, hapus spasi berlebih, samakan spasi garis miring,
 * dan samakan bentuk jamak menjadi tunggal agar pencocokan katalog konsisten.
 */
export function normalizeInjuryCatalogName(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[.,;:!?()[\]{}'"]+/g, ' ')
    .replace(/\s*\/\s*/g, ' / ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  const tokens = cleaned.split(' ').map((tok) => {
    if (tok === '/') return '/';
    return singularizeToken(tok);
  });

  return tokens.join(' ').replace(/\s*\/\s*/g, ' / ').replace(/\s+/g, ' ').trim();
}

export function formatInjuryDisplayTitle(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\s*\/\s*/g, ' / ')
    .replace(/\s+/g, ' ');
}

export function getCatalogItemNormalizedKeys(item: UnexpectedInjuryCatalogItem): string[] {
  const keys = new Set<string>();
  const addVariants = (text?: string) => {
    const norm = normalizeInjuryCatalogName(text || '');
    if (!norm) return;
    keys.add(norm);
    if (norm.includes(' / ')) {
      for (const seg of norm.split(' / ')) {
        const s = seg.trim();
        if (s.length >= 3) keys.add(s);
      }
    }
  };

  addVariants(item.nameEn);
  addVariants(item.nameId);
  if (Array.isArray(item.mergedAliases)) {
    for (const alias of item.mergedAliases) {
      addVariants(alias);
    }
  }
  return Array.from(keys);
}

/**
 * Mencocokkan nama cedera dengan item di katalog cedera berdasarkan nama EN,
 * padanan Indonesia, alias hasil penggabungan, maupun segmen garis miring.
 */
export function findMatchingCatalogInjuryItem(
  rawName: string,
  catalog: UnexpectedInjuryCatalogItem[]
): UnexpectedInjuryCatalogItem | null {
  const targetNorm = normalizeInjuryCatalogName(rawName);
  if (!targetNorm || !Array.isArray(catalog) || catalog.length === 0) return null;

  const targetSegments = targetNorm.includes(' / ')
    ? targetNorm
        .split(' / ')
        .map((s) => s.trim())
        .filter((s) => s.length >= 3)
    : [];

  // Prioritas 1: kecocokan persis (seluruh string ternormalisasi)
  for (const item of catalog) {
    const fullEn = normalizeInjuryCatalogName(item.nameEn);
    const fullId = normalizeInjuryCatalogName(item.nameId);
    const fullAliases = (item.mergedAliases || []).map((a) =>
      normalizeInjuryCatalogName(a)
    );
    if (
      targetNorm === fullEn ||
      (fullId && targetNorm === fullId) ||
      fullAliases.includes(targetNorm)
    ) {
      return item;
    }
  }

  // Prioritas 2: kecocokan segmen (mis. "bruise" cocok dengan "Bruise / knock")
  for (const item of catalog) {
    const keys = getCatalogItemNormalizedKeys(item);
    if (keys.includes(targetNorm)) {
      return item;
    }
    if (targetSegments.some((seg) => keys.includes(seg))) {
      return item;
    }
  }

  return null;
}

export function getCatalogItemSelectionWeight(item: UnexpectedInjuryCatalogItem): number {
  const baseWeight = Number.isFinite(Number(item.baseWeight))
    ? Math.max(0, Number(item.baseWeight))
    : 1;
  const observedCount = Number.isFinite(Number(item.observedCount))
    ? Math.max(0, Math.round(Number(item.observedCount)))
    : 0;
  return baseWeight + observedCount;
}

/**
 * Memilih 1 cedera secara tertimbang menggunakan (bobot dasar + jumlah teramati).
 * Jika semua bobot bernilai 0, jatuh kembali ke pemilihan seragam acak.
 */
export function pickWeightedCatalogInjury(
  items: UnexpectedInjuryCatalogItem[]
): UnexpectedInjuryCatalogItem {
  if (items.length <= 1) return items[0];

  const weights = items.map((item) => getCatalogItemSelectionWeight(item));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  if (totalWeight <= 0) {
    return items[Math.floor(Math.random() * items.length)];
  }

  let roll = Math.random() * totalWeight;
  for (let i = 0; i < items.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return items[i];
  }
  return items[items.length - 1];
}
