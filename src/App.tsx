import React, { useState, useEffect, useRef, useCallback, Suspense, lazy } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';

// Domain Types strictly matching docs/06_DATA_SCHEMA.md
import { ProjectEntity, FormInputEntity, DomainBusinessRule, SectionAttachment, SitePlan, CachedPrototypeArtifact, CompiledArtifactEntity } from './types';
import { INITIAL_SITE_PLAN } from './lib/initialPlan';
import { GOGUMA_CHAPTERS } from './lib/chapterData';
import { normalizeBusinessRules, hasMeaningfulRuleContent } from './lib/businessRulesSerializer';
import { normalizeAttachments, stripHtmlToPlainText } from './lib/documentAttachmentParser';
import { SynthesizedBlueprintResult } from './lib/aiArchitectGuide';
import { generateLocalSlug } from './lib/slugify';
import { db, doc, setDoc, getDoc } from './lib/localDb';
import { auth, LocalUser } from './lib/localAuth';

// Contexts
import { SitePlanProvider } from './contexts/SitePlanContext';
import { StudioHeaderProvider } from './contexts/StudioHeaderContext';
import { useLanguage } from './contexts/LanguageContext';

// Navigation Layout
import Navbar from './components/classic/layout/Navbar';
import Footer from './components/classic/layout/Footer';

// Code-split routes & heavy dialogs for optimal First Contentful Paint and deferred script loading
const WorkspaceView = lazy(() => import('./components/workspace/WorkspaceView'));
const LandingPage = lazy(() => import('./components/classic/LandingPage'));
const LoginGateway = lazy(() => import('./components/auth/LoginGateway'));
const MyAccount = lazy(() => import('./components/classic/profile/MyAccount'));
const TermsOfService = lazy(() => import('./components/classic/legal/TermsOfService'));
const PrivacyPolicy = lazy(() => import('./components/classic/legal/PrivacyPolicy'));
const OpenSourceLicensePage = lazy(() => import('./components/classic/legal/OpenSourceLicensePage'));
const AIPolicyPage = lazy(() => import('./components/classic/legal/AIPolicyPage'));
const CommunityTermsPage = lazy(() => import('./components/classic/legal/CommunityTermsPage'));
const CookiePolicyPage = lazy(() => import('./components/classic/legal/CookiePolicyPage'));
const PreferencesPage = lazy(() => import('./components/pages/PreferencesPage'));
const TemplatesPage = lazy(() => import('./components/pages/TemplatesPage'));
const BackupPage = lazy(() => import('./components/pages/BackupPage'));
const ExportSpecPage = lazy(() => import('./components/pages/ExportSpecPage'));
const CreateAccountPage = lazy(() => import('./components/pages/CreateAccountPage'));
const LogoutPage = lazy(() => import('./components/pages/LogoutPage'));
const BlogPage = lazy(() => import('./components/pages/BlogPage'));
const DevNotesPage = lazy(() => import('./components/pages/DevNotesPage'));
const About = lazy(() => import('./components/classic/company/About'));
const Contact = lazy(() => import('./components/classic/company/Contact'));
const CustomerService = lazy(() => import('./components/classic/company/CustomerService'));
const Community = lazy(() => import('./components/classic/company/Community'));
const OnboardingTutorial = lazy(() =>
  import('./components/guide/OnboardingTutorial').then(m => ({ default: m.OnboardingTutorial }))
);

// Fallback loader in Active Theme Canvas & Ink
const PageLoader = () => (
  <div className="min-h-screen bg-[var(--theme-canvas)] flex flex-col items-center justify-center gap-3">
    <div className="w-7 h-7 border-2 border-[var(--theme-border-hairline)] border-t-[var(--theme-ink-primary)] rounded-full animate-spin" />
    <span className="text-[11px] font-sans tracking-[0.2em] text-[var(--theme-ink-primary)] uppercase font-medium">GOGUMA STUDIO</span>
  </div>
);

const DEFAULT_PROJECT_NAMES = {
  ko: '모던 웹 서비스 기획서',
  en: 'Modern Web Service Spec',
  ja: 'モダンWebサービス企画書',
  id: 'Spesifikasi Layanan Web Modern',
} as const;

// Default initial project entity
const createInitialProject = (lang: keyof typeof DEFAULT_PROJECT_NAMES = 'ko'): ProjectEntity => {
  const now = new Date().toISOString();
  return {
    id: 'proj_default_local',
    name: DEFAULT_PROJECT_NAMES[lang] || DEFAULT_PROJECT_NAMES.ko,
    slug: 'modern-web-service-spec',
    createdAt: now,
    updatedAt: now,
    currentChapter: 1,
    currentSection: 'project_name',
    lockedChapters: [],
  };
};

function ProtectedRoute({ user, children }: { user: LocalUser | null; children: React.ReactElement }) {
  const location = useLocation();
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return children;
}

