import { stripHtmlToPlainText } from './documentAttachmentParser';

export type RbacPermAction = 'read' | 'create' | 'update' | 'delete' | 'approve';

export interface RbacRoleDef {
  id: string;
  name: string;
  summary: string;
}

export interface RbacResourceRow {
  id: string;
  name: string;
  perms: Record<string, Record<RbacPermAction, boolean>>;
}

export interface RbacAuthPolicyFlags {
  allowGuestBrowse: boolean;
  socialLogin: boolean;
  emailAuth: boolean;
  adminTwoFactor: boolean;
}

export interface RbacDomainPreset {
  id: string;
  label: string;
  description?: string;
  isCustom?: boolean;
  createdAt?: string;
  defaultAuthFlags?: RbacAuthPolicyFlags;
  roles: RbacRoleDef[];
  resources: RbacResourceRow[];
}

const IDB_NAME = 'goguma_local_workspace_db';
const IDB_VERSION = 1;
const STORE_NAME = 'custom_rbac_presets';
const MIRROR_STORAGE_KEY = 'goguma_rbac_custom_presets_v1';

export function emptyRbacActionSet(): Record<RbacPermAction, boolean> {
  return { read: false, create: false, update: false, delete: false, approve: false };
}

export function fullRbacActionSet(): Record<RbacPermAction, boolean> {
  return { read: true, create: true, update: true, delete: true, approve: true };
}

function sanitizePresets(raw: unknown): RbacDomainPreset[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is RbacDomainPreset => Boolean(item && typeof item === 'object' && typeof (item as RbacDomainPreset).id === 'string' && typeof (item as RbacDomainPreset).label === 'string'))
    .map((item) => ({
      ...item,
      isCustom: true,
      roles: Array.isArray(item.roles) ? item.roles : [],
      resources: Array.isArray(item.resources) ? item.resources : [],
    }))
    .filter((item) => item.roles.length > 0);
}

function readMirrorSync(): RbacDomainPreset[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(MIRROR_STORAGE_KEY);
    if (!raw) return [];
    return sanitizePresets(JSON.parse(raw));
  } catch {
    return [];
  }
}

function writeMirrorSync(presets: RbacDomainPreset[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(MIRROR_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // ignore storage quota errors cleanly
  }
}

function openPresetsDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(IDB_NAME, IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function loadCustomRbacPresetsSync(): RbacDomainPreset[] {
  return readMirrorSync();
}

export async function loadCustomRbacPresets(): Promise<RbacDomainPreset[]> {
  const mirror = readMirrorSync();
  const db = await openPresetsDb();
  if (!db) return mirror;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = sanitizePresets(req.result);
        if (rows.length === 0 && mirror.length > 0) {
          // Hydrate IndexedDB from local mirror if IDB was empty
          const writeTx = db.transaction(STORE_NAME, 'readwrite');
          const writeStore = writeTx.objectStore(STORE_NAME);
          mirror.forEach((p) => writeStore.put(p));
          resolve(mirror);
          return;
        }
        rows.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
        writeMirrorSync(rows);
        resolve(rows);
      };
      req.onerror = () => resolve(mirror);
    } catch {
      resolve(mirror);
    }
  });
}

export async function saveCustomRbacPreset(preset: RbacDomainPreset): Promise<RbacDomainPreset[]> {
  const cleanPreset: RbacDomainPreset = {
    ...preset,
    isCustom: true,
    createdAt: preset.createdAt || new Date().toISOString(),
  };

  const current = readMirrorSync().filter((p) => p.id !== cleanPreset.id);
  const next = [...current, cleanPreset];
  writeMirrorSync(next);

  const db = await openPresetsDb();
  if (!db) return next;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(cleanPreset);
      tx.oncomplete = () => resolve(next);
      tx.onerror = () => resolve(next);
    } catch {
      resolve(next);
    }
  });
}

