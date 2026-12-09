export interface LocalUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  companyName?: string;
  pinHash?: string;
  emailVerified: boolean;
  isAnonymous: boolean;
  role?: 'ADMIN' | 'USER';
  tenantId?: string | null;
  providerData?: { providerId: string; email?: string | null }[];
  lastLoginAt?: string;
}

function getStoredLang(): 'ko' | 'en' | 'ja' | 'id' {
  try {
    const val = localStorage.getItem('goguma_language');
    if (val === 'en' || val === 'ja' || val === 'id' || val === 'ko') return val;
    const htmlLang = typeof document !== 'undefined' ? document.documentElement.lang : '';
    const navLang = typeof navigator !== 'undefined' ? navigator.language || '' : '';
    const candidate = (htmlLang || navLang).toLowerCase();
    if (candidate.startsWith('ko')) return 'ko';
    if (candidate.startsWith('ja')) return 'ja';
    if (candidate.startsWith('id') || candidate.startsWith('in')) return 'id';
    if (candidate.startsWith('en')) return 'en';
  } catch {
    // ignore storage access errors
  }
  return 'en';
}

const LOCAL_AUTH_LABELS = {
  ko: {
    defaultDirector: 'master@goguma.app',
    defaultStudio: '독립 기획 스튜디오',
    guestArchitect: '게스트 아키텍트',
    guestWorkspace: '체험 워크스페이스',
  },
  en: {
    defaultDirector: 'master@goguma.app',
    defaultStudio: 'Independent Planning Studio',
    guestArchitect: 'Guest Architect',
    guestWorkspace: 'Sandbox Workspace',
  },
  ja: {
    defaultDirector: 'master@goguma.app',
    defaultStudio: '独立企画スタジオ',
    guestArchitect: 'ゲストアーキテクト',
    guestWorkspace: '体験ワークスペース',
  },
  id: {
    defaultDirector: 'master@goguma.app',
    defaultStudio: 'Studio Perencanaan Independen',
    guestArchitect: 'Arsitek Tamu',
    guestWorkspace: 'Ruang Kerja Uji Coba',
  },
} as const;

const LEGACY_DEFAULT_DIRECTOR_NAMES = new Set([
  '기획 총괄 디렉터',
  'Lead Director (GOGUMA)',
  'Lead Specification Director',
  '企画統括ディレクター',
  'Direktur Perencanaan Utama',
]);

function normalizeLegacyDirectorProfile(profile: LocalUser): LocalUser {
  if (
    profile.uid === 'local-director-user' &&
    (!profile.displayName || LEGACY_DEFAULT_DIRECTOR_NAMES.has(profile.displayName))
  ) {
    return {
      ...profile,
      displayName: 'master@goguma.app',
      email: profile.email || 'master@goguma.app',
    };
  }
  return profile;
}

export const DEFAULT_DIRECTOR_PROFILE: LocalUser = {
  uid: 'local-director-user',
  email: 'master@goguma.app',
  displayName: 'master@goguma.app',
  companyName: 'K-Wave Mission Hub',
  emailVerified: true,
  isAnonymous: false,
  role: 'ADMIN',
  providerData: [{ providerId: 'local-first', email: 'master@goguma.app' }],
  lastLoginAt: new Date().toISOString(),
};

export const DEFAULT_LOCAL_USER = DEFAULT_DIRECTOR_PROFILE;

type AuthListener = (user: LocalUser | null) => void;

const SESSION_KEY = 'goguma_session_user';
const SAVED_PROFILES_KEY = 'goguma_saved_profiles';

export async function hashSecretPin(pin: string): Promise<string> {
  if (!pin) return '';
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoder = new TextEncoder();
      const data = encoder.encode(`goguma_auth_salt_${pin.trim()}`);
      const hashBuffer = await crypto.subtle.digest('SHA-256', data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    }
  } catch (e) {
    console.warn('Subtle crypto hash failed, using fallback:', e);
  }
  let hash = 0;
  for (let i = 0; i < pin.length; i++) {
    hash = (hash << 5) - hash + pin.charCodeAt(i);
    hash |= 0;
  }
  return `h_${Math.abs(hash).toString(16)}`;
}