export default function App() {
  const navigate = useNavigate();
  const { language } = useLanguage();

  // --------------------------------------------------------------------------
  // Local-First Auth State (Zero Server Independent Session)
  // --------------------------------------------------------------------------
  const [currentUser, setCurrentUser] = useState<LocalUser | null>(() => auth.currentUser);
  const currentUserRef = useRef<LocalUser | null>(currentUser);
  currentUserRef.current = currentUser;
  const prevUserRef = useRef<LocalUser | null | undefined>(undefined);
  const languageRef = useRef(language);
  languageRef.current = language;

  useEffect(() => {
    return auth.onAuthStateChanged((user) => {
      setCurrentUser(user);
    });
  }, []);

  // --------------------------------------------------------------------------
  // 1. Unidirectional Local-First State (docs/06_DATA_SCHEMA.md)
  // --------------------------------------------------------------------------
  const [project, setProject] = useState<ProjectEntity>(() => createInitialProject(language));
  const [plan, setPlan] = useState<SitePlan>(INITIAL_SITE_PLAN);
  const [formInputs, setFormInputs] = useState<Record<string, FormInputEntity>>({});
  const [updatedChapters, setUpdatedChapters] = useState<Set<number>>(() => new Set());
  const [cachedPrototype, setCachedPrototype] = useState<CachedPrototypeArtifact | null>(null);

  // Sync untitled/default starter project name when language changes unless customized
  useEffect(() => {
    const defaultValues = new Set<string>(Object.values(DEFAULT_PROJECT_NAMES));
    setProject(prev => {
      if (defaultValues.has(prev.name)) {
        const nextName = DEFAULT_PROJECT_NAMES[language];
        if (prev.name !== nextName) {
          return { ...prev, name: nextName };
        }
      }
      return prev;
    });
  }, [language]);

  // --------------------------------------------------------------------------
  // 2. UI Layout & Viewport Ergonomics State
  // --------------------------------------------------------------------------

  // Large-text accessibility mode (50+ ergonomics)
  const [largeTextMode, setLargeTextMode] = useState<boolean>(() => {
    return localStorage.getItem('goguma_large_text') === 'true';
  });

  const toggleLargeTextMode = () => {
    setLargeTextMode(prev => {
      const next = !prev;
      localStorage.setItem('goguma_large_text', String(next));
      return next;
    });
  };

  // --------------------------------------------------------------------------
  // 3. Persistence Indicator State (Clean UX: Saving... -> Saved at hh:mm:ss)
  // --------------------------------------------------------------------------
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'guest'>(() =>
    auth.currentUser?.isAnonymous ? 'guest' : 'idle'
  );
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const debounceTimerRef = useRef<number | null>(null);

  // Ref tracking for shortcut handlers
  const planRef = useRef(plan);
  planRef.current = plan;
  const formInputsRef = useRef(formInputs);
  formInputsRef.current = formInputs;
  const projectRef = useRef(project);
  projectRef.current = project;
  const cachedPrototypeRef = useRef(cachedPrototype);
  cachedPrototypeRef.current = cachedPrototype;

  const resetWorkspaceToBlank = useCallback((nextStatus: 'idle' | 'guest' = 'idle') => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setProject(createInitialProject(languageRef.current));
    setPlan(INITIAL_SITE_PLAN);
    setFormInputs({});
    setUpdatedChapters(new Set());
    setCachedPrototype(null);
    setLastSavedTime(null);
    setSaveStatus(nextStatus);
  }, []);

  const handleLogout = async () => {
    await auth.signOut();
    resetWorkspaceToBlank('idle');
    navigate('/', { replace: true, state: null });
  };

  // --------------------------------------------------------------------------
  // 4. Auth-Scoped Local Storage (IndexedDB) Hydration & Guest Sandbox Isolation
  // --------------------------------------------------------------------------
  useEffect(() => {
    let isMounted = true;
    const prevUser = prevUserRef.current;
    prevUserRef.current = currentUser;

    async function hydrateFromLocalDb() {
      try {
        // Load form inputs map first so we can migrate legacy Ch 8 export sections -> Ch 9 safely
        const inputsSnap = await getDoc(doc(db, 'form_inputs', 'active_inputs'));
        let hasLegacyExportData = false;
        let hasNewRoadmapData = false;

        if (inputsSnap.exists() && isMounted) {
          const loadedInputs = (inputsSnap.data() || {}) as Record<string, FormInputEntity>;
          const normalizedInputs: Record<string, FormInputEntity> = {};
          for (const [k, entry] of Object.entries(loadedInputs)) {
            if (!entry || typeof entry !== 'object') continue;
            normalizedInputs[k] = {
              ...entry,
              businessRules: normalizeBusinessRules(entry.businessRules),
              attachments: normalizeAttachments(entry.attachments),
              isLocked: Boolean(entry.isLocked),
            };
          }

          hasNewRoadmapData = Boolean(
            normalizedInputs['8_milestone_phases'] || normalizedInputs['8_rollout_readiness']
          );
          hasLegacyExportData = Boolean(
            normalizedInputs['8_export_summary'] || normalizedInputs['8_verification_checklist']
          );

          // Migrate legacy Chapter 8 export keys to Chapter 9 when not yet migrated
          if (normalizedInputs['8_export_summary']) {
            if (!normalizedInputs['9_export_summary']) {
              normalizedInputs['9_export_summary'] = {
                ...normalizedInputs['8_export_summary'],
                id: 'input_9_export_summary',
                chapterId: 9,
              };
            }
            delete normalizedInputs['8_export_summary'];
          }
          if (normalizedInputs['8_verification_checklist']) {
            if (!normalizedInputs['9_verification_checklist']) {
              normalizedInputs['9_verification_checklist'] = {
                ...normalizedInputs['8_verification_checklist'],
                id: 'input_9_verification_checklist',
                chapterId: 9,
              };
            }
            delete normalizedInputs['8_verification_checklist'];
          }

          setFormInputs(normalizedInputs);
        }

        // Load active project doc (backward-compatible: default lockedChapters to [] & shift legacy Ch 8 artifact nav -> Ch 9)
        const projSnap = await getDoc(doc(db, 'projects', 'active_project'));
        if (projSnap.exists() && isMounted) {
          const loadedProj = projSnap.data() as ProjectEntity;
          const rawLocked = Array.isArray(loadedProj.lockedChapters) ? loadedProj.lockedChapters : [];
          const migratedLocked =
            hasLegacyExportData && !hasNewRoadmapData && rawLocked.includes(8) && !rawLocked.includes(9)
              ? Array.from(new Set(rawLocked.map(id => (id === 8 ? 9 : id)))).sort((a, b) => a - b)
              : rawLocked;

          const isLegacyExportNav =
            loadedProj.currentChapter === 8 &&
            (loadedProj.currentSection === 'export_summary' ||
              loadedProj.currentSection === 'verification_checklist');

          setProject({
            ...loadedProj,
            currentChapter: isLegacyExportNav ? 9 : loadedProj.currentChapter,
            lockedChapters: migratedLocked,
          });
        }

        // Load active plan doc
        const planSnap = await getDoc(doc(db, 'plans', 'active_plan'));
        if (planSnap.exists() && isMounted) {
          const loadedPlan = planSnap.data() as SitePlan;
          setPlan(loadedPlan);
        }

        // Load cached AI-generated domain prototype artifact if present
        const artifactSnap = await getDoc(doc(db, 'compiled_artifacts', 'active_artifact'));
        if (artifactSnap.exists() && isMounted) {
          const loadedArtifact = artifactSnap.data() as Partial<CompiledArtifactEntity>;
          if (typeof loadedArtifact.prototypeHtml === 'string' && loadedArtifact.prototypeHtml.trim().length > 0) {
            setCachedPrototype({
              html: loadedArtifact.prototypeHtml,
              specSignature: loadedArtifact.specSignature || '',
              generatedAt: loadedArtifact.compiledAt || new Date().toISOString(),
              modelLabel: loadedArtifact.modelLabel || 'AI',
            });
          }
        }
      } catch (err) {
        console.warn('Local database hydration notice (first load or fresh browser session):', err);
      }
    }

    async function flushGuestSandboxToLocalDb() {
      setSaveStatus('saving');
      try {
        await Promise.all([
          setDoc(doc(db, 'projects', 'active_project'), projectRef.current),
          setDoc(doc(db, 'plans', 'active_plan'), planRef.current),
          setDoc(doc(db, 'form_inputs', 'active_inputs'), formInputsRef.current),
        ]);

        if (cachedPrototypeRef.current) {
          const { compileMarkdownBundle } = await import('./lib/markdownBundleCompiler');
          const bundle = compileMarkdownBundle(
            planRef.current,
            formInputsRef.current,
            projectRef.current.lockedChapters,
            cachedPrototypeRef.current.html
          );
          const entity: CompiledArtifactEntity = {
            projectId: projectRef.current.id,
            proposalMd: bundle.proposalMd,
            roadmapMd: bundle.roadmapMd,
            designMd: bundle.designMd,
            specMd: bundle.specMd,
            archConstitutionMd: bundle.archConstitutionMd,
            dataSchemaMd: bundle.dataSchemaMd,
            securityMd: bundle.securityMd,
            testChecklistMd: bundle.testChecklistMd,
            envSetupMd: bundle.envSetupMd,
            systemInstructionsMd: bundle.systemInstructionsMd,
            prototypeHtml: cachedPrototypeRef.current.html,
            specSignature: cachedPrototypeRef.current.specSignature || '',
            modelLabel: cachedPrototypeRef.current.modelLabel || '',
            compiledAt: cachedPrototypeRef.current.generatedAt || new Date().toISOString(),
          };
          await setDoc(doc(db, 'compiled_artifacts', 'active_artifact'), entity);
        }

        if (isMounted) {
          const now = new Date();
          const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
          setLastSavedTime(timeStr);
          setSaveStatus('saved');
        }
      } catch (err) {
        console.error('Failed to promote guest sandbox to local storage:', err);
        if (isMounted) setSaveStatus('idle');
      }
    }

    // 1. Logged out: keep workspace isolated & clean in memory (do not read persisted user artifacts)
    if (!currentUser) {
      if (prevUser !== undefined) {
        resetWorkspaceToBlank('idle');
      }
      return;
    }

    // 2. Guest Mode: isolated ephemeral in-memory sandbox (never reads or overwrites persisted localDb)
    if (currentUser.isAnonymous) {
      if (prevUser === undefined || !prevUser || !prevUser.isAnonymous || prevUser.uid !== currentUser.uid) {
        resetWorkspaceToBlank('guest');
      } else {
        setSaveStatus('guest');
      }
      return;
    }

    // 3. Guest -> Registered upgrade: preserve in-memory guest sandbox work and flush immediately to localDb
    if (prevUser?.isAnonymous && !currentUser.isAnonymous) {
      flushGuestSandboxToLocalDb();
      return;
    }

    // 4. Normal Registered Session sign-in / initial load: hydrate saved artifacts from localDb
    if (prevUser === undefined || prevUser === null || prevUser.uid !== currentUser.uid) {
      setSaveStatus('idle');
      hydrateFromLocalDb();
    }

    return () => {
      isMounted = false;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [currentUser, resetWorkspaceToBlank]);

  // --------------------------------------------------------------------------
  // 5. Auto-persistence Debounce (300ms) with Zero-Flicker Status Feedback
  // --------------------------------------------------------------------------
  const schedulePersistence = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    const activeUser = currentUserRef.current;
    if (!activeUser) {
      setSaveStatus('idle');
      return;
    }

    // Guest Mode is strictly non-persistent: keep edits in React memory only
    if (activeUser.isAnonymous) {
      setSaveStatus('guest');
      return;
    }

    setSaveStatus('saving');

    debounceTimerRef.current = window.setTimeout(async () => {
      const targetUser = currentUserRef.current;
      if (!targetUser || targetUser.isAnonymous) {
        setSaveStatus(targetUser?.isAnonymous ? 'guest' : 'idle');
        return;
      }

      try {
        await Promise.all([
          setDoc(doc(db, 'projects', 'active_project'), projectRef.current),
          setDoc(doc(db, 'plans', 'active_plan'), planRef.current),
          setDoc(doc(db, 'form_inputs', 'active_inputs'), formInputsRef.current),
        ]);

        const now = new Date();
        const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
        setLastSavedTime(timeStr);
        setSaveStatus('saved');
      } catch (e) {
        console.error('Failed to save state to local IndexedDB:', e);
        setSaveStatus('idle');
      }
    }, 300);
  }, []);

  // --------------------------------------------------------------------------
  // 6. User Action Handlers (Chapter/Section Navigation, Text Sync)
  // --------------------------------------------------------------------------
  const handleSelectChapter = useCallback((chapterId: number) => {
    const ch = GOGUMA_CHAPTERS.find(c => c.id === chapterId);
    if (!ch) return;
    const firstSectionKey = ch.sections[0]?.key || 'overview';
    setProject(prev => ({
      ...prev,
      currentChapter: chapterId,
      currentSection: firstSectionKey,
      updatedAt: new Date().toISOString(),
    }));
    schedulePersistence();
  }, [schedulePersistence]);

  const handleSelectSection = useCallback((sectionKey: string) => {
    setProject(prev => ({
      ...prev,
      currentSection: sectionKey,
      updatedAt: new Date().toISOString(),
    }));
    schedulePersistence();
  }, [schedulePersistence]);

  const handleInputChange = useCallback((chapterId: number, sectionKey: string, text: string) => {
    const key = `${chapterId}_${sectionKey}`;
    if (projectRef.current.lockedChapters?.includes(chapterId) || formInputsRef.current[key]?.isLocked) {
      return;
    }

    const now = new Date().toISOString();

    setFormInputs(prev => {
      const existing = prev[key];
      return {
        ...prev,
        [key]: {
          ...(existing || {}),
          id: existing?.id || `input_${key}`,
          projectId: existing?.projectId || projectRef.current.id,
          chapterId,
          sectionKey,
          userRawInput: text,
          businessRules: normalizeBusinessRules(existing?.businessRules),
          attachments: normalizeAttachments(existing?.attachments),
          isLocked: Boolean(existing?.isLocked),
          lastSavedAt: now,
        }
      };
    });

    setUpdatedChapters(prev => {
      if (prev.has(chapterId)) return prev;
      const next = new Set(prev);
      next.add(chapterId);
      return next;
    });

    // Auto-reflect to high-level SitePlan properties for immediate prototype responsiveness
    const plainText = stripHtmlToPlainText(text);
    if (chapterId === 1 && sectionKey === 'project_name' && plainText) {
      const firstLine = plainText.split('\n').map(l => l.trim()).find(Boolean) || plainText;
      const cleanedTitle = firstLine
        .replace(/^\d+[.)]\s*(?:서비스\s*명칭|명칭|Service\s*Name|サービス名称|Nama\s*Layanan)\s*[:：-]?\s*/i, '')
        .trim() || firstLine;
      setPlan(prev => ({
        ...prev,
        metadata: {
          ...prev.metadata,
          projectName: cleanedTitle,
          title: cleanedTitle,
        }
      }));
      setProject(prev => ({ ...prev, name: cleanedTitle }));
    } else if (chapterId === 2 && sectionKey === 'target_persona' && plainText) {
      setPlan(prev => ({
        ...prev,
        metadata: {
          ...prev.metadata,
          targetAudience: plainText,
          projectOverview: {
            ...prev.metadata.projectOverview,
            target: plainText,
          },
        }
      }));
    } else if (chapterId === 1 && sectionKey === 'problem_background' && plainText) {
      setPlan(prev => ({
        ...prev,
        metadata: {
          ...prev.metadata,
          description: plainText,
          projectOverview: {
            ...prev.metadata.projectOverview,
            purpose: plainText,
          },
        }
      }));
    } else if (chapterId === 8 && sectionKey === 'milestone_phases' && plainText && !plainText.includes('- Deliverables:')) {
      // If user authors direct Roadmap lines (`Category: Task [Start - End] {Owner}`), reflect into schedule
      const scheduleLines = plainText
        .split('\n')
        .map(line => line.trim())
        .filter(line => /^[^:]+:\s*[^\[\{]+\[[^\]-]+\s*-\s*[^\]]+\]/.test(line));
      if (scheduleLines.length > 0) {
        setPlan(prev => ({
          ...prev,
          metadata: {
            ...prev.metadata,
            projectOverview: {
              ...prev.metadata.projectOverview,
              schedule: scheduleLines.join('\n'),
            },
          },
        }));
      }
    }

    schedulePersistence();
  }, [schedulePersistence]);

  const handleBusinessRulesChange = useCallback((chapterId: number, sectionKey: string, businessRules: DomainBusinessRule[]) => {
    const key = `${chapterId}_${sectionKey}`;
    if (projectRef.current.lockedChapters?.includes(chapterId) || formInputsRef.current[key]?.isLocked) {
      return;
    }

    const now = new Date().toISOString();

    setFormInputs(prev => {
      const existing = prev[key];
      return {
        ...prev,
        [key]: {
          ...(existing || {}),
          id: existing?.id || `input_${key}`,
          projectId: existing?.projectId || projectRef.current.id,
          chapterId,
          sectionKey,
          userRawInput: existing?.userRawInput || '',
          businessRules: normalizeBusinessRules(businessRules),
          attachments: normalizeAttachments(existing?.attachments),
          isLocked: Boolean(existing?.isLocked),
          lastSavedAt: now,
        }
      };
    });

    setUpdatedChapters(prev => {
      if (prev.has(chapterId)) return prev;
      const next = new Set(prev);
      next.add(chapterId);
      return next;
    });

    schedulePersistence();
  }, [schedulePersistence]);

  const handleAttachmentsChange = useCallback((chapterId: number, sectionKey: string, attachments: SectionAttachment[]) => {
    const key = `${chapterId}_${sectionKey}`;
    if (projectRef.current.lockedChapters?.includes(chapterId) || formInputsRef.current[key]?.isLocked) {
      return;
    }

    const now = new Date().toISOString();

    setFormInputs(prev => {
      const existing = prev[key];
      return {
        ...prev,
        [key]: {
          ...(existing || {}),
          id: existing?.id || `input_${key}`,
          projectId: existing?.projectId || projectRef.current.id,
          chapterId,
          sectionKey,
          userRawInput: existing?.userRawInput || '',
          businessRules: normalizeBusinessRules(existing?.businessRules),
          attachments: normalizeAttachments(attachments),
          isLocked: Boolean(existing?.isLocked),
          lastSavedAt: now,
        }
      };
    });

    setUpdatedChapters(prev => {
      if (prev.has(chapterId)) return prev;
      const next = new Set(prev);
      next.add(chapterId);
      return next;
    });

    schedulePersistence();
  }, [schedulePersistence]);

  const handleToggleChapterLock = useCallback((chapterId: number) => {
    const currentLocked = Array.isArray(projectRef.current.lockedChapters)
      ? projectRef.current.lockedChapters
      : [];
    const nextLocked = !currentLocked.includes(chapterId);
    const now = new Date().toISOString();

    setProject(prev => {
      const prevList = Array.isArray(prev.lockedChapters) ? prev.lockedChapters : [];
      const updatedList = nextLocked
        ? Array.from(new Set([...prevList, chapterId])).sort((a, b) => a - b)
        : prevList.filter(id => id !== chapterId);
      return {
        ...prev,
        lockedChapters: updatedList,
        updatedAt: now,
      };
    });

    const chapterDef = GOGUMA_CHAPTERS.find(c => c.id === chapterId);
    if (chapterDef) {
      setFormInputs(prev => {
        const nextInputs = { ...prev };
        for (const sec of chapterDef.sections) {
          const key = `${chapterId}_${sec.key}`;
          const existing = nextInputs[key];
          nextInputs[key] = {
            ...(existing || {}),
            id: existing?.id || `input_${key}`,
            projectId: existing?.projectId || projectRef.current.id,
            chapterId,
            sectionKey: sec.key,
            userRawInput: existing?.userRawInput || '',
            businessRules: normalizeBusinessRules(existing?.businessRules),
            attachments: normalizeAttachments(existing?.attachments),
            isLocked: nextLocked,
            lastSavedAt: now,
          };
        }
        return nextInputs;
      });
    }

    if (nextLocked) {
      setUpdatedChapters(prev => {
        if (!prev.has(chapterId)) return prev;
        const next = new Set(prev);
        next.delete(chapterId);
        return next;
      });
    }

    schedulePersistence();
  }, [schedulePersistence]);

  const handleSavePrototypeArtifact = useCallback(async (artifact: CachedPrototypeArtifact | null) => {
    setCachedPrototype(artifact);
    const activeUser = currentUserRef.current;
    if (!activeUser || activeUser.isAnonymous) {
      return;
    }

    try {
      const { compileMarkdownBundle } = await import('./lib/markdownBundleCompiler');
      const bundle = compileMarkdownBundle(
        planRef.current,
        formInputsRef.current,
        projectRef.current.lockedChapters,
        artifact?.html
      );

      const entity: CompiledArtifactEntity = {
        projectId: projectRef.current.id,
        proposalMd: bundle.proposalMd,
        roadmapMd: bundle.roadmapMd,
        designMd: bundle.designMd,
        specMd: bundle.specMd,
        archConstitutionMd: bundle.archConstitutionMd,
        dataSchemaMd: bundle.dataSchemaMd,
        securityMd: bundle.securityMd,
        testChecklistMd: bundle.testChecklistMd,
        envSetupMd: bundle.envSetupMd,
        systemInstructionsMd: bundle.systemInstructionsMd,
        prototypeHtml: artifact?.html || '',
        specSignature: artifact?.specSignature || '',
        modelLabel: artifact?.modelLabel || '',
        compiledAt: artifact?.generatedAt || new Date().toISOString(),
      };

      await setDoc(doc(db, 'compiled_artifacts', 'active_artifact'), entity);
    } catch (err) {
      console.error('Failed to persist compiled prototype artifact:', err);
    }
  }, []);

  // Navigate next / prev chapter directly (all sections of a chapter render on one page)
  const handleNavigateSection = useCallback((direction: 'prev' | 'next') => {
    if (direction === 'next') {
      const nextChapterId = project.currentChapter + 1;
      if (nextChapterId <= GOGUMA_CHAPTERS.length) {
        handleSelectChapter(nextChapterId);
      }
    } else {
      const prevChapterId = project.currentChapter - 1;
      if (prevChapterId >= 1) {
        handleSelectChapter(prevChapterId);
      }
    }
  }, [project.currentChapter, handleSelectChapter]);

  // Global Ergonomic Shortcuts (Cmd+Enter: next, Cmd+E: export zip)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isCmdOrCtrl = e.metaKey || e.ctrlKey;
      if (isCmdOrCtrl && e.key === 'Enter') {
        e.preventDefault();
        handleNavigateSection('next');
      } else if (isCmdOrCtrl && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        import('./lib/bundleZipDownloader').then(({ downloadBlueprintZip }) => {
          downloadBlueprintZip(
            planRef.current,
            formInputsRef.current,
            projectRef.current.lockedChapters,
            cachedPrototypeRef.current?.html
          );
        });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleNavigateSection]);

  // Completed chapters computation for visual checkmarks
  const completedChapters = React.useMemo(() => {
    const set = new Set<number>();
    for (const ch of GOGUMA_CHAPTERS) {
      const allFilled = ch.sections.every(s => {
        const entry = formInputs[`${ch.id}_${s.key}`];
        const val = entry?.userRawInput || '';
        const hasRules = normalizeBusinessRules(entry?.businessRules).some(hasMeaningfulRuleContent);
        return val.trim().length > 0 || hasRules;
      });
      if (allFilled) set.add(ch.id);
    }
    return set;
  }, [formInputs]);

  const handleApplyPrdTemplate = useCallback((template: any) => {
    const newName = template.plan?.metadata?.projectName || template.name;
    const locked = projectRef.current.lockedChapters || [];

    setProject(prev => ({
      ...prev,
      name: newName,
      slug: template.id || generateLocalSlug(newName) || prev.slug,
      updatedAt: new Date().toISOString(),
    }));

    setPlan(prev => ({
      ...prev,
      metadata: {
        ...prev.metadata,
        ...template.plan?.metadata,
        projectName: newName,
        title: newName,
        ...(template.plan?.metadata?.appProfile
          ? { appProfile: template.plan.metadata.appProfile }
          : {}),
      },
      design: {
        ...prev.design,
        ...template.plan?.design,
      },
      navigation: locked.includes(6)
        ? prev.navigation
        : {
            ...prev.navigation,
            ...template.plan?.navigation,
          },
    }));

    if (template.formInputs) {
      const legacyKeyMap: Record<string, [number, string]> = {
        project_name: [1, 'project_name'],
        core_value: [1, 'problem_background'],
        target_user: [2, 'target_persona'],
        pain_point: [2, 'user_problems'],
        feature_list: [3, 'key_features'],
        data_schema: [4, 'data_columns'],
        ui_layout: [6, 'nav_hierarchy'],
      };

      Object.entries(template.formInputs).forEach(([rawKey, val]) => {
        if (typeof val !== 'string') return;
        const canonicalMatch = rawKey.match(/^(\d+)_(.+)$/);
        if (canonicalMatch) {
          const chapterId = Number(canonicalMatch[1]);
          const sectionKey = canonicalMatch[2];
          if (!locked.includes(chapterId)) {
            handleInputChange(chapterId, sectionKey, val);
          }
          return;
        }
        const mapped = legacyKeyMap[rawKey];
        if (mapped) {
          if (!locked.includes(mapped[0])) {
            handleInputChange(mapped[0], mapped[1], val);
          }
          return;
        }
        // Fallback: locate matching sectionKey in GOGUMA_CHAPTERS
        const matchedChapter = GOGUMA_CHAPTERS.find(c => c.sections.some(s => s.key === rawKey));
        const targetChapterId = matchedChapter ? matchedChapter.id : 1;
        if (!locked.includes(targetChapterId)) {
          handleInputChange(targetChapterId, rawKey, val);
        }
      });
    }

    if (
      Array.isArray(template.businessRules) &&
      template.businessRules.length > 0 &&
      !locked.includes(4)
    ) {
      const convertedRules: DomainBusinessRule[] = template.businessRules.map(
        (r: { when: string; then: string; exception?: string }, idx: number) => ({
          id: `rule_tpl_${Date.now()}_${idx}`,
          when: String(r.when || ''),
          then: String(r.then || ''),
          exception: String(r.exception || ''),
          isLocked: false,
        })
      );
      handleBusinessRulesChange(4, 'business_rules', convertedRules);
    }

    // Clear stale compiled prototype HTML from previous project spec
    handleSavePrototypeArtifact(null);
    schedulePersistence();
  }, [handleInputChange, handleBusinessRulesChange, handleSavePrototypeArtifact, schedulePersistence]);

  const handleApplyAiBlueprint = useCallback((result: SynthesizedBlueprintResult) => {
    const locked = projectRef.current.lockedChapters || [];
    const nextSlug = generateLocalSlug(result.projectName) || 'ai-service-blueprint';

    setProject(prev => ({
      ...prev,
      name: result.projectName,
      slug: nextSlug,
      updatedAt: new Date().toISOString(),
    }));

    setPlan(prev => {
      const nextPages =
        !locked.includes(6) && Array.isArray(result.pageStructure) && result.pageStructure.length > 0
          ? result.pageStructure.map((p, idx) => {
              const routePath = p.route.startsWith('/') ? p.route : `/${p.route}`;
              const pageSlug = generateLocalSlug(p.name) || routePath.replace(/\//g, '') || `page-${idx + 1}`;
              return {
                id: `page_ai_${idx + 1}`,
                name: p.name,
                slug: pageSlug,
                route: routePath,
                depth: routePath === '/' ? 0 : 1,
                purpose: p.purpose,
                script: p.purpose,
              };
            })
          : prev.navigation.pageStructure;

      return {
        ...prev,
        metadata: {
          ...prev.metadata,
          projectName: result.projectName,
          title: result.projectName,
          slogan: result.slogan || prev.metadata.slogan,
          description: result.description || prev.metadata.description,
          platform: result.platform,
          appProfile: {
            formType: result.formType,
            pwaSupport:
              result.formType === 'web_pwa'
                ? 'installable'
                : prev.metadata?.appProfile?.pwaSupport || 'none',
            targetDevices:
              result.platform === 'APP'
                ? ['mobile', 'tablet']
                : ['desktop', 'mobile'],
            distributionChannel:
              result.platform === 'APP'
                ? 'app_store'
                : result.formType === 'desktop_app'
                ? 'desktop_binary'
                : 'web_url',
          },
          projectOverview: {
            ...prev.metadata.projectOverview,
            purpose: result.description || prev.metadata.projectOverview.purpose,
            target: result.targetAudience || prev.metadata.projectOverview.target,
            targetAudience: result.targetAudience || prev.metadata.projectOverview.targetAudience,
            benchmarkUrl: result.benchmarkUrl || prev.metadata.projectOverview.benchmarkUrl,
            benchmarkAnalysis:
              result.sections?.['1_benchmark_reference'] || prev.metadata.projectOverview.benchmarkAnalysis,
            ...(result.benchmarkUrl
              ? {
                  benchmarkData: {
                    primaryUrl: result.benchmarkUrl,
                    analyses: prev.metadata.projectOverview.benchmarkData?.analyses || [],
                    recommendations: prev.metadata.projectOverview.benchmarkData?.recommendations || [],
                    adoptedItems: prev.metadata.projectOverview.benchmarkData?.adoptedItems || [],
                  },
                }
              : {}),
          },
        },
        navigation: {
          ...prev.navigation,
          pageStructure: nextPages,
          menus:
            !locked.includes(6) && nextPages.length > 0
              ? nextPages.slice(0, 6).map(p => p.name)
              : prev.navigation.menus,
        },
      };
    });

    if (result.sections) {
      Object.entries(result.sections).forEach(([rawKey, val]) => {
        if (typeof val !== 'string' || !val.trim()) return;
        const match = rawKey.match(/^(\d+)_(.+)$/);
        if (!match) return;
        const chapterId = Number(match[1]);
        const sectionKey = match[2];
        if (!locked.includes(chapterId)) {
          handleInputChange(chapterId, sectionKey, val);
        }
      });
    }

    if (
      Array.isArray(result.businessRules) &&
      result.businessRules.length > 0 &&
      !locked.includes(4)
    ) {
      const convertedRules: DomainBusinessRule[] = result.businessRules.map((r, idx) => ({
        id: `rule_ai_${Date.now()}_${idx}`,
        when: String(r.when || ''),
        then: String(r.then || ''),
        exception: String(r.exception || ''),
        isLocked: false,
      }));
      handleBusinessRulesChange(4, 'business_rules', convertedRules);
    }

    handleSavePrototypeArtifact(null);
    schedulePersistence();
  }, [handleInputChange, handleBusinessRulesChange, handleSavePrototypeArtifact, schedulePersistence]);

  const handleUpdateProjectName = useCallback((newName: string) => {
    setProject(prev => ({ ...prev, name: newName }));
    setPlan(prev => ({
      ...prev,
      metadata: { ...prev.metadata, projectName: newName, title: newName },
    }));
    schedulePersistence();
  }, [schedulePersistence]);

  return (
    <SitePlanProvider plan={plan} onChange={setPlan}>
      <StudioHeaderProvider
        value={{
          projectName: project.name,
          currentChapter: project.currentChapter,
          currentSection: project.currentSection,
          formInputs,
          completedChapters,
          currentUser,
          onUpdateProjectName: handleUpdateProjectName,
          onSelectChapter: handleSelectChapter,
          onSelectSection: handleSelectSection,
        }}
      >
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Local-First Authentication Gateway */}
          <Route path="/login" element={<LoginGateway />} />

          {/* Workspace: The 4-Column Root Orchestrator (Protected) */}
          <Route 
            path="/workspace" 
            element={
              <ProtectedRoute user={currentUser}>
                <WorkspaceView
                  project={project}
                  setProject={setProject}
                  plan={plan}
                  setPlan={setPlan}
                  formInputs={formInputs}
                  saveStatus={saveStatus}
                  lastSavedTime={lastSavedTime}
                  largeTextMode={largeTextMode}
                  toggleLargeTextMode={toggleLargeTextMode}
                  completedChapters={completedChapters}
                  updatedChapters={updatedChapters}
                  handleToggleChapterLock={handleToggleChapterLock}
                  handleSelectChapter={handleSelectChapter}
                  handleSelectSection={handleSelectSection}
                  handleInputChange={handleInputChange}
                  handleBusinessRulesChange={handleBusinessRulesChange}
                  handleAttachmentsChange={handleAttachmentsChange}
                  handleNavigateSection={handleNavigateSection}
                  schedulePersistence={schedulePersistence}
                  currentUser={currentUser}
                  cachedPrototype={cachedPrototype}
                  onSavePrototypeArtifact={handleSavePrototypeArtifact}
                  onApplyAiBlueprint={handleApplyAiBlueprint}
                />
              </ProtectedRoute>
            } 
          />

          {/* Profile & Settings (Protected) */}
          <Route 
            path="/profile" 
            element={
              <ProtectedRoute user={currentUser}>
                <div className="min-h-screen bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] flex flex-col font-sans">
                  <Navbar />
                  <main className="flex-1">
                    <MyAccount />
                  </main>
                  <Footer />
                </div>
              </ProtectedRoute>
            } 
          />

          {/* Workspace & Utility Full-Page Views (Replacing All Modals) */}
          <Route
            path="/settings"
            element={
              <div className="min-h-screen bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] flex flex-col font-sans">
                <Navbar />
                <main className="flex-1">
                  <PreferencesPage
                    largeTextMode={largeTextMode}
                    onToggleLargeTextMode={toggleLargeTextMode}
                    currentUser={currentUser}
                  />
                </main>
                <Footer />
              </div>
            }
          />
          <Route
            path="/templates"
            element={
              <div className="min-h-screen bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] flex flex-col font-sans">
                <Navbar />
                <main className="flex-1">
                  <TemplatesPage onApplyTemplate={handleApplyPrdTemplate} />
                </main>
                <Footer />
              </div>
            }
          />
          <Route
            path="/backup"
            element={
              <div className="min-h-screen bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] flex flex-col font-sans">
                <Navbar />
                <main className="flex-1">
                  <BackupPage
                    formInputs={formInputs}
                    lockedChapters={project.lockedChapters}
                    cachedPrototypeHtml={cachedPrototype?.html}
                    isGuestMode={Boolean(currentUser?.isAnonymous)}
                  />
                </main>
                <Footer />
              </div>
            }
          />
          <Route
            path="/export"
            element={
              <div className="min-h-screen bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] flex flex-col font-sans">
                <Navbar />
                <main className="flex-1">
                  <ExportSpecPage
                    plan={plan}
                    formInputs={formInputs}
                    lockedChapters={project.lockedChapters}
                    updatedChapters={updatedChapters}
                    cachedPrototypeHtml={cachedPrototype?.html}
                  />
                </main>
                <Footer />
              </div>
            }
          />
          <Route
            path="/create-account"
            element={
              <div className="min-h-screen bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] flex flex-col font-sans">
                <Navbar />
                <main className="flex-1">
                  <CreateAccountPage />
                </main>
                <Footer />
              </div>
            }
          />
          <Route
            path="/logout"
            element={
              <ProtectedRoute user={currentUser}>
                <div className="min-h-screen bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] flex flex-col font-sans">
                  <Navbar />
                  <main className="flex-1">
                    <LogoutPage currentUser={currentUser} onConfirmLogout={handleLogout} />
                  </main>
                  <Footer />
                </div>
              </ProtectedRoute>
            }
          />

          {/* Legal & Informational Pages */}
          <Route path="/terms" element={<div className="min-h-screen bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] flex flex-col font-sans"><Navbar /><main className="flex-1"><TermsOfService /></main><Footer /></div>} />
          <Route path="/license" element={<div className="min-h-screen bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] flex flex-col font-sans"><Navbar /><main className="flex-1"><OpenSourceLicensePage /></main><Footer /></div>} />
          <Route path="/privacy" element={<div className="min-h-screen bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] flex flex-col font-sans"><Navbar /><main className="flex-1"><PrivacyPolicy /></main><Footer /></div>} />
          <Route path="/ai-policy" element={<div className="min-h-screen bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] flex flex-col font-sans"><Navbar /><main className="flex-1"><AIPolicyPage /></main><Footer /></div>} />
          <Route path="/community-terms" element={<div className="min-h-screen bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] flex flex-col font-sans"><Navbar /><main className="flex-1"><CommunityTermsPage /></main><Footer /></div>} />
          <Route path="/cookies" element={<div className="min-h-screen bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] flex flex-col font-sans"><Navbar /><main className="flex-1"><CookiePolicyPage /></main><Footer /></div>} />
          <Route path="/about" element={<div className="min-h-screen bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] flex flex-col font-sans"><Navbar /><main className="flex-1"><About /></main><Footer /></div>} />
          <Route path="/contact" element={<div className="min-h-screen bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] flex flex-col font-sans"><Navbar /><main className="flex-1"><Contact /></main><Footer /></div>} />
          <Route path="/support" element={<div className="min-h-screen bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] flex flex-col font-sans"><Navbar /><main className="flex-1"><CustomerService /></main><Footer /></div>} />
          <Route path="/community" element={<div className="min-h-screen bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] flex flex-col font-sans"><Navbar /><main className="flex-1"><Community /></main><Footer /></div>} />
          <Route path="/blog" element={<div className="min-h-screen bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] flex flex-col font-sans"><Navbar /><main className="flex-1"><BlogPage /></main><Footer /></div>} />
          <Route path="/dev-notes" element={<div className="min-h-screen bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] flex flex-col font-sans"><Navbar /><main className="flex-1"><DevNotesPage /></main><Footer /></div>} />
          <Route path="/" element={<LandingPage />} />
          <Route path="/welcome" element={<LandingPage />} />
          <Route path="/landing" element={<LandingPage />} />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>

      <Suspense fallback={null}>
        <OnboardingTutorial />
      </Suspense>
      </StudioHeaderProvider>
    </SitePlanProvider>
  );
}
