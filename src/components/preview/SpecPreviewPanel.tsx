import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { 
  FileCode, RefreshCw, ExternalLink, 
  Copy, Check, ChevronLeft, ChevronRight,
  Monitor, Tablet, Smartphone, Search, FileDown,
  Code, Database, Layers, CheckCheck, Bot, RotateCcw,
  SlidersHorizontal, ArrowRight, Sparkles, Trash2, AlertTriangle,
  LayoutDashboard, Play, FileText, Network, Code2, Download,
  ArrowLeft, X, Settings, CheckCircle2, Inbox, Ban, Users, User, Shield
} from 'lucide-react';
import CodeMirror, { EditorView } from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { html as htmlLang } from '@codemirror/lang-html';
import { SitePlan, FormInputEntity, CachedPrototypeArtifact } from '../../types';
import {
  compileStandalonePrototypeHtml,
  generatePrototypePrompt,
  PreviewStateMode,
  PreviewRoleMode,
} from '../../lib/prototypeCompiler';
import {
  generateDomainPrototypeWithAi,
  computePrototypeSpecSignature,
  checkPrototypeReadiness,
} from '../../lib/domainPrototypeGenerator';
import { compileMarkdownBundle, getMarkdownDocsList, MarkdownDocInfo } from '../../lib/markdownBundleCompiler';
import { generatePlaybookVibePrompt } from '../../lib/executionPlaybook';
import {
  IMMUTABLE_CONSTRAINT_START,
  IMMUTABLE_CONSTRAINT_END,
  getSectionBusinessRules,
  hasMeaningfulRuleContent,
} from '../../lib/businessRulesSerializer';
import { GOGUMA_CHAPTERS } from '../../lib/chapterData';
import { getDocImpactStatus } from '../../lib/specImpact';
import { stripHtmlToPlainText, extractProjectTitleFromInput } from '../../lib/documentAttachmentParser';
import {
  parseDataColumnsInput,
  translateColumnsToSchema,
  resolveMultiEntitySchemas,
  compileMultiEntityTypeScript,
  compileMultiEntitySqlDdl,
  compileMultiEntityRestApi,
} from '../../lib/schemaTranslator';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';
import VisualSitemap from './VisualSitemap';
import LiveBlueprintView from './LiveBlueprintView';
import { TermBadge } from '../guide/TermBadge';
import { Tooltip } from '../guide/Tooltip';

interface SpecPreviewPanelProps {
  plan: SitePlan;
  formInputs?: Record<string, FormInputEntity>;
  currentChapter: number;
  largeTextMode?: boolean;
  width?: number;
  onSelectChapter?: (chapterId: number) => void;
  onSelectSection?: (sectionKey: string) => void;
  lockedChapters?: number[];
  updatedChapters?: Set<number>;
  cachedPrototype?: CachedPrototypeArtifact | null;
  onSavePrototypeArtifact?: (artifact: CachedPrototypeArtifact | null) => void;
  onOpenAiArchitect?: () => void;
}

type PreviewTab = 'blueprint' | 'prototype' | 'docs' | 'sitemap' | 'devhub';
type ViewportMode = 'desktop' | 'tablet' | 'mobile';
type DevHubSubTab = 'typescript' | 'html' | 'sql' | 'api' | 'prompt';