export async function verifySecretPin(inputPin: string, storedHash?: string): Promise<boolean> {
  if (!storedHash) return true;
  const computed = await hashSecretPin(inputPin);
  return computed === storedHash || btoa(inputPin) === storedHash;
}

class LocalAuthManager {
  private user: LocalUser | null = null;
  private listeners: Set<AuthListener> = new Set();

  constructor() {
    this.init();
  }

  private init() {
    try {
      // 1. Check for active session
      const savedSession = localStorage.getItem(SESSION_KEY);
      if (savedSession) {
        const parsedSession = JSON.parse(savedSession) as LocalUser;
        const normalizedSession = normalizeLegacyDirectorProfile(parsedSession);
        this.user = normalizedSession;
        if (normalizedSession !== parsedSession) {
          localStorage.setItem(SESSION_KEY, JSON.stringify(normalizedSession));
          localStorage.setItem('goguma_current_user', JSON.stringify(normalizedSession));
        }
      } else {
        this.user = null;
      }

      // 2. Ensure initial default profile exists and migrate legacy default director display name
      const savedProfiles = localStorage.getItem(SAVED_PROFILES_KEY);
      if (!savedProfiles) {
        localStorage.setItem(SAVED_PROFILES_KEY, JSON.stringify([DEFAULT_DIRECTOR_PROFILE]));
      } else {
        const parsedList = JSON.parse(savedProfiles);
        if (Array.isArray(parsedList)) {
          let changed = false;
          const normalizedList = parsedList.map((item: LocalUser) => {
            const next = normalizeLegacyDirectorProfile(item);
            if (next !== item) changed = true;
            return next;
          });
          if (changed) {
            localStorage.setItem(SAVED_PROFILES_KEY, JSON.stringify(normalizedList));
          }
        }
      }
    } catch (e) {
      console.warn('Failed to parse local auth session:', e);
      this.user = null;
    }
  }

  get currentUser(): LocalUser | null {
    return this.user;
  }

  get isAuthenticated(): boolean {
    return this.user !== null;
  }

  getSavedProfiles(): LocalUser[] {
    try {
      const raw = localStorage.getItem(SAVED_PROFILES_KEY);
      if (raw) {
        const list = JSON.parse(raw);
        if (Array.isArray(list) && list.length > 0) {
          let changed = false;
          const normalized = list.map((item: LocalUser) => {
            const next = normalizeLegacyDirectorProfile(item);
            if (next !== item) changed = true;
            return next;
          });
          if (changed) {
            localStorage.setItem(SAVED_PROFILES_KEY, JSON.stringify(normalized));
          }
          return normalized;
        }
      }
    } catch (e) {
      console.warn('Error reading saved profiles:', e);
    }
    return [DEFAULT_DIRECTOR_PROFILE];
  }

  saveProfileToList(profile: LocalUser): void {
    try {
      const list = this.getSavedProfiles();
      const existingIdx = list.findIndex(p => p.uid === profile.uid || (p.email && p.email === profile.email));
      if (existingIdx >= 0) {
        list[existingIdx] = { ...list[existingIdx], ...profile };
      } else {
        list.unshift(profile);
      }
      localStorage.setItem(SAVED_PROFILES_KEY, JSON.stringify(list));
    } catch (e) {
      console.warn('Error saving profile to list:', e);
    }
  }

  removeSavedProfile(uid: string): void {
    try {
      const list = this.getSavedProfiles().filter(p => p.uid !== uid);
      localStorage.setItem(SAVED_PROFILES_KEY, JSON.stringify(list));
    } catch (e) {
      console.warn('Error removing profile:', e);
    }
  }

  onAuthStateChanged(listener: AuthListener): () => void {
    this.listeners.add(listener);
    setTimeout(() => {
      listener(this.user);
    }, 0);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    try {
      if (this.user && !this.user.isAnonymous) {
        localStorage.setItem(SESSION_KEY, JSON.stringify(this.user));
        // backward compatibility for existing code that checks goguma_current_user
        localStorage.setItem('goguma_current_user', JSON.stringify(this.user));
      } else {
        // Guest sessions and signed-out state are never persisted to localStorage
        localStorage.removeItem(SESSION_KEY);
        localStorage.removeItem('goguma_current_user');
      }
    } catch {
      // ignore storage errors
    }

    this.listeners.forEach((fn) => {
      try {
        fn(this.user);
      } catch (err) {
        console.error('Auth listener error:', err);
      }
    });
  }