export async function deleteCustomRbacPreset(presetId: string): Promise<RbacDomainPreset[]> {
  const next = readMirrorSync().filter((p) => p.id !== presetId);
  writeMirrorSync(next);

  const db = await openPresetsDb();
  if (!db) return next;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(presetId);
      tx.oncomplete = () => resolve(next);
      tx.onerror = () => resolve(next);
    } catch {
      resolve(next);
    }
  });
}

export function splitDelimitedEntries(raw: string): string[] {
  const seen = new Set<string>();
  return raw
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter((s) => {
      if (!s || seen.has(s)) return false;
      seen.add(s);
      return true;
    });
}

export function buildCustomRbacPresetFromMatrix(params: {
  label: string;
  description?: string;
  roles: RbacRoleDef[];
  resources: RbacResourceRow[];
  defaultAuthFlags?: RbacAuthPolicyFlags;
}): RbacDomainPreset {
  const stamp = Date.now();
  const idMap = new Map<string, string>();
  const clonedRoles: RbacRoleDef[] = params.roles.map((r, idx) => {
    const newId = `custom_role_${stamp}_${idx}`;
    idMap.set(r.id, newId);
    return {
      id: newId,
      name: r.name.trim(),
      summary: r.summary.trim() || '사용자 정의 역할',
    };
  });

  const clonedResources: RbacResourceRow[] = params.resources.map((res, rIdx) => {
    const perms: Record<string, Record<RbacPermAction, boolean>> = {};
    params.roles.forEach((origRole) => {
      const targetId = idMap.get(origRole.id);
      if (!targetId) return;
      const origPerms = res.perms[origRole.id] || emptyRbacActionSet();
      perms[targetId] = { ...origPerms };
    });
    return {
      id: `custom_res_${stamp}_${rIdx}`,
      name: res.name.trim(),
      perms,
    };
  });

  return {
    id: `custom_preset_${stamp}`,
    label: params.label.trim(),
    description: params.description?.trim() || undefined,
    isCustom: true,
    createdAt: new Date().toISOString(),
    defaultAuthFlags: params.defaultAuthFlags,
    roles: clonedRoles,
    resources: clonedResources,
  };
}

export function buildCustomRbacPresetFromText(params: {
  label: string;
  rolesText: string;
  resourcesText: string;
  description?: string;
  defaultResourceFallbackLabel?: string;
}): RbacDomainPreset | null {
  const label = params.label.trim();
  const roleNames = splitDelimitedEntries(params.rolesText);
  if (!label || roleNames.length === 0) return null;

  const resourceNames = splitDelimitedEntries(params.resourcesText);
  const effectiveResources =
    resourceNames.length > 0
      ? resourceNames
      : [params.defaultResourceFallbackLabel || '핵심 서비스 기능'];

  const stamp = Date.now();
  const roles: RbacRoleDef[] = roleNames.map((name, idx) => ({
    id: `custom_role_${stamp}_${idx}`,
    name,
    summary:
      idx === 0 && roleNames.length > 2
        ? '기본 열람 및 이용자 역할'
        : idx === roleNames.length - 1
        ? '최고 운영 및 승인 관리자'
        : '사용자 정의 역할',
  }));

  const resources: RbacResourceRow[] = effectiveResources.map((resName, rIdx) => {
    const perms: Record<string, Record<RbacPermAction, boolean>> = {};
    roles.forEach((role, roleIdx) => {
      if (roleIdx === roles.length - 1) {
        perms[role.id] = fullRbacActionSet();
      } else if (roleIdx === 0 && roles.length >= 3) {
        perms[role.id] = { read: true, create: false, update: false, delete: false, approve: false };
      } else {
        perms[role.id] = { read: true, create: true, update: true, delete: false, approve: false };
      }
    });
    return {
      id: `custom_res_${stamp}_${rIdx}`,
      name: resName,
      perms,
    };
  });

  return {
    id: `custom_preset_${stamp}`,
    label,
    description: params.description?.trim() || undefined,
    isCustom: true,
    createdAt: new Date().toISOString(),
    defaultAuthFlags: {
      allowGuestBrowse: roles.length >= 3,
      socialLogin: true,
      emailAuth: true,
      adminTwoFactor: true,
    },
    roles,
    resources,
  };
}