export const SpecPreviewPanel: React.FC<SpecPreviewPanelProps> = ({
  plan,
  formInputs,
  currentChapter,
  largeTextMode = false,
  width,
  onSelectChapter,
  onSelectSection,
  lockedChapters = [],
  updatedChapters,
  cachedPrototype = null,
  onSavePrototypeArtifact,
  onOpenAiArchitect,
}) => {
  const navigate = useNavigate();
  const { theme } = useTheme();
  const { language, pick } = useLanguage();
  const [activeTab, setActiveTab] = useState<PreviewTab>('blueprint');
  const [viewportMode, setViewportMode] = useState<ViewportMode>(() =>
    plan.metadata?.platform === 'APP' ? 'mobile' : 'desktop'
  );
  useEffect(() => {
    const formType = plan.metadata?.appProfile?.formType;
    if (formType === 'mobile_hybrid' || formType === 'mobile_native' || plan.metadata?.platform === 'APP') {
      setViewportMode('mobile');
    } else if (formType === 'desktop_app' || formType === 'web_responsive' || formType === 'web_pwa' || plan.metadata?.platform === 'WEB') {
      setViewportMode('desktop');
    }
  }, [plan.metadata?.platform, plan.metadata?.appProfile?.formType]);
  const [devHubSubTab, setDevHubSubTab] = useState<DevHubSubTab>('typescript');
  const [codeOverrides, setCodeOverrides] = useState<Partial<Record<DevHubSubTab, string>>>({});
  const [copiedDevHub, setCopiedDevHub] = useState<string | null>(null);
  const [selectedDocId, setSelectedDocId] = useState<string>('00_EXECUTION_PLAYBOOK');
  const [docFilterQuery, setDocFilterQuery] = useState<string>('');
  const [docViewMode, setDocViewMode] = useState<'formatted' | 'raw'>('formatted');
  const [copiedDoc, setCopiedDoc] = useState(false);
  const [copiedVibePrompt, setCopiedVibePrompt] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [previewState, setPreviewState] = useState<PreviewStateMode>('default');
  const [previewRole, setPreviewRole] = useState<PreviewRoleMode>('user');
  const [showStateTester, setShowStateTester] = useState(false);
  const [isGeneratingPrototype, setIsGeneratingPrototype] = useState(false);
  const [prototypeError, setPrototypeError] = useState<string | null>(null);
  const [localGeneratedPrototype, setLocalGeneratedPrototype] = useState<CachedPrototypeArtifact | null>(null);
  const iframeRef = React.useRef<HTMLIFrameElement>(null);
  const previewStateRef = React.useRef<PreviewStateMode>(previewState);
  previewStateRef.current = previewState;
  const previewRoleRef = React.useRef<PreviewRoleMode>(previewRole);
  previewRoleRef.current = previewRole;
  const currentChapterRef = React.useRef<number>(currentChapter);
  currentChapterRef.current = currentChapter;

  const activeCachedPrototype = cachedPrototype ?? localGeneratedPrototype;

  // Trigger pulse glow animation inside the prototype when plan updates
  React.useEffect(() => {
    setIsSyncing(true);
    const timer = setTimeout(() => {
      setIsSyncing(false);
      if (iframeRef.current?.contentWindow) {
        iframeRef.current.contentWindow.postMessage({ type: 'GOGUMA_TRIGGER_PULSE' }, '*');
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [plan]);

  // Instantly synchronize Preview State Switcher to the live iframe without mutating IndexedDB
  React.useEffect(() => {
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage(
        { type: 'GOGUMA_SET_PREVIEW_STATE', previewState, previewRole },
        '*'
      );
    }
  }, [previewState, previewRole]);

  // Sync active left chapter into the live prototype without full iframe reload
  React.useEffect(() => {
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage(
        { type: 'GOGUMA_SET_ACTIVE_CHAPTER', currentChapter },
        '*'
      );
    }
  }, [currentChapter]);

  // Allow clicking empty prompt blocks inside the prototype to jump straight to the matching left section
  React.useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'GOGUMA_FOCUS_CHAPTER') {
        const chId = Number(event.data.chapterId);
        if (!Number.isNaN(chId) && chId >= 1) {
          onSelectChapter?.(chId);
          if (typeof event.data.sectionKey === 'string' && event.data.sectionKey.trim()) {
            setTimeout(() => onSelectSection?.(event.data.sectionKey), 0);
          }
        }
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onSelectChapter, onSelectSection]);

  const handleIframeLoad = () => {
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage(
        {
          type: 'GOGUMA_SET_PREVIEW_STATE',
          previewState: previewStateRef.current,
          previewRole: previewRoleRef.current,
        },
        '*'
      );
      iframeRef.current.contentWindow.postMessage(
        {
          type: 'GOGUMA_SET_ACTIVE_CHAPTER',
          currentChapter: currentChapterRef.current,
        },
        '*'
      );
    }
  };

  const currentSpecSignature = useMemo(
    () => computePrototypeSpecSignature(plan, formInputs),
    [plan, formInputs]
  );

  const prototypeReadiness = useMemo(
    () => checkPrototypeReadiness(plan, formInputs),
    [plan, formInputs]
  );

  const isPrototypeStale = Boolean(
    activeCachedPrototype?.html &&
      activeCachedPrototype.specSignature &&
      activeCachedPrototype.specSignature !== currentSpecSignature
  );

  const handleGenerateAiPrototype = async () => {
    if (isGeneratingPrototype) return;
    setPrototypeError(null);
    setIsGeneratingPrototype(true);
    try {
      const result = await generateDomainPrototypeWithAi({
        plan,
        formInputs,
        lockedChapters,
        language,
      });
      setLocalGeneratedPrototype(result);
      onSavePrototypeArtifact?.(result);
      setCodeOverrides((prev) => {
        const next = { ...prev };
        delete next.html;
        return next;
      });
      setReloadKey((k) => k + 1);
    } catch (err: any) {
      setPrototypeError(
        err?.message ||
          pick({
            ko: '도메인 프로토타입 생성 중 오류가 발생했습니다.',
            en: 'Failed to generate domain prototype.',
            ja: 'ドメインプロトタイプ生成中にエラーが発生しました。',
            id: 'Gagal membuat prototipe domain.',
          })
      );
    } finally {
      setIsGeneratingPrototype(false);
    }
  };

  const handleClearAiPrototype = () => {
    setLocalGeneratedPrototype(null);
    onSavePrototypeArtifact?.(null);
    setPrototypeError(null);
    setCodeOverrides((prev) => {
      const next = { ...prev };
      delete next.html;
      return next;
    });
  };

  // 1. Compile standalone prototype HTML (uses cached AI prototype if generated, else zero-sample blueprint HTML)
  const prototypeHtml = useMemo(() => {
    return compileStandalonePrototypeHtml(plan, {
      formInputs,
      previewState: previewStateRef.current,
      previewRole: previewRoleRef.current,
      currentChapter: currentChapterRef.current,
      cachedPrototypeHtml: activeCachedPrototype?.html,
    });
  }, [plan, formInputs, reloadKey, activeCachedPrototype?.html]);

  // 2. Compile full 11-markdown bundle in real time
  const bundle = useMemo(() => {
    return compileMarkdownBundle(plan, formInputs, lockedChapters, activeCachedPrototype?.html);
  }, [plan, formInputs, lockedChapters, activeCachedPrototype?.html]);

  // 3. Document list for the 11-doc switcher (SSOT)
  const docsList = useMemo(() => {
    return getMarkdownDocsList(bundle);
  }, [bundle]);

  const filteredDocs = useMemo(() => {
    if (!docFilterQuery.trim()) return docsList;
    const q = docFilterQuery.toLowerCase();
    return docsList.filter(d => 
      d.filename.toLowerCase().includes(q) || 
      d.title.toLowerCase().includes(q) ||
      d.description.toLowerCase().includes(q)
    );
  }, [docsList, docFilterQuery]);

  const activeDoc: MarkdownDocInfo = useMemo(() => {
    return filteredDocs.find(d => d.id === selectedDocId) || filteredDocs[0] || docsList[0];
  }, [filteredDocs, docsList, selectedDocId]);

  const activeDocIndex = useMemo(() => {
    return docsList.findIndex(d => d.id === activeDoc.id);
  }, [docsList, activeDoc.id]);

  const formattedDocContent = useMemo(() => {
    const raw = activeDoc?.content || '';
    return raw
      .replaceAll(IMMUTABLE_CONSTRAINT_START, '')
      .replaceAll(IMMUTABLE_CONSTRAINT_END, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }, [activeDoc?.content]);

  // Handle previous/next doc navigation
  const handlePrevDoc = () => {
    if (activeDocIndex > 0) {
      setSelectedDocId(docsList[activeDocIndex - 1].id);
    }
  };

  const handleNextDoc = () => {
    if (activeDocIndex < docsList.length - 1) {
      setSelectedDocId(docsList[activeDocIndex + 1].id);
    }
  };

  // 4. Dynamic Dev Hub Code Synthesizers for Web/App Architecture (Multi-Entity SSOT, zero fake fallback)
  const resolvedEntities = useMemo(
    () =>
      resolveMultiEntitySchemas(plan, formInputs?.['4_data_columns']?.userRawInput || '', {
        reservedCamelKeys: ['id', 'status', 'createdAt', 'updatedAt'],
        reservedSnakeKeys: ['id', 'status', 'created_at', 'updated_at'],
      }),
    [plan, formInputs]
  );

  const parsedSchemaFields = useMemo(() => {
    if (resolvedEntities.length > 0) {
      return resolvedEntities.flatMap((ent) => ent.fields);
    }
    const rawFields = parseDataColumnsInput(formInputs?.['4_data_columns']?.userRawInput || '');
    if (rawFields.length === 0) return [];
    return translateColumnsToSchema(rawFields, {
      reservedCamelKeys: ['id', 'status', 'createdAt', 'updatedAt'],
      reservedSnakeKeys: ['id', 'status', 'created_at', 'updated_at'],
    });
  }, [resolvedEntities, formInputs]);

  const domainContext = useMemo(() => {
    const projectName =
      extractProjectTitleFromInput(formInputs?.['1_project_name']?.userRawInput || '') ||
      extractProjectTitleFromInput(plan.metadata?.projectName || '') ||
      'App';
    const appProfile = plan.metadata?.appProfile;
    const formType = appProfile?.formType || (plan.metadata?.platform === 'APP' ? 'mobile_hybrid' : 'web_responsive');
    const pwaSupport = appProfile?.pwaSupport || 'none';
    const rawStack = stripHtmlToPlainText(formInputs?.['7_stack_requirements']?.userRawInput || '');
    const rawSecurity = stripHtmlToPlainText(formInputs?.['7_data_sovereignty']?.userRawInput || '');
    const rawMilestones = stripHtmlToPlainText(formInputs?.['8_milestone_phases']?.userRawInput || '');
    const rawRollout = stripHtmlToPlainText(formInputs?.['8_rollout_readiness']?.userRawInput || '');
    const pages = plan.navigation?.pageStructure || [];

    const isLocalFirst =
      pwaSupport === 'offline_first' ||
      formType === 'desktop_app' ||
      rawStack.toLowerCase().includes('indexeddb') ||
      rawStack.toLowerCase().includes('local-first') ||
      rawStack.toLowerCase().includes('로컬 우선');

    const stackSummary =
      rawStack.split('\n')[0]?.trim() ||
      (isLocalFirst
        ? 'React + TypeScript + IndexedDB (Local-First)'
        : 'React + TypeScript + RESTful API');

    const securitySummary =
      rawSecurity.split('\n')[0]?.trim() ||
      'TLS Encryption · RBAC Access Control';

    const milestoneLines = rawMilestones
      .split(/\n+/)
      .map(l => l.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter(Boolean)
      .slice(0, 5);

    const collectedRules: Array<{ sectionTitle: string; when: string; then: string }> = [];
    if (formInputs) {
      for (const ch of GOGUMA_CHAPTERS) {
        for (const sec of ch.sections) {
          const rules = getSectionBusinessRules(formInputs[`${ch.id}_${sec.key}`]).filter(hasMeaningfulRuleContent);
          for (const r of rules) {
            collectedRules.push({
              sectionTitle: sec.title,
              when: stripHtmlToPlainText(r.when),
              then: stripHtmlToPlainText(r.then),
            });
          }
        }
      }
    }

    const domainCorpus = `${projectName} ${pages.map(p => `${p.name} ${p.route || ''}`).join(' ')} ${parsedSchemaFields.map(f => f.label).join(' ')}`.toLowerCase();
    let resourceSlug = resolvedEntities[0]?.tableName || 'items';
    if (!resolvedEntities[0]?.tableName) {
      if (domainCorpus.includes('예약') || domainCorpus.includes('booking') || domainCorpus.includes('reservation')) resourceSlug = 'bookings';
      else if (domainCorpus.includes('주문') || domainCorpus.includes('order')) resourceSlug = 'orders';
      else if (domainCorpus.includes('고객') || domainCorpus.includes('회원') || domainCorpus.includes('customer') || domainCorpus.includes('crm')) resourceSlug = 'customers';
      else if (domainCorpus.includes('일정') || domainCorpus.includes('스케줄') || domainCorpus.includes('schedule')) resourceSlug = 'schedules';
      else if (domainCorpus.includes('상담') || domainCorpus.includes('문의') || domainCorpus.includes('ticket')) resourceSlug = 'tickets';
      else if (domainCorpus.includes('재고') || domainCorpus.includes('상품') || domainCorpus.includes('inventory')) resourceSlug = 'inventories';
      else if (domainCorpus.includes('정산') || domainCorpus.includes('결제') || domainCorpus.includes('invoice')) resourceSlug = 'invoices';
    }

    return {
      projectName,
      formType,
      pwaSupport,
      isLocalFirst,
      stackSummary,
      securitySummary,
      milestoneLines,
      hasRolloutGate: rawRollout.trim().length > 0,
      collectedRules,
      resourceSlug,
      pages,
    };
  }, [plan, formInputs, parsedSchemaFields, resolvedEntities]);

  const generatedTypeScript = useMemo(() => {
    return compileMultiEntityTypeScript(resolvedEntities, {
      projectName: domainContext.projectName,
      formType: domainContext.formType,
      pwaSupport: domainContext.pwaSupport,
      stackSummary: domainContext.stackSummary,
      securitySummary: domainContext.securitySummary,
      domainRuleCount: domainContext.collectedRules.length,
      isLocalFirst: domainContext.isLocalFirst,
      pages: domainContext.pages,
      milestoneLines: domainContext.milestoneLines,
    });
  }, [domainContext, resolvedEntities]);

  const generatedSqlDdl = useMemo(() => {
    return compileMultiEntitySqlDdl(resolvedEntities, {
      projectName: domainContext.projectName,
      formType: domainContext.formType,
      stackSummary: domainContext.stackSummary,
      securitySummary: domainContext.securitySummary,
      domainRuleCount: domainContext.collectedRules.length,
      isLocalFirst: domainContext.isLocalFirst,
    });
  }, [domainContext, resolvedEntities]);

  const generatedApiRoutes = useMemo(() => {
    const {
      projectName,
      isLocalFirst,
      resourceSlug,
      collectedRules,
      pages,
    } = domainContext;

    const authMode = isLocalFirst
      ? pick({
          ko: '로컬 IndexedDB · 동기화 토큰',
          en: 'Local IndexedDB · Sync Token',
          ja: 'ローカル IndexedDB · 同期トークン',
          id: 'IndexedDB Lokal · Token Sinkron',
        })
      : 'Bearer Session / JWT';

    const entityRoutes = compileMultiEntityRestApi(resolvedEntities, {
      projectName,
      isLocalFirst,
      authMode,
      ruleCount: collectedRules.length,
      pages,
    });

    const screenDerivedRoutes = pages
      .filter(p => p.route && p.route !== '/' && !p.route.includes(resourceSlug))
      .slice(0, 2)
      .map(p => {
        const cleanRoute = p.route?.startsWith('/') ? p.route : `/${p.route}`;
        return {
          method: 'GET' as const,
          path: `/api/v1${cleanRoute}`,
          summary: `${p.name} — ${stripHtmlToPlainText(p.purpose || p.script || '') || '화면 데이터 조회'}`,
          auth: authMode,
          status: '200 OK',
        };
      });

    return [
      ...entityRoutes,
      ...screenDerivedRoutes,
    ];
  }, [domainContext, resolvedEntities, pick]);

  const handleCopyDevHubCode = async (content: string, key: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedDevHub(key);
      setTimeout(() => setCopiedDevHub(null), 2000);
    } catch (e) {
      console.error('Failed to copy Dev Hub code', e);
    }
  };

  // Copy current active markdown doc
  const handleCopyCurrentDoc = async () => {
    try {
      await navigator.clipboard.writeText(activeDoc.content);
      setCopiedDoc(true);
      setTimeout(() => setCopiedDoc(false), 2000);
    } catch (e) {
      console.error('Failed to copy document', e);
    }
  };

  // One-click Copy Vibe-Coding Prompt distilled from 00_EXECUTION_PLAYBOOK.md
  const handleCopyVibeCodingPrompt = async () => {
    try {
      const prompt = generatePlaybookVibePrompt({ plan, formInputs, lockedChapters });
      await navigator.clipboard.writeText(prompt);
      setCopiedVibePrompt(true);
      setTimeout(() => setCopiedVibePrompt(false), 2500);
    } catch (e) {
      console.error('Failed to copy vibe-coding prompt', e);
    }
  };

  // Download active single markdown file
  const handleDownloadCurrentDoc = () => {
    const blob = new Blob([activeDoc.content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeDoc.filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const activePromptText = useMemo(
    () => generatePrototypePrompt(plan, formInputs, lockedChapters, Boolean(activeCachedPrototype?.html)),
    [plan, formInputs, lockedChapters, activeCachedPrototype?.html]
  );

  const docImpactMap = useMemo(() => {
    const map: Record<string, 'updated' | 'locked' | 'idle'> = {};
    for (const d of docsList) {
      map[d.id] = getDocImpactStatus(d.id, formInputs, lockedChapters, updatedChapters);
    }
    return map;
  }, [docsList, formInputs, lockedChapters, updatedChapters]);

  const activeCodeValue = useMemo(() => {
    const overridden = codeOverrides[devHubSubTab];
    if (overridden !== undefined) return overridden;
    switch (devHubSubTab) {
      case 'typescript':
        return generatedTypeScript;
      case 'html':
        return prototypeHtml;
      case 'sql':
        return generatedSqlDdl;
      case 'prompt':
        return activePromptText;
      default:
        return JSON.stringify(generatedApiRoutes, null, 2);
    }
  }, [codeOverrides, devHubSubTab, generatedTypeScript, prototypeHtml, generatedSqlDdl, activePromptText, generatedApiRoutes]);

  const editorialCodeMirrorTheme = useMemo(
    () =>
      EditorView.theme(
        {
          '&': {
            backgroundColor: theme.tokens.canvas,
            color: theme.tokens.inkPrimary,
            fontSize: '12.5px',
            fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
            height: '100%',
          },
          '.cm-scroller': {
            fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
            lineHeight: '1.7',
          },
          '.cm-content': {
            padding: '16px 0',
            caretColor: theme.tokens.inkPrimary,
          },
          '.cm-gutters': {
            backgroundColor: theme.tokens.stage,
            color: theme.tokens.inkMuted,
            borderRight: `1px solid ${theme.tokens.borderHairline}`,
            paddingRight: '4px',
          },
          '.cm-activeLineGutter': {
            backgroundColor: theme.tokens.subtle,
            color: theme.tokens.inkPrimary,
            fontWeight: '600',
          },
          '.cm-activeLine': {
            backgroundColor: theme.tokens.stage,
          },
          '.cm-selectionBackground, ::selection': {
            backgroundColor: `${theme.tokens.borderHairline} !important`,
          },
          '.cm-cursor': {
            borderLeftColor: theme.tokens.inkPrimary,
            borderLeftWidth: '2px',
          },
        },
        { dark: theme.isDark }
      ),
    [theme]
  );

  const codeMirrorExtensions = useMemo(() => {
    const base = [editorialCodeMirrorTheme, EditorView.lineWrapping];
    if (devHubSubTab === 'typescript') {
      return [...base, javascript({ typescript: true })];
    }
    if (devHubSubTab === 'html') {
      return [...base, htmlLang()];
    }
    return base;
  }, [devHubSubTab, editorialCodeMirrorTheme]);

  const effectivePrototypeHtml = codeOverrides.html !== undefined ? codeOverrides.html : prototypeHtml;

  const activeChapterMeta = useMemo(() => {
    const ch = GOGUMA_CHAPTERS.find(c => c.id === currentChapter);
    const title = ch?.title || pick({ ko: '서비스 기획', en: 'Service Plan', ja: 'サービス企画', id: 'Rencana Layanan' });
    const mirrorSummaryMap: Record<number, string> = {
      1: pick({ ko: '서비스명 · 목적 · 도메인 · 플랫폼 반영', en: 'Reflected: Name · Purpose · Domain · Platform', ja: '反映: サービス名・目的・ドメイン・形式', id: 'Tercermin: Nama · Tujuan · Domain · Platform' }),
      2: pick({ ko: '주요 사용자 · 해결 과제 반영', en: 'Reflected: Target Users · Needs', ja: '反映: 対象ユーザー・課題', id: 'Tercermin: Pengguna Target · Kebutuhan' }),
      3: pick({ ko: '핵심 기능 카드 · 이용 흐름 반영', en: 'Reflected: Core Features · User Flow', ja: '反映: 主要機能・利用フロー', id: 'Tercermin: Fitur Inti · Alur Pengguna' }),
      4: pick({ ko: '데이터 필드 · 입력 폼 · 규칙 검증 반영', en: 'Reflected: Data Fields · Form · Rules', ja: '反映: データ項目・入力フォーム・規則', id: 'Tercermin: Kolom Data · Formulir · Aturan' }),
      5: pick({ ko: '브랜드 컬러 · 화면 분위기 반영', en: 'Reflected: Theme Colors · Mood', ja: '反映: カラー・雰囲気', id: 'Tercermin: Warna Tema · Suasana' }),
      6: pick({ ko: '상단 메뉴 · 화면 구조도 반영', en: 'Reflected: Navigation · Screen Map', ja: '反映: メニュー・画面構造図', id: 'Tercermin: Navigasi · Peta Layar' }),
      7: pick({ ko: '기술 스택 · 보안 · API/DB 코드 반영', en: 'Reflected: Tech Stack · Security · Code', ja: '反映: 技術スタック・セキュリティ・コード', id: 'Tercermin: Stack · Keamanan · Kode' }),
      8: pick({ ko: '개발 일정 · 출시 기준 반영', en: 'Reflected: Roadmap · Release Gates', ja: '反映: ロードマップ・リリース基準', id: 'Tercermin: Peta Jalan · Kriteria Rilis' }),
      9: pick({ ko: '전체 기획 사양서 · 검수 기준 반영', en: 'Reflected: Full Spec Bundle · QA Criteria', ja: '反映: 全体仕様書・検収基準', id: 'Tercermin: Bundel Spek · Kriteria QA' }),
    };
    return {
      num: String(currentChapter).padStart(2, '0'),
      title,
      mirrorSummary: mirrorSummaryMap[currentChapter] || mirrorSummaryMap[1],
    };
  }, [currentChapter, pick]);

  // Open standalone prototype in new tab
  const handleOpenStandalone = () => {
    const htmlToOpen =
      codeOverrides.html !== undefined
        ? codeOverrides.html
        : activeCachedPrototype?.html || prototypeHtml;
    const blob = new Blob([htmlToOpen], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
  };

  return (
    <aside 
      style={width ? { width: `${width}px` } : undefined}
      className={`${width ? '' : 'w-full'} h-full flex flex-col bg-[var(--theme-stage)] p-4 sm:p-6 gap-3 shrink-0 select-none text-[var(--theme-ink-primary)] font-sans overflow-hidden`}
      aria-label={pick({ ko: '실시간 기획 청사진 및 기획 사양서', en: 'Live Blueprint & Spec Docs', ja: 'リアルタイム設計図＆仕様書', id: 'Blueprint Langsung & Dokumen Spek' })}
    >
      {/* Flat 5-Tab Editorial Underline Switcher (Icon + Tooltip) */}
      <div className="flex items-center justify-between gap-4 shrink-0 border-b border-[var(--theme-border-hairline)] overflow-x-auto no-scrollbar">
        <div role="tablist" className="inline-flex items-center gap-1.5 sm:gap-2 pb-1">
          {(
            [
              {
                id: 'blueprint',
                label: pick({ ko: '라이브 청사진', en: 'Live Blueprint', ja: 'ライブ設計図', id: 'Blueprint Langsung' }),
                Icon: LayoutDashboard,
              },
              {
                id: 'prototype',
                label: pick({ ko: 'AI 시뮬레이션', en: 'AI Simulation', ja: 'AIシミュレーション', id: 'Simulasi AI' }),
                Icon: Play,
              },
              {
                id: 'docs',
                label: pick({ ko: '기획 사양서', en: 'Spec Docs', ja: '企画仕様書', id: 'Dokumen Spek' }),
                Icon: FileText,
              },
              {
                id: 'sitemap',
                label: pick({ ko: '화면 구조도', en: 'Screen Map', ja: '画面構造図', id: 'Peta Layar' }),
                Icon: Network,
              },
              {
                id: 'devhub',
                label: pick({ ko: '개발 코드 · 프롬프트', en: 'Code & Prompt', ja: '開発コード・プロンプト', id: 'Kode & Prompt' }),
                Icon: Code2,
              },
            ] as const
          ).map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            const tooltipLabel =
              id === 'blueprint' && isSyncing
                ? `${label} · ${pick({ ko: '반영 중', en: 'Syncing', ja: '反映中', id: 'Sinkron' })}`
                : label;
            return (
              <Tooltip key={id} content={tooltipLabel}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={tooltipLabel}
                  onClick={() => setActiveTab(id)}
                  className={`relative w-9 h-8 flex items-center justify-center rounded-[2px] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                    isActive
                      ? 'text-[var(--theme-ink-strong)] bg-[var(--theme-canvas)]'
                      : 'text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)]'
                  }`}
                >
                  <Icon size={15} />
                  {id === 'blueprint' && isSyncing && (
                    <span
                      className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[var(--theme-seal)] animate-pulse"
                      aria-hidden="true"
                    />
                  )}
                  {isActive && (
                    <span className="absolute -bottom-1 left-0 right-0 h-[2px] bg-[var(--theme-ink-strong)]" />
                  )}
                </button>
              </Tooltip>
            );
          })}
        </div>

        <Tooltip
          content={pick({
            ko: '전체 산출물 및 프롬프트 내보내기',
            en: 'Export bundle & prompts',
            ja: '成果物・プロンプト出力',
            id: 'Ekspor bundel & prompt',
          })}
        >
          <button
            type="button"
            onClick={() => navigate('/export')}
            aria-label={pick({
              ko: '전체 산출물 및 프롬프트 내보내기',
              en: 'Export bundle & prompts',
              ja: '成果物・プロンプト出力',
              id: 'Ekspor bundel & prompt',
            })}
            className="w-8 h-8 mb-1 flex items-center justify-center rounded-[2px] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:bg-[var(--theme-canvas)] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
          >
            <Download size={14} />
          </button>
        </Tooltip>
      </div>

      {/* Left ↔ Right Live Sync Context Strip */}
      <div className="px-3 py-1.5 rounded-[2px] bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <span className="font-mono font-semibold text-[var(--theme-ink-strong)] tabular-nums shrink-0">
            {activeChapterMeta.num}
          </span>
          <span className="font-medium text-[var(--theme-ink-primary)] truncate">
            {activeChapterMeta.title}
          </span>
          <ArrowRight size={11} className="text-[var(--theme-ink-muted)] shrink-0" />
          <span className="text-[var(--theme-ink-secondary)] truncate">
            {activeChapterMeta.mirrorSummary}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {(activeTab === 'blueprint' || activeTab === 'prototype') && currentChapter === 6 && (
            <Tooltip content={pick({ ko: '화면 구조도 보기', en: 'Open Screen Map', ja: '画面構造図', id: 'Lihat Peta Layar' })}>
              <button
                type="button"
                onClick={() => setActiveTab('sitemap')}
                aria-label={pick({ ko: '화면 구조도 보기', en: 'Open Screen Map', ja: '画面構造図', id: 'Lihat Peta Layar' })}
                className="w-6 h-6 flex items-center justify-center rounded-[2px] text-[var(--theme-ink-strong)] hover:bg-[var(--theme-stage)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
              >
                <Network size={13} />
              </button>
            </Tooltip>
          )}
          {(activeTab === 'blueprint' || activeTab === 'prototype') && (currentChapter === 4 || currentChapter === 7) && (
            <Tooltip content={pick({ ko: '코드 · DB 스키마 보기', en: 'View Code & Schema', ja: 'コード・DB設計', id: 'Lihat Kode & Skema' })}>
              <button
                type="button"
                onClick={() => setActiveTab('devhub')}
                aria-label={pick({ ko: '코드 · DB 스키마 보기', en: 'View Code & Schema', ja: 'コード・DB設計', id: 'Lihat Kode & Skema' })}
                className="w-6 h-6 flex items-center justify-center rounded-[2px] text-[var(--theme-ink-strong)] hover:bg-[var(--theme-stage)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
              >
                <Code2 size={13} />
              </button>
            </Tooltip>
          )}
          {(activeTab === 'blueprint' || activeTab === 'prototype') && (currentChapter === 8 || currentChapter === 9) && (
            <Tooltip content={pick({ ko: '사양서 보기', en: 'View Specs', ja: '仕様書を見る', id: 'Lihat Spek' })}>
              <button
                type="button"
                onClick={() => setActiveTab('docs')}
                aria-label={pick({ ko: '사양서 보기', en: 'View Specs', ja: '仕様書を見る', id: 'Lihat Spek' })}
                className="w-6 h-6 flex items-center justify-center rounded-[2px] text-[var(--theme-ink-strong)] hover:bg-[var(--theme-stage)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
              >
                <FileText size={13} />
              </button>
            </Tooltip>
          )}
          {activeTab !== 'blueprint' && (
            <Tooltip content={pick({ ko: '라이브 청사진 보기', en: 'Live Blueprint', ja: 'ライブ設計図', id: 'Blueprint Langsung' })}>
              <button
                type="button"
                onClick={() => setActiveTab('blueprint')}
                aria-label={pick({ ko: '라이브 청사진 보기', en: 'Live Blueprint', ja: 'ライブ設計図', id: 'Blueprint Langsung' })}
                className="w-6 h-6 flex items-center justify-center rounded-[2px] text-[var(--theme-ink-strong)] hover:bg-[var(--theme-stage)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
              >
                <LayoutDashboard size={13} />
              </button>
            </Tooltip>
          )}
        </div>
      </div>

      {/* Exhibition Piece Surface */}
      <div className="flex-1 min-h-0 w-full bg-[var(--theme-elevated)] rounded-[2px] border border-[var(--theme-border-hairline)] overflow-hidden relative flex flex-col">
        {/* TAB 0: Zero-Fake-Sample Live Blueprint (Default) */}
        {activeTab === 'blueprint' && (
          <LiveBlueprintView
            plan={plan}
            formInputs={formInputs}
            currentChapter={currentChapter}
            lockedChapters={lockedChapters}
            onSelectChapter={onSelectChapter}
            onSelectSection={onSelectSection}
            onOpenPrototypeTab={() => setActiveTab('prototype')}
            onOpenSitemapTab={() => setActiveTab('sitemap')}
            onOpenAiArchitect={onOpenAiArchitect}
            hasCachedPrototype={Boolean(activeCachedPrototype?.html)}
          />
        )}

        {/* TAB 1: On-Demand AI Domain Simulation */}
        {activeTab === 'prototype' && (
          <div className="w-full h-full flex flex-col">
            {!activeCachedPrototype?.html && codeOverrides.html === undefined ? (
              <div className="flex-1 overflow-y-auto custom-scroll bg-[var(--theme-stage)] p-6 sm:p-10 flex items-center justify-center">
                <div className="max-w-lg w-full bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] rounded-[2px] p-6 sm:p-8 space-y-6">
                  <div className="space-y-2">
                    <div className="text-[11px] font-mono font-semibold text-[var(--theme-ink-muted)]">
                      {pick({
                        ko: '온디맨드 도메인 시뮬레이션',
                        en: 'ON-DEMAND DOMAIN SIMULATION',
                        ja: 'オンデマンド・ドメインシミュレーション',
                        id: 'SIMULASI DOMAIN ON-DEMAND',
                      })}
                    </div>
                    <h3 className="text-lg font-bold tracking-tight text-[var(--theme-ink-strong)]">
                      {pick({
                        ko: '현재 기획안으로 전용 도메인 프로토타입 생성',
                        en: 'Generate a Domain-Tailored Prototype from Your Plan',
                        ja: '現在の企画案から専用ドメインプロトタイプを生成',
                        id: 'Buat Prototipe Domain Khusus dari Rencana Anda',
                      })}
                    </h3>
                    <p className="text-xs text-[var(--theme-ink-secondary)] leading-relaxed">
                      {pick({
                        ko: '미리 만들어진 가짜 CRUD 샘플을 띄우지 않습니다. Ch.01~Ch.06에 입력하신 서비스 목적, 기능, 데이터 필드, 비즈니스 규칙을 바탕으로 AI가 해당 도메인 전용 화면과 상태 흐름을 생성해 캐싱합니다.',
                        en: 'No generic placeholder CRUD templates are shown. When triggered, AI synthesizes an interactive HTML prototype with screens, states, and domain-authentic flows derived directly from Ch.01–Ch.06.',
                        ja: '固定のダミーCRUDテンプレートは使いません。Ch.01〜Ch.06の入力内容をもとに、AIがドメイン専用の画面と状態遷移をHTMLで生成・キャッシュします。',
                        id: 'Tanpa templat CRUD palsu. AI menghasilkan prototipe HTML interaktif sesuai domain berdasarkan input Bab 01–06 dan menyimpannya di cache.',
                      })}
                    </p>
                  </div>

                  <div className="p-4 rounded-[2px] bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[var(--theme-ink-strong)]">
                        {pick({ ko: '반영될 기획 요소', en: 'Included Specification Context', ja: '反映される企画要素', id: 'Konteks Spesifikasi' })}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--theme-ink-muted)] tabular-nums">
                        {prototypeReadiness.filledSignals.length} / 6
                      </span>
                    </div>
                    {prototypeReadiness.filledSignals.length > 0 ? (
                      <div className="text-[11px] text-[var(--theme-ink-primary)] leading-relaxed">
                        {prototypeReadiness.filledSignals.join(' · ')}
                      </div>
                    ) : (
                      <div className="text-[11px] text-[var(--theme-ink-muted)]">
                        {pick({
                          ko: '아직 입력된 기획 항목이 없습니다. 좌측 Ch.01에서 서비스 명칭이나 아이디어를 먼저 입력해 주세요.',
                          en: 'No planning inputs detected yet. Add a service title or idea in Chapter 01 first.',
                          ja: 'まだ入力された企画項目がありません。左側のCh.01でサービス名や概要を入力してください。',
                          id: 'Belum ada input. Masukkan nama atau ide layanan di Bab 01 terlebih dahulu.',
                        })}
                      </div>
                    )}
                    {prototypeReadiness.missingHints.length > 0 && prototypeReadiness.filledSignals.length > 0 && (
                      <div className="text-[11px] text-[var(--theme-ink-muted)] pt-1 border-t border-[var(--theme-border-hairline)]">
                        {pick({ ko: '미입력 항목:', en: 'Optional missing:', ja: '未入力:', id: 'Belum diisi:' })}{' '}
                        {prototypeReadiness.missingHints.join(' · ')}
                      </div>
                    )}
                  </div>

                  {prototypeError && (
                    <div className="p-3.5 rounded-[2px] border border-[var(--theme-danger)] bg-[var(--theme-danger-bg)] text-[var(--theme-danger)] text-xs flex items-center justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                        <p className="font-medium leading-relaxed">{prototypeError}</p>
                      </div>
                      <Tooltip content={pick({ ko: 'AI 환경 설정 열기', en: 'Open AI Settings', ja: 'AI設定を開く', id: 'Buka Pengaturan AI' })}>
                        <button
                          type="button"
                          onClick={() => navigate('/settings')}
                          aria-label={pick({ ko: 'AI 환경 설정 열기', en: 'Open AI Settings', ja: 'AI設定を開く', id: 'Buka Pengaturan AI' })}
                          className="w-7 h-7 shrink-0 flex items-center justify-center rounded-[2px] border border-[var(--theme-danger)] bg-[var(--theme-canvas)] text-[var(--theme-danger)] hover:opacity-80 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-danger)]"
                        >
                          <Settings size={13} />
                        </button>
                      </Tooltip>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <Tooltip content={pick({ ko: '청사진 계속 작성', en: 'Back to Blueprint', ja: '設計図に戻る', id: 'Kembali ke Blueprint' })}>
                      <button
                        type="button"
                        onClick={() => setActiveTab('blueprint')}
                        aria-label={pick({ ko: '청사진 계속 작성', en: 'Back to Blueprint', ja: '設計図に戻る', id: 'Kembali ke Blueprint' })}
                        className="w-9 h-9 rounded-[2px] border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] hover:border-[var(--theme-ink-strong)] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                      >
                        <ArrowLeft size={14} />
                      </button>
                    </Tooltip>

                    <Tooltip
                      content={
                        isGeneratingPrototype
                          ? pick({ ko: '도메인 시뮬레이션 생성 중...', en: 'Generating Prototype...', ja: 'プロトタイプ生成中...', id: 'Membuat Prototipe...' })
                          : pick({ ko: '현재 기획안으로 도메인 프로토타입 생성', en: 'Generate Domain Prototype', ja: '現在の企画案でプロトタイプ生成', id: 'Buat Prototipe Domain' })
                      }
                    >
                      <button
                        type="button"
                        onClick={handleGenerateAiPrototype}
                        disabled={isGeneratingPrototype || !prototypeReadiness.ready}
                        aria-label={pick({ ko: '현재 기획안으로 도메인 프로토타입 생성', en: 'Generate Domain Prototype', ja: '現在の企画案でプロトタイプ生成', id: 'Buat Prototipe Domain' })}
                        className="w-9 h-9 rounded-[2px] bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] text-[var(--theme-btn-text)] hover:text-[var(--theme-hover-text)] disabled:opacity-45 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                      >
                        {isGeneratingPrototype ? (
                          <RefreshCw size={14} className="animate-spin" />
                        ) : (
                          <Sparkles size={14} />
                        )}
                      </button>
                    </Tooltip>
                  </div>
                </div>
              </div>
            ) : (
              <div className="w-full h-full flex flex-col">
                {prototypeError && (
                  <div className="px-4 py-2 bg-[var(--theme-danger-bg)] border-b border-[var(--theme-danger)] text-[var(--theme-danger)] text-xs flex items-center justify-between gap-2 shrink-0">
                    <span>{prototypeError}</span>
                    <Tooltip content={pick({ ko: '닫기', en: 'Dismiss', ja: '閉じる', id: 'Tutup' })}>
                      <button
                        type="button"
                        onClick={() => setPrototypeError(null)}
                        aria-label={pick({ ko: '닫기', en: 'Dismiss', ja: '閉じる', id: 'Tutup' })}
                        className="w-6 h-6 flex items-center justify-center rounded-[2px] hover:bg-[var(--theme-canvas)] cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-danger)]"
                      >
                        <X size={13} />
                      </button>
                    </Tooltip>
                  </div>
                )}
            {/* Clean Planner-Focused Toolbar */}
            <div className="px-4 py-2 bg-[var(--theme-stage)] border-b border-[var(--theme-border-hairline)] flex flex-col gap-2 shrink-0 no-print">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Left: Viewport Switcher */}
                <div className="flex items-center gap-2">
                  <div className="inline-flex items-center p-0.5 bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] rounded-[2px]">
                    {(
                      [
                        { id: 'desktop', label: pick({ ko: '데스크톱', en: 'Desktop', ja: 'PC', id: 'Desktop' }), Icon: Monitor },
                        { id: 'tablet', label: pick({ ko: '태블릿', en: 'Tablet', ja: 'タブレット', id: 'Tablet' }), Icon: Tablet },
                        { id: 'mobile', label: pick({ ko: '모바일', en: 'Mobile', ja: 'モバイル', id: 'Seluler' }), Icon: Smartphone },
                      ] as const
                    ).map(({ id, label, Icon }) => (
                      <Tooltip key={id} content={label}>
                        <button
                          type="button"
                          onClick={() => setViewportMode(id)}
                          aria-label={label}
                          className={`w-7 h-7 rounded-[2px] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                            viewportMode === id
                              ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                              : 'text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)]'
                          }`}
                        >
                          <Icon size={13} />
                        </button>
                      </Tooltip>
                    ))}
                  </div>
                </div>

                {/* Right: Regenerate AI Prototype, Clear, State Simulation Toggle & Window Actions */}
                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  <Tooltip
                    content={
                      isGeneratingPrototype
                        ? pick({ ko: '재생성 중...', en: 'Regenerating...', ja: '再生成中...', id: 'Membuat ulang...' })
                        : isPrototypeStale
                        ? pick({ ko: '기획 변경됨 · 최신 기획안으로 다시 생성', en: 'Spec Changed · Regenerate AI Prototype', ja: '企画変更 · AI再生成', id: 'Spek Berubah · Buat Ulang AI' })
                        : pick({ ko: '최신 기획안으로 도메인 프로토타입 다시 생성', en: 'Regenerate prototype from latest spec', ja: '最新企画でプロトタイプを再生成', id: 'Buat ulang prototipe dari spek terbaru' })
                    }
                  >
                    <button
                      type="button"
                      onClick={handleGenerateAiPrototype}
                      disabled={isGeneratingPrototype || !prototypeReadiness.ready}
                      aria-label={pick({ ko: 'AI 다시 생성', en: 'Regenerate AI', ja: 'AI再生成', id: 'Buat Ulang AI' })}
                      className={`w-7 h-7 rounded-[2px] border inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                        isPrototypeStale
                          ? 'bg-[var(--theme-btn-bg)] text-[var(--theme-btn-text)] border-[var(--theme-ink-strong)]'
                          : 'bg-[var(--theme-canvas)] border-[var(--theme-border-hairline)] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:border-[var(--theme-border-strong)]'
                      }`}
                    >
                      <Sparkles size={13} className={isGeneratingPrototype ? 'animate-spin' : ''} />
                    </button>
                  </Tooltip>

                  <Tooltip content={pick({ ko: '캐시된 AI 프로토타입 비우기', en: 'Clear cached prototype', ja: 'キャッシュをクリア', id: 'Hapus cache prototipe' })}>
                    <button
                      type="button"
                      onClick={handleClearAiPrototype}
                      aria-label={pick({ ko: '캐시된 AI 프로토타입 비우기', en: 'Clear cached prototype', ja: 'キャッシュをクリア', id: 'Hapus cache prototipe' })}
                      className="w-7 h-7 rounded-[2px] bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-danger)] hover:border-[var(--theme-danger)] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-danger)]"
                    >
                      <Trash2 size={13} />
                    </button>
                  </Tooltip>

                  <Tooltip content={pick({ ko: '동작 테스트 (데이터 없음 · 오류 차단 · 권한별 화면)', en: 'Test States (empty, blocked, and role states)', ja: '動作テスト (空状態・エラー・権限別)', id: 'Uji Kondisi (kosong, error, dan peran)' })}>
                    <button
                      type="button"
                      onClick={() => setShowStateTester(prev => !prev)}
                      aria-label={pick({ ko: '동작 테스트', en: 'Test States', ja: '動作テスト', id: 'Uji Kondisi' })}
                      className={`relative w-7 h-7 rounded-[2px] border inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                        showStateTester || previewState !== 'default'
                          ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border-[var(--theme-ink-strong)]'
                          : 'bg-[var(--theme-canvas)] border-[var(--theme-border-hairline)] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:border-[var(--theme-border-strong)]'
                      }`}
                    >
                      <SlidersHorizontal size={13} />
                      {previewState !== 'default' && (
                        <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[var(--theme-seal)]" aria-hidden="true" />
                      )}
                    </button>
                  </Tooltip>

                  <Tooltip content={pick({ ko: '미리보기 새로고침', en: 'Reload preview', ja: 'プレビュー再読込', id: 'Muat ulang pratinjau' })}>
                    <button
                      type="button"
                      onClick={() => setReloadKey(k => k + 1)}
                      aria-label={pick({ ko: '미리보기 새로고침', en: 'Reload preview', ja: 'プレビュー再読込', id: 'Muat ulang pratinjau' })}
                      className="w-7 h-7 rounded-[2px] bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:border-[var(--theme-border-strong)] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                    >
                      <RefreshCw size={13} />
                    </button>
                  </Tooltip>

                  <Tooltip content={pick({ ko: '새 창에서 크게 보기', en: 'Open in new window', ja: '新しいウィンドウで開く', id: 'Buka di jendela baru' })}>
                    <button
                      type="button"
                      onClick={handleOpenStandalone}
                      aria-label={pick({ ko: '새 창에서 크게 보기', en: 'Open in new window', ja: '新しいウィンドウで開く', id: 'Buka di jendela baru' })}
                      className="w-7 h-7 rounded-[2px] bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:border-[var(--theme-border-strong)] transition-colors inline-flex items-center justify-center cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                    >
                      <ExternalLink size={13} />
                    </button>
                  </Tooltip>
                </div>
              </div>

              {(showStateTester || previewState !== 'default') && (
                <div className="pt-2 border-t border-[var(--theme-border-hairline)] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[var(--theme-ink-muted)] whitespace-nowrap">
                      {pick({ ko: '상황별 화면 확인:', en: 'Scenario:', ja: '状況別テスト:', id: 'Skenario:' })}
                    </span>
                    <div className="inline-flex items-center p-0.5 bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] rounded-[2px]">
                      {(
                        [
                          { id: 'default', label: pick({ ko: '기본 화면', en: 'Normal', ja: '通常', id: 'Normal' }), Icon: CheckCircle2 },
                          { id: 'empty', label: pick({ ko: '데이터 없음', en: 'Empty', ja: 'データなし', id: 'Kosong' }), Icon: Inbox },
                          { id: 'error', label: pick({ ko: '규칙 차단', en: 'Blocked', ja: 'ルール遮断', id: 'Diblokir' }), Icon: Ban },
                          { id: 'role', label: pick({ ko: '권한 비교', en: 'Roles', ja: '権限比較', id: 'Peran' }), Icon: Users },
                        ] as const
                      ).map(({ id, label, Icon }) => {
                        const isActive = previewState === id;
                        return (
                          <Tooltip key={id} content={label}>
                            <button
                              type="button"
                              onClick={() => setPreviewState(id)}
                              aria-label={label}
                              className={`w-7 h-7 rounded-[2px] flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                                isActive
                                  ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                                  : 'text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)]'
                              }`}
                            >
                              <Icon size={13} />
                            </button>
                          </Tooltip>
                        );
                      })}
                    </div>

                    {previewState === 'role' && (
                      <div className="inline-flex items-center p-0.5 bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] rounded-[2px]">
                        <Tooltip content={pick({ ko: '일반 사용자', en: 'User', ja: '一般', id: 'User' })}>
                          <button
                            type="button"
                            onClick={() => setPreviewRole('user')}
                            aria-label={pick({ ko: '일반 사용자', en: 'User', ja: '一般', id: 'User' })}
                            className={`w-7 h-7 rounded-[2px] flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                              previewRole === 'user'
                                ? 'bg-[var(--theme-btn-bg)] text-[var(--theme-btn-text)]'
                                : 'text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)]'
                            }`}
                          >
                            <User size={13} />
                          </button>
                        </Tooltip>
                        <Tooltip content={pick({ ko: '관리자', en: 'Admin', ja: '管理者', id: 'Admin' })}>
                          <button
                            type="button"
                            onClick={() => setPreviewRole('admin')}
                            aria-label={pick({ ko: '관리자', en: 'Admin', ja: '管理者', id: 'Admin' })}
                            className={`w-7 h-7 rounded-[2px] flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                              previewRole === 'admin'
                                ? 'bg-[var(--theme-btn-bg)] text-[var(--theme-btn-text)]'
                                : 'text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)]'
                            }`}
                          >
                            <Shield size={13} />
                          </button>
                        </Tooltip>
                      </div>
                    )}
                  </div>

                  <span className="text-[11px] text-[var(--theme-ink-muted)]">
                    {previewState === 'default'
                      ? pick({ ko: '작성한 기획 내용이 반영된 일반 화면입니다.', en: 'Standard view reflecting your plan.', ja: '企画内容が反映された通常画面です。', id: 'Tampilan normal dari rencana Anda.' })
                      : previewState === 'empty'
                      ? pick({ ko: '등록된 데이터가 0건일 때 안내 화면을 확인합니다.', en: 'Checks how screens guide users with 0 records.', ja: 'データ0件時の案内表示を確認します。', id: 'Melihat tampilan saat data masih 0.' })
                      : previewState === 'error'
                      ? pick({ ko: '04 비즈니스 규칙 위반으로 작업이 차단되는 경우를 확인합니다.', en: 'Simulates blocking actions when business rules fail.', ja: '業務ルール違反時のブロック表示を確認します。', id: 'Simulasi pemblokiran saat aturan dilanggar.' })
                      : pick({ ko: '일반 사용자와 관리자에게 보이는 기능 차이를 비교합니다.', en: 'Compares available actions by user role.', ja: '一般ユーザーと管理者の操作権限を比較します。', id: 'Bandingkan akses pengguna biasa vs admin.' })}
                  </span>
                </div>
              )}
            </div>

            {/* Live Iframe Canvas */}
            <div className={`flex-1 overflow-auto flex items-center justify-center ${
              viewportMode === 'desktop' ? 'bg-[#FFFFFF]' : 'bg-[var(--theme-stage)] p-4 sm:p-6'
            }`}>
              {viewportMode === 'desktop' ? (
                <iframe
                  ref={iframeRef}
                  key={reloadKey}
                  onLoad={handleIframeLoad}
                  srcDoc={effectivePrototypeHtml}
                  title="Interactive Prototype Preview"
                  sandbox="allow-scripts allow-forms allow-modals"
                  className="w-full h-full border-0 bg-[#FFFFFF]"
                />
              ) : viewportMode === 'tablet' ? (
                <div className="w-[768px] max-w-full h-full max-h-[960px] rounded-[2px] border border-[var(--theme-border-strong)] shadow-[0_12px_32px_-8px_rgba(0,0,0,0.18)] overflow-hidden bg-[#FFFFFF] flex flex-col">
                  <iframe
                    ref={iframeRef}
                    key={reloadKey}
                    onLoad={handleIframeLoad}
                    srcDoc={effectivePrototypeHtml}
                    title="Tablet Prototype Preview"
                    sandbox="allow-scripts allow-forms allow-modals"
                    className="w-full flex-1 border-0 bg-[#FFFFFF]"
                  />
                </div>
              ) : (
                <div className="w-[390px] max-w-full h-[780px] max-h-full rounded-[24px] border-[5px] border-[var(--theme-ink-primary)] shadow-[0_16px_40px_-8px_rgba(0,0,0,0.22)] overflow-hidden bg-[#FFFFFF] flex flex-col">
                  <iframe
                    ref={iframeRef}
                    key={reloadKey}
                    onLoad={handleIframeLoad}
                    srcDoc={effectivePrototypeHtml}
                    title="Mobile Prototype Preview"
                    sandbox="allow-scripts allow-forms allow-modals"
                    className="w-full flex-1 border-0 bg-[#FFFFFF]"
                  />
                </div>
              )}
            </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: 11-Doc Markdown Specification Reader (Single Selector + Formatted Editorial Sheet) */}
        {activeTab === 'docs' && (
          <div className="w-full h-full flex flex-col bg-[var(--theme-canvas)]">
            <div className="px-4 sm:px-5 py-2.5 bg-[var(--theme-stage)] border-b border-[var(--theme-border-hairline)] flex flex-wrap items-center justify-between gap-2 shrink-0 no-print">
              <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                <div className="relative w-32 sm:w-40 shrink-0">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--theme-ink-muted)]" />
                  <input
                    type="text"
                    value={docFilterQuery}
                    onChange={(e) => setDocFilterQuery(e.target.value)}
                    placeholder={pick({ ko: '문서 검색...', en: 'Filter specs...', ja: '仕様書検索...', id: 'Cari spek...' })}
                    className="w-full pl-8 pr-2.5 py-1.5 text-xs font-sans bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] rounded-[2px] text-[var(--theme-ink-primary)] placeholder-[var(--theme-ink-muted)] focus:outline-none focus:border-[var(--theme-ink-strong)]"
                  />
                </div>

                <select
                  value={activeDoc.id}
                  onChange={(e) => setSelectedDocId(e.target.value)}
                  className="flex-1 min-h-[32px] text-xs font-sans bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] rounded-[2px] px-3 py-1.5 text-[var(--theme-ink-primary)] focus:outline-none focus:border-[var(--theme-ink-strong)] truncate cursor-pointer"
                >
                  {filteredDocs.length === 0 ? (
                    <option value={activeDoc.id}>
                      {pick({ ko: '일치하는 사양서 없음', en: 'No matching specs', ja: '一致する仕様書なし', id: 'Tidak ada spek cocok' })}
                    </option>
                  ) : (
                    filteredDocs.map((doc) => {
                      const status = docImpactMap[doc.id] || 'idle';
                      const statusSuffix =
                        status === 'locked'
                          ? ` · ${pick({ ko: '잠금', en: 'Locked', ja: 'ロック', id: 'Terkunci' })}`
                          : status === 'updated'
                          ? ` · ${pick({ ko: '갱신됨', en: 'Updated', ja: '更新済', id: 'Diperbarui' })}`
                          : '';
                      const numLabel = doc.docNumber === 0 ? '00' : doc.docNumber <= 11 ? String(doc.docNumber).padStart(2, '0') : '★';
                      return (
                        <option key={doc.id} value={doc.id}>
                          {numLabel}. {doc.title} ({doc.filename}){statusSuffix}
                        </option>
                      );
                    })
                  )}
                </select>

                <div className="flex items-center gap-1 shrink-0">
                  <Tooltip content={pick({ ko: '이전 사양서', en: 'Previous spec', ja: '前の仕様書', id: 'Dokumen sebelumnya' })}>
                    <button
                      type="button"
                      onClick={handlePrevDoc}
                      disabled={activeDocIndex <= 0}
                      aria-label={pick({ ko: '이전 사양서', en: 'Previous spec', ja: '前の仕様書', id: 'Dokumen sebelumnya' })}
                      className="w-7 h-7 flex items-center justify-center rounded-[2px] text-[var(--theme-ink-secondary)] bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)] hover:text-[var(--theme-ink-strong)] disabled:opacity-35 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                    >
                      <ChevronLeft size={13} />
                    </button>
                  </Tooltip>
                  <span className="text-[11px] font-sans text-[var(--theme-ink-secondary)] px-1 tabular-nums whitespace-nowrap">
                    {activeDocIndex + 1}/{docsList.length}
                  </span>
                  <Tooltip content={pick({ ko: '다음 사양서', en: 'Next spec', ja: '次の仕様書', id: 'Dokumen berikutnya' })}>
                    <button
                      type="button"
                      onClick={handleNextDoc}
                      disabled={activeDocIndex >= docsList.length - 1}
                      aria-label={pick({ ko: '다음 사양서', en: 'Next spec', ja: '次の仕様書', id: 'Dokumen berikutnya' })}
                      className="w-7 h-7 flex items-center justify-center rounded-[2px] text-[var(--theme-ink-secondary)] bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)] hover:text-[var(--theme-ink-strong)] disabled:opacity-35 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                    >
                      <ChevronRight size={13} />
                    </button>
                  </Tooltip>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="inline-flex items-center p-0.5 bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] rounded-[2px]">
                  <Tooltip content={pick({ ko: '문서 보기', en: 'Formatted', ja: '整形表示', id: 'Terformat' })}>
                    <button
                      type="button"
                      onClick={() => setDocViewMode('formatted')}
                      aria-label={pick({ ko: '문서 보기', en: 'Formatted', ja: '整形表示', id: 'Terformat' })}
                      className={`w-7 h-7 rounded-[2px] flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                        docViewMode === 'formatted'
                          ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                          : 'text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)]'
                      }`}
                    >
                      <FileText size={13} />
                    </button>
                  </Tooltip>
                  <Tooltip content={pick({ ko: '원문', en: 'Raw', ja: '原文', id: 'Mentah' })}>
                    <button
                      type="button"
                      onClick={() => setDocViewMode('raw')}
                      aria-label={pick({ ko: '원문', en: 'Raw', ja: '原文', id: 'Mentah' })}
                      className={`w-7 h-7 rounded-[2px] flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                        docViewMode === 'raw'
                          ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                          : 'text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)]'
                      }`}
                    >
                      <Code size={13} />
                    </button>
                  </Tooltip>
                </div>

                <Tooltip content={pick({ ko: '이 사양서 파일 저장 (.md)', en: 'Download this spec (.md)', ja: 'この仕様書を保存 (.md)', id: 'Unduh spesifikasi (.md)' })}>
                  <button
                    type="button"
                    onClick={handleDownloadCurrentDoc}
                    aria-label={pick({ ko: '이 사양서 파일 저장 (.md)', en: 'Download this spec (.md)', ja: 'この仕様書を保存 (.md)', id: 'Unduh spesifikasi (.md)' })}
                    className="w-7 h-7 flex items-center justify-center rounded-[2px] bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:border-[var(--theme-ink-strong)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                  >
                    <FileDown size={13} />
                  </button>
                </Tooltip>

                <Tooltip
                  content={
                    copiedVibePrompt
                      ? pick({ ko: '바이브 프롬프트 복사됨', en: 'Copied Vibe Prompt', ja: 'コピー済', id: 'Disalin' })
                      : pick({ ko: '바이브코딩 프롬프트 복사', en: 'Copy Vibe Prompt', ja: 'プロンプトコピー', id: 'Salin Prompt' })
                  }
                >
                  <button
                    type="button"
                    onClick={handleCopyVibeCodingPrompt}
                    aria-label={pick({ ko: '바이브코딩 프롬프트 복사', en: 'Copy Vibe Prompt', ja: 'プロンプトコピー', id: 'Salin Prompt' })}
                    className="w-7 h-7 flex items-center justify-center rounded-[2px] bg-[var(--theme-subtle)] hover:bg-[var(--theme-btn-bg)] hover:text-[var(--theme-btn-text)] text-[var(--theme-ink-primary)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                  >
                    {copiedVibePrompt ? <Check size={13} /> : <Bot size={13} />}
                  </button>
                </Tooltip>

                <Tooltip
                  content={
                    copiedDoc
                      ? pick({ ko: '문서 복사됨', en: 'Copied Spec', ja: 'コピー済', id: 'Disalin' })
                      : pick({ ko: '현재 사양서 복사', en: 'Copy Current Spec', ja: '仕様書をコピー', id: 'Salin Dokumen' })
                  }
                >
                  <button
                    type="button"
                    onClick={handleCopyCurrentDoc}
                    aria-label={pick({ ko: '현재 사양서 복사', en: 'Copy Current Spec', ja: '仕様書をコピー', id: 'Salin Dokumen' })}
                    className="w-7 h-7 flex items-center justify-center rounded-[2px] bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)] text-[var(--theme-ink-primary)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                  >
                    {copiedDoc ? <Check size={13} className="text-[var(--theme-success)]" /> : <Copy size={13} />}
                  </button>
                </Tooltip>
              </div>
            </div>

            {/* Editorial Document Reader: Fixed Crisp Hanji White Paper Sheet (#FFFFFF / #111111) */}
            <div
              data-paper-fixed="true"
              className="paper-sheet flex-1 overflow-y-auto px-6 sm:px-10 py-8 bg-[#FFFFFF] text-[#111111] custom-scroll"
            >
              <div className="max-w-3xl mx-auto space-y-6">
                <div className="pb-4 border-b border-[#E4E2DC] space-y-1.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-[#52524E] min-w-0">
                      <span className="font-mono text-[#111111] font-medium shrink-0">{activeDoc.relativePath}</span>
                      <span className="text-[#CBC8BF] shrink-0" aria-hidden="true">·</span>
                      <span className="truncate">{activeDoc.description}</span>
                    </div>
                    {docImpactMap[activeDoc.id] && docImpactMap[activeDoc.id] !== 'idle' && (
                      <span
                        className={`text-[11px] font-medium whitespace-nowrap shrink-0 ${
                          docImpactMap[activeDoc.id] === 'locked'
                            ? 'text-[#8A5314]'
                            : 'text-[#1F5132]'
                        }`}
                      >
                        {docImpactMap[activeDoc.id] === 'locked'
                          ? pick({ ko: '잠금 보호됨', en: 'Locked', ja: 'ロック保護', id: 'Terkunci' })
                          : pick({ ko: '최신 반영됨', en: 'Updated', ja: '最新反映', id: 'Diperbarui' })}
                      </span>
                    )}
                  </div>
                </div>

                {docViewMode === 'raw' ? (
                  <pre className="whitespace-pre-wrap leading-[1.8] text-[#1C1C1A] font-mono text-xs sm:text-[13px] select-text">
                    {activeDoc.content}
                  </pre>
                ) : (
                  <div className="select-text text-[#2B2B29] text-[13.5px] leading-[1.8] space-y-4">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      components={{
                        h1: ({ children }) => (
                          <h1 className="text-xl sm:text-[22px] font-bold tracking-tight text-[#0A0A0C] pb-2.5 border-b border-[#E4E2DC] mt-2 mb-4">
                            {children}
                          </h1>
                        ),
                        h2: ({ children }) => (
                          <h2 className="text-base sm:text-[17px] font-bold tracking-tight text-[#0A0A0C] pt-4 pb-1.5 border-b border-[#E4E2DC] mt-6 mb-3">
                            {children}
                          </h2>
                        ),
                        h3: ({ children }) => (
                          <h3 className="text-sm sm:text-[15px] font-semibold text-[#111111] mt-5 mb-2">
                            {children}
                          </h3>
                        ),
                        h4: ({ children }) => (
                          <h4 className="text-[13.5px] font-semibold text-[#111111] mt-4 mb-1.5">
                            {children}
                          </h4>
                        ),
                        p: ({ children }) => (
                          <p className="text-[13.5px] leading-[1.8] text-[#2B2B29] my-2.5">
                            {children}
                          </p>
                        ),
                        ul: ({ children }) => (
                          <ul className="list-disc pl-5 space-y-1.5 my-2.5 text-[13.5px] leading-[1.75] text-[#2B2B29]">
                            {children}
                          </ul>
                        ),
                        ol: ({ children }) => (
                          <ol className="list-decimal pl-5 space-y-1.5 my-2.5 text-[13.5px] leading-[1.75] text-[#2B2B29]">
                            {children}
                          </ol>
                        ),
                        li: ({ children }) => (
                          <li className="leading-[1.75] pl-0.5">{children}</li>
                        ),
                        blockquote: ({ children }) => (
                          <blockquote className="my-4 px-4 py-3 bg-[#F6F5F1] border border-[#E4E2DC] rounded-[2px] text-[#2B2B29] text-[13px] leading-[1.75]">
                            {children}
                          </blockquote>
                        ),
                        hr: () => <hr className="my-6 border-t border-[#E4E2DC]" />,
                        strong: ({ children }) => (
                          <strong className="font-semibold text-[#0A0A0C]">{children}</strong>
                        ),
                        table: ({ children }) => (
                          <div className="my-4 overflow-x-auto border border-[#E4E2DC] rounded-[2px]">
                            <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
                              {children}
                            </table>
                          </div>
                        ),
                        thead: ({ children }) => (
                          <thead className="bg-[#F6F5F1] border-b border-[#E4E2DC] text-[#111111] font-semibold">
                            {children}
                          </thead>
                        ),
                        tbody: ({ children }) => (
                          <tbody className="divide-y divide-[#E4E2DC]">{children}</tbody>
                        ),
                        tr: ({ children }) => (
                          <tr className="hover:bg-[#FAF9F6] transition-colors">{children}</tr>
                        ),
                        th: ({ children }) => (
                          <th className="px-3.5 py-2.5 font-semibold text-[#111111] whitespace-nowrap">
                            {children}
                          </th>
                        ),
                        td: ({ children }) => (
                          <td className="px-3.5 py-2.5 text-[#2B2B29] align-top tabular-nums">
                            {children}
                          </td>
                        ),
                        pre: ({ children }) => (
                          <pre className="my-4 p-4 bg-[#F6F5F1] border border-[#E4E2DC] rounded-[2px] overflow-x-auto text-[12px] leading-[1.7] text-[#111111] font-mono">
                            {children}
                          </pre>
                        ),
                        code: ({ className, children, ...props }) => {
                          const isBlock = Boolean(className);
                          if (isBlock) {
                            return (
                              <code className={`${className || ''} font-mono text-[12px] text-[#111111]`} {...props}>
                                {children}
                              </code>
                            );
                          }
                          return (
                            <code
                              className="px-1.5 py-0.5 bg-[#F6F5F1] border border-[#E4E2DC] rounded-[2px] font-mono text-[12px] text-[#111111]"
                              {...props}
                            >
                              {children}
                            </code>
                          );
                        },
                      }}
                    >
                      {formattedDocContent}
                    </ReactMarkdown>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Visual Sitemap & Real-time D3 Tree */}
        {activeTab === 'sitemap' && (
          <div className="w-full h-full flex flex-col overflow-hidden bg-[var(--theme-canvas)]">
            <VisualSitemap 
              plan={plan}
              formInputs={formInputs}
              onSelectChapter={onSelectChapter}
              onSelectSection={onSelectSection}
            />
          </div>
        )}

        {/* TAB 4: Code View & Execution Prompt (Theme-Aware CodeMirror + API Contracts) */}
        {activeTab === 'devhub' && (
          <div className="w-full h-full flex flex-col bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)]">
            <div className="px-4 sm:px-5 py-2.5 bg-[var(--theme-stage)] border-b border-[var(--theme-border-hairline)] flex flex-wrap items-center justify-between shrink-0 select-none gap-2">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'typescript', label: pick({ ko: '타입 · 스키마', en: 'TS & Zod', ja: '型・スキーマ', id: 'TS & Zod' }), Icon: Code },
                    { id: 'html', label: pick({ ko: '프로토타입 HTML', en: 'Prototype HTML', ja: 'HTML', id: 'HTML' }), Icon: FileCode },
                    { id: 'sql', label: pick({ ko: 'DB 스키마', en: 'SQL DDL', ja: 'SQL DDL', id: 'SQL DDL' }), Icon: Database },
                    { id: 'api', label: pick({ ko: 'API 명세', en: 'REST API', ja: 'API仕様', id: 'REST API' }), Icon: Layers },
                    { id: 'prompt', label: pick({ ko: 'AI 프롬프트', en: 'AI Prompt', ja: 'AIプロンプト', id: 'Prompt AI' }), Icon: Bot },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <Tooltip key={id} content={label}>
                    <button
                      type="button"
                      onClick={() => setDevHubSubTab(id)}
                      aria-label={label}
                      className={`w-7 h-7 rounded-[2px] transition-colors cursor-pointer flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                        devHubSubTab === id
                          ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                          : 'text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:bg-[var(--theme-canvas)]'
                      }`}
                    >
                      <Icon size={13} />
                    </button>
                  </Tooltip>
                ))}
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <div className="hidden xl:flex items-center gap-1 mr-1">
                  <TermBadge termId="Zod" />
                  <TermBadge termId="PostgreSQL" />
                  <TermBadge termId="REST_API" />
                </div>
                {devHubSubTab !== 'api' && codeOverrides[devHubSubTab] !== undefined && (
                  <Tooltip content={pick({ ko: '초기화 · 자동 생성 코드로 되돌리기', en: 'Reset to auto-generated code', ja: '自動生成コードに戻す', id: 'Kembalikan ke kode otomatis' })}>
                    <button
                      type="button"
                      onClick={() => {
                        setCodeOverrides(prev => {
                          const next = { ...prev };
                          delete next[devHubSubTab];
                          return next;
                        });
                      }}
                      aria-label={pick({ ko: '자동 생성 코드로 되돌리기', en: 'Reset to auto-generated code', ja: '自動生成コードに戻す', id: 'Kembalikan ke kode otomatis' })}
                      className="w-7 h-7 rounded-[2px] bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] hover:bg-[var(--theme-danger-bg)] hover:text-[var(--theme-danger)] text-[var(--theme-ink-secondary)] transition-colors flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-danger)]"
                    >
                      <RotateCcw size={13} />
                    </button>
                  </Tooltip>
                )}

                <Tooltip
                  content={
                    copiedDevHub === devHubSubTab
                      ? pick({ ko: '복사됨', en: 'Copied', ja: 'コピー済', id: 'Disalin' })
                      : pick({ ko: '코드 복사', en: 'Copy Code', ja: 'コードコピー', id: 'Salin Kode' })
                  }
                >
                  <button
                    type="button"
                    onClick={() => handleCopyDevHubCode(activeCodeValue, devHubSubTab)}
                    aria-label={pick({ ko: '코드 복사', en: 'Copy Code', ja: 'コードコピー', id: 'Salin Kode' })}
                    className="w-7 h-7 rounded-[2px] bg-[var(--theme-subtle)] hover:bg-[var(--theme-btn-bg)] hover:text-[var(--theme-btn-text)] text-[var(--theme-ink-primary)] transition-colors flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                  >
                    {copiedDevHub === devHubSubTab ? <CheckCheck size={13} /> : <Copy size={13} />}
                  </button>
                </Tooltip>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-hidden flex flex-col bg-[var(--theme-canvas)]">
              {devHubSubTab === 'api' ? (
                <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 custom-scroll">
                  <div className="flex items-center justify-between text-[var(--theme-ink-secondary)] text-xs pb-2.5 border-b border-[var(--theme-border-hairline)]">
                    <span className="font-sans font-semibold text-[var(--theme-ink-primary)]">
                      {pick({ ko: 'API 엔드포인트 계약 목록', en: 'API Endpoint Contracts', ja: 'APIエンドポイント契約', id: 'Kontrak Endpoint API' })}
                    </span>
                    <span className="font-sans text-[11px] text-[var(--theme-ink-muted)] tabular-nums">
                      {domainContext.isLocalFirst ? 'Local-First · Sync JSON' : 'RESTful · JSON'} · {generatedApiRoutes.length}
                    </span>
                  </div>
                  <div className="divide-y divide-[var(--theme-border-hairline)] border border-[var(--theme-border-hairline)] rounded-[2px] bg-[var(--theme-stage)]">
                    {generatedApiRoutes.map((api, idx) => (
                      <div key={idx} className="p-4 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className={`font-mono text-[11px] font-bold shrink-0 ${
                              api.method === 'GET' ? 'text-[var(--theme-ink-strong)]' :
                              api.method === 'POST' ? 'text-[var(--theme-success)]' :
                              api.method === 'PATCH' ? 'text-[var(--theme-warning)]' :
                              'text-[var(--theme-danger)]'
                            }`}>
                              {api.method}
                            </span>
                            <span className="font-mono text-xs font-semibold text-[var(--theme-ink-primary)] truncate">{api.path}</span>
                          </div>
                          <span className="text-[11px] font-mono tabular-nums text-[var(--theme-ink-muted)] shrink-0">{api.status}</span>
                        </div>
                        <p className="text-xs text-[var(--theme-ink-secondary)] leading-relaxed">{api.summary}</p>
                        <div className="text-[11px] font-sans text-[var(--theme-ink-muted)]">
                          {pick({ ko: '인증 방식', en: 'Auth', ja: '認証', id: 'Autentikasi' })}: {api.auth}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex-1 min-h-0 flex flex-col">
                  <div className="px-5 py-2 bg-[var(--theme-canvas)] border-b border-[var(--theme-border-hairline)] flex items-center justify-between text-[11px] font-sans text-[var(--theme-ink-muted)] shrink-0">
                    <span className="font-mono">
                      {devHubSubTab === 'typescript'
                        ? 'src/types/schema.ts'
                        : devHubSubTab === 'html'
                        ? 'prototype.html'
                        : devHubSubTab === 'sql'
                        ? 'migrations/0001_initial_schema.sql'
                        : '.cursorrules / CLAUDE.md'}
                    </span>
                    <span>
                      {devHubSubTab === 'typescript'
                        ? 'TypeScript 5.8 · Zod 3.x'
                        : devHubSubTab === 'html'
                        ? pick({ ko: '독립 실행형 프로토타입 HTML', en: 'Standalone Prototype HTML', ja: '単体実行プロトタイプ HTML', id: 'HTML Prototipe Mandiri' })
                        : devHubSubTab === 'sql'
                        ? 'PostgreSQL · SQLite / D1'
                        : pick({ ko: '바이브코딩 실행 프롬프트', en: 'Execution Prompt', ja: '実行プロンプト', id: 'Prompt Eksekusi' })}
                    </span>
                  </div>
                  <div className="flex-1 min-h-0 overflow-hidden">
                    <CodeMirror
                      value={activeCodeValue}
                      height="100%"
                      theme={theme.isDark ? 'dark' : 'light'}
                      extensions={codeMirrorExtensions}
                      editable={true}
                      onChange={(val) => {
                        setCodeOverrides(prev => ({ ...prev, [devHubSubTab]: val }));
                      }}
                      basicSetup={{
                        lineNumbers: true,
                        highlightActiveLineGutter: true,
                        highlightActiveLine: true,
                        foldGutter: true,
                      }}
                      className="h-full"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