  // 1. Sign in with existing / saved profile
  async signInWithProfile(profile: LocalUser): Promise<LocalUser> {
    const updated: LocalUser = {
      ...profile,
      lastLoginAt: new Date().toISOString(),
    };
    this.user = updated;
    this.saveProfileToList(updated);
    this.notify();
    return updated;
  }

  // 2. Sign in with newly specified director credentials
  async signInLocal(params: {
    displayName: string;
    email?: string;
    companyName?: string;
    pin?: string;
    rememberMe?: boolean;
    role?: 'ADMIN' | 'USER';
  }): Promise<LocalUser> {
    const email = params.email?.trim() || `${params.displayName.toLowerCase().replace(/\s+/g, '')}@goguma.local`;
    const uid = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `dir_${crypto.randomUUID().slice(0, 8)}`
      : 'dir_' + Math.random().toString(36).substring(2, 10);

    const pinHash = params.pin ? await hashSecretPin(params.pin) : undefined;
    const labels = LOCAL_AUTH_LABELS[getStoredLang()];

    const newUser: LocalUser = {
      uid,
      email,
      displayName: params.displayName.trim(),
      companyName: params.companyName?.trim() || labels.defaultStudio,
      pinHash,
      emailVerified: true,
      isAnonymous: false,
      role: params.role || 'ADMIN',
      providerData: [{ providerId: 'local-first', email }],
      lastLoginAt: new Date().toISOString(),
    };

    this.user = newUser;
    if (params.rememberMe !== false) {
      this.saveProfileToList(newUser);
    }
    this.notify();
    return newUser;
  }

  // 3. One-click anonymous guest session
  async signInAsGuest(): Promise<LocalUser> {
    const labels = LOCAL_AUTH_LABELS[getStoredLang()];
    const guestUser: LocalUser = {
      uid: 'guest_' + Math.random().toString(36).substring(2, 9),
      email: 'guest@goguma.local',
      displayName: labels.guestArchitect,
      companyName: labels.guestWorkspace,
      emailVerified: true,
      isAnonymous: true,
      role: 'USER',
      providerData: [{ providerId: 'local-guest', email: 'guest@goguma.local' }],
      lastLoginAt: new Date().toISOString(),
    };

    this.user = guestUser;
    this.notify();
    return guestUser;
  }

  // 4. Sign out / lock workspace
  async signOut(): Promise<void> {
    this.user = null;
    this.notify();
  }

  // 5. Update active profile
  async updateProfile(updates: Partial<LocalUser>): Promise<void> {
    if (!this.user) return;
    this.user = { ...this.user, ...updates };
    this.saveProfileToList(this.user);
    this.notify();
  }

  // 6. Profile switcher utility
  async switchProfile(profile: 'DIRECTOR' | 'GUEST'): Promise<LocalUser> {
    if (profile === 'GUEST') {
      return this.signInAsGuest();
    } else {
      return this.signInWithProfile(DEFAULT_DIRECTOR_PROFILE);
    }
  }
}

export const auth = new LocalAuthManager();
export const onAuthStateChanged = (authInstance: any, listener: AuthListener) => {
  const target = authInstance && typeof authInstance.onAuthStateChanged === 'function' ? authInstance : auth;
  return target.onAuthStateChanged(listener);
};
export const signOut = (_a?: any) => auth.signOut();
export const updateProfile = (_u: any, updates: Partial<LocalUser>) => auth.updateProfile(updates);

// Compatibility stubs for any existing references
export class GoogleAuthProvider {
  addScope(_scope: string) {
    return this;
  }
  static credentialFromResult(_result: any) {
    return { accessToken: 'mock_local_token' };
  }
}
export const signInWithPopup = async (_a: any, _p: any) => {
  return { user: auth.currentUser };
};
export type User = LocalUser;