export function parseRbacFromMarkdown(
  rawHtml: string
): { roles: RbacRoleDef[]; resources: RbacResourceRow[]; authFlags: RbacAuthPolicyFlags } | null {
  const plain = stripHtmlToPlainText(rawHtml);
  if (!plain) return null;

  const summaryByName: Record<string, string> = {};
  const bulletRoles: RbacRoleDef[] = [];
  const bulletRegex = /^-\s*\*{0,2}([^:\n*]+)\*{0,2}:\s*(.+)$/gm;
  let bMatch: RegExpExecArray | null;
  while ((bMatch = bulletRegex.exec(plain)) !== null) {
    const rName = bMatch[1].trim();
    const rSummary = bMatch[2].trim();
    if (!rName) continue;
    summaryByName[rName] = rSummary;
    bulletRoles.push({
      id: `role_hyd_${bulletRoles.length}`,
      name: rName,
      summary: rSummary,
    });
  }

  const authFlags: RbacAuthPolicyFlags = {
    allowGuestBrowse: /allowGuestBrowse|비회원 열람 허용|Guest browse|未ログイン閲覧|Izinkan tamu/i.test(plain),
    socialLogin: /socialLogin|소셜 로그인|Social Login|ソーシャルログイン|Login Sosial/i.test(plain),
    emailAuth: /emailAuth|이메일 인증|Email Auth|メール認証|Autentikasi Email/i.test(plain),
    adminTwoFactor: /adminTwoFactor|2단계 인증|2FA|2段階認証/i.test(plain),
  };

  const tableLines = plain
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('|') && l.endsWith('|'));

  if (tableLines.length >= 3) {
    const headerCells = tableLines[0]
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());

    if (headerCells.length >= 2) {
      const roleNames = headerCells.slice(1);
      const parsedRoles: RbacRoleDef[] = roleNames.map((name, idx) => ({
        id: `role_hyd_${idx}`,
        name,
        summary: summaryByName[name] || '',
      }));

      const parsedResources: RbacResourceRow[] = [];
      for (let i = 2; i < tableLines.length; i++) {
        const cells = tableLines[i]
          .split('|')
          .slice(1, -1)
          .map((c) => c.trim());
        if (cells.length < 2) continue;
        const resName = cells[0];
        if (!resName || /^[-:]+$/.test(resName)) continue;

        const perms: Record<string, Record<RbacPermAction, boolean>> = {};
        parsedRoles.forEach((role, rIdx) => {
          const cellVal = (cells[rIdx + 1] || '').toUpperCase();
          perms[role.id] = {
            read: cellVal.includes('R') || cellVal.includes('조회') || cellVal.includes('ALL'),
            create: cellVal.includes('C') || cellVal.includes('생성') || cellVal.includes('등록') || cellVal.includes('ALL'),
            update: cellVal.includes('U') || cellVal.includes('수정') || cellVal.includes('ALL'),
            delete: cellVal.includes('D') || cellVal.includes('삭제') || cellVal.includes('ALL'),
            approve: cellVal.includes('A') || cellVal.includes('승인') || cellVal.includes('ALL'),
          };
        });
        parsedResources.push({
          id: `res_hyd_${i}`,
          name: resName,
          perms,
        });
      }

      if (parsedRoles.length > 0 && parsedResources.length > 0) {
        return {
          roles: parsedRoles,
          resources: parsedResources,
          authFlags,
        };
      }
    }
  }

  const hasStructuredMarker =
    /사용자 역할 \(RBAC Roles\)|서비스 이용자 종류 및 역할|User Roles \(RBAC\)|Service User Types & Roles|인증 및 보안 접근 정책|Auth & Access Policy/i.test(plain);
  const hasAnyAuthFlag = Object.values(authFlags).some(Boolean);
  if (hasStructuredMarker || bulletRoles.length > 0 || hasAnyAuthFlag) {
    if (bulletRoles.length > 0 || hasStructuredMarker) {
      return {
        roles: bulletRoles,
        resources: [],
        authFlags,
      };
    }
  }

  return null;
}

