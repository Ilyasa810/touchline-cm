import {
  collection as fbCollection,
  doc as fbDoc,
  getDocs as fbGetDocs,
  getDoc as fbGetDoc,
  setDoc as fbSetDoc,
  updateDoc as fbUpdateDoc,
  deleteDoc as fbDeleteDoc,
  query as fbQuery,
  where as fbWhere,
  orderBy as fbOrderBy,
  limit as fbLimit,
  writeBatch as fbWriteBatch,
} from 'firebase/firestore';

const GUEST_FLAG_KEY = 'eafc_guest_mode';
const GUEST_DATA_KEY = 'eafc_guest_firestore_v1';

export function isGuestModeActive(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(GUEST_FLAG_KEY) === '1';
  } catch {
    return false;
  }
}

type StoreMap = Record<string, Record<string, unknown>>;

function readStore(): StoreMap {
  try {
    const raw = window.localStorage.getItem(GUEST_DATA_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as StoreMap;
  } catch {
    return {};
  }
}

function writeStore(store: StoreMap): void {
  try {
    window.localStorage.setItem(GUEST_DATA_KEY, JSON.stringify(store));
  } catch {
    // Ignore quota/storage errors
  }
}

function genId(): string {
  return `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

interface LocalDocRef {
  __localDoc: true;
  path: string;
  id: string;
}

interface LocalColRef {
  __localCol: true;
  path: string;
}

type WhereConstraint = { type: 'where'; field: string; op: string; value: unknown };
type OrderByConstraint = { type: 'orderBy'; field: string; dir: 'asc' | 'desc' };
type LimitConstraint = { type: 'limit'; count: number };
type LocalConstraint = WhereConstraint | OrderByConstraint | LimitConstraint;

interface LocalQuery {
  __localQuery: true;
  path: string;
  constraints: LocalConstraint[];
}

export function doc(dbOrCol: unknown, ...pathSegments: string[]): any {
  if (!isGuestModeActive()) {
    return (fbDoc as (...args: unknown[]) => unknown)(dbOrCol, ...pathSegments);
  }
  const base =
    dbOrCol && typeof dbOrCol === 'object' && '__localCol' in dbOrCol
      ? (dbOrCol as LocalColRef).path
      : '';
  const segments = pathSegments.length > 0 ? pathSegments : [genId()];
  const fullPath = [base, ...segments].filter(Boolean).join('/');
  const parts = fullPath.split('/');
  return {
    __localDoc: true,
    path: fullPath,
    id: parts[parts.length - 1] || genId(),
  } satisfies LocalDocRef;
}

export function collection(db: unknown, ...pathSegments: string[]): any {
  if (!isGuestModeActive()) {
    return (fbCollection as (...args: unknown[]) => unknown)(db, ...pathSegments);
  }
  return {
    __localCol: true,
    path: pathSegments.filter(Boolean).join('/'),
  } satisfies LocalColRef;
}

export function where(field: string, op: string, value: unknown): any {
  if (!isGuestModeActive()) {
    return (fbWhere as (...args: unknown[]) => unknown)(field, op, value);
  }
  return { type: 'where', field, op, value } satisfies WhereConstraint;
}

export function orderBy(field: string, dir: 'asc' | 'desc' = 'asc'): any {
  if (!isGuestModeActive()) {
    return (fbOrderBy as (...args: unknown[]) => unknown)(field, dir);
  }
  return { type: 'orderBy', field, dir } satisfies OrderByConstraint;
}

export function limit(count: number): any {
  if (!isGuestModeActive()) {
    return (fbLimit as (...args: unknown[]) => unknown)(count);
  }
  return { type: 'limit', count } satisfies LimitConstraint;
}

export function query(target: unknown, ...constraints: unknown[]): any {
  if (!isGuestModeActive()) {
    return (fbQuery as (...args: unknown[]) => unknown)(target, ...constraints);
  }
  const basePath =
    target && typeof target === 'object' && 'path' in target
      ? (target as { path: string }).path
      : '';
  const prevConstraints =
    target && typeof target === 'object' && 'constraints' in target
      ? (target as LocalQuery).constraints
      : [];
  return {
    __localQuery: true,
    path: basePath,
    constraints: [...prevConstraints, ...(constraints as LocalConstraint[])],
  } satisfies LocalQuery;
}

export async function getDoc(ref: any): Promise<any> {
  if (!isGuestModeActive() || !ref?.__localDoc) {
    return fbGetDoc(ref);
  }
  const store = readStore();
  const data = store[ref.path];
  return {
    id: ref.id,
    exists: () => data !== undefined,
    data: () => data,
  };
}

function matchesWhere(docData: Record<string, unknown>, c: WhereConstraint): boolean {
  const val = docData[c.field];
  switch (c.op) {
    case '==':
      return val === c.value;
    case '!=':
      return val !== c.value;
    case 'in':
      return Array.isArray(c.value) && c.value.includes(val);
    case 'array-contains':
      return Array.isArray(val) && val.includes(c.value);
    default:
      return true;
  }
}

export async function getDocs(q: any): Promise<{
  docs: Array<{ id: string; ref: any; exists: () => boolean; data: () => any }>;
  empty: boolean;
  size: number;
  forEach: (cb: (d: { id: string; ref: any; exists: () => boolean; data: () => any }) => void) => void;
}> {
  if (!isGuestModeActive() || (!q?.__localCol && !q?.__localQuery)) {
    return fbGetDocs(q);
  }
  const store = readStore();
  const colPath: string = q.path || '';
  const prefix = colPath ? `${colPath}/` : '';
  const constraints: LocalConstraint[] = q.constraints || [];

  let entries = Object.entries(store)
    .filter(([path]) => {
      if (!path.startsWith(prefix)) return false;
      const rest = path.slice(prefix.length);
      return rest.length > 0 && !rest.includes('/');
    })
    .map(([path, data]) => {
      const id = path.slice(prefix.length);
      return { id, path, data };
    });

  for (const c of constraints) {
    if (c.type === 'where') {
      entries = entries.filter((e) => matchesWhere(e.data, c));
    }
  }

  for (const c of constraints) {
    if (c.type === 'orderBy') {
      entries.sort((a, b) => {
        const av = a.data[c.field] as string | number | undefined;
        const bv = b.data[c.field] as string | number | undefined;
        if (av === bv) return 0;
        if (av === undefined) return 1;
        if (bv === undefined) return -1;
        const cmp = av < bv ? -1 : 1;
        return c.dir === 'desc' ? -cmp : cmp;
      });
    }
  }

  for (const c of constraints) {
    if (c.type === 'limit') {
      entries = entries.slice(0, c.count);
    }
  }

  const docs = entries.map((e) => ({
    id: e.id,
    ref: { __localDoc: true as const, path: e.path, id: e.id },
    exists: () => true,
    data: () => e.data,
  }));

  return {
    docs,
    empty: docs.length === 0,
    size: docs.length,
    forEach: (cb: (d: (typeof docs)[number]) => void) => docs.forEach(cb),
  };
}

export async function setDoc(ref: any, data: any, options?: { merge?: boolean }): Promise<void> {
  if (!isGuestModeActive() || !ref?.__localDoc) {
    return fbSetDoc(ref, data, options as any);
  }
  const store = readStore();
  if (options?.merge && store[ref.path]) {
    store[ref.path] = { ...store[ref.path], ...data };
  } else {
    store[ref.path] = { ...data };
  }
  writeStore(store);
}

export async function updateDoc(ref: any, data: any): Promise<void> {
  if (!isGuestModeActive() || !ref?.__localDoc) {
    return fbUpdateDoc(ref, data as any);
  }
  const store = readStore();
  store[ref.path] = { ...(store[ref.path] || {}), ...data };
  writeStore(store);
}

export async function deleteDoc(ref: any): Promise<void> {
  if (!isGuestModeActive() || !ref?.__localDoc) {
    return fbDeleteDoc(ref);
  }
  const store = readStore();
  delete store[ref.path];
  writeStore(store);
}

export function writeBatch(db: unknown): any {
  if (!isGuestModeActive()) {
    return fbWriteBatch(db as any);
  }
  const ops: Array<() => void> = [];
  return {
    set(ref: LocalDocRef, data: Record<string, unknown>, options?: { merge?: boolean }) {
      ops.push(() => {
        const store = readStore();
        store[ref.path] =
          options?.merge && store[ref.path] ? { ...store[ref.path], ...data } : { ...data };
        writeStore(store);
      });
    },
    update(ref: LocalDocRef, data: Record<string, unknown>) {
      ops.push(() => {
        const store = readStore();
        store[ref.path] = { ...(store[ref.path] || {}), ...data };
        writeStore(store);
      });
    },
    delete(ref: LocalDocRef) {
      ops.push(() => {
        const store = readStore();
        delete store[ref.path];
        writeStore(store);
      });
    },
    async commit() {
      for (const op of ops) op();
    },
  };
}
