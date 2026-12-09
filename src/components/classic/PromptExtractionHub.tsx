import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSitePlan } from '../../contexts/SitePlanContext';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  Check,
  Terminal,
  Download,
  Copy,
  ExternalLink,
  FileCode,
  FolderArchive,
  Printer,
  ShieldAlert,
  Sparkles,
  Plus,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Settings,
  Bot,
  RefreshCw,
} from 'lucide-react';
import { Tooltip } from '../guide/Tooltip';
import { DomainBusinessRule, FormInputEntity } from '../../types';
import {
  compileMarkdownBundle,
  getMarkdownDocsList,
  MarkdownDocInfo,
} from '../../lib/markdownBundleCompiler';
import { generatePlaybookVibePrompt } from '../../lib/executionPlaybook';
import { getDocImpactStatus } from '../../lib/specImpact';
import { downloadBlueprintZip } from '../../lib/bundleZipDownloader';
import {
  compileStandalonePrototypeHtml,
  generatePrototypePrompt,
} from '../../lib/prototypeCompiler';
import {
  analyzeSpecGapsDeterministic,
  runAiEdgeCaseAudit,
  AiEdgeCaseFinding,
} from '../../lib/specGapAnalyzer';
import { generateEnvSpec } from '../../lib/envSpecGenerator';
import { resolveMultiEntitySchemas } from '../../lib/schemaTranslator';
import {
  getSectionBusinessRules,
  isChapterOrSectionLocked,
} from '../../lib/businessRulesSerializer';

export interface PromptExtractionHubProps {
  formInputs?: Record<string, FormInputEntity>;
  onBack?: () => void;
  onSave?: () => void;
  largeTextMode?: boolean;
  lockedChapters?: number[];
  updatedChapters?: Set<number>;
  cachedPrototypeHtml?: string;
  onSelectChapter?: (chapterId: number) => void;
  onSelectSection?: (sectionKey: string) => void;
  onBusinessRulesChange?: (
    chapterId: number,
    sectionKey: string,
    rules: DomainBusinessRule[]
  ) => void;
}

export default function PromptExtractionHub({
  formInputs,
  largeTextMode = false,
  lockedChapters = [],
  updatedChapters,
  cachedPrototypeHtml,
  onSelectChapter,
  onSelectSection,
  onBusinessRulesChange,
}: PromptExtractionHubProps) {
  const navigate = useNavigate();
  const { plan } = useSitePlan();
  const { language, pick } = useLanguage();

  const [activeDocId, setActiveDocId] = useState<string>('00_EXECUTION_PLAYBOOK');
  const [copiedDocId, setCopiedDocId] = useState<string | null>(null);
  const [copiedVibePrompt, setCopiedVibePrompt] = useState(false);
  const [copiedFirstPrompt, setCopiedFirstPrompt] = useState(false);
  const [copiedGoldenPrompt, setCopiedGoldenPrompt] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadDone, setDownloadDone] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  // Phase 4-3: AI Edge-Case Audit state
  const [isAuditingAi, setIsAuditingAi] = useState(false);
  const [aiAuditError, setAiAuditError] = useState<string | null>(null);
  const [aiFindings, setAiFindings] = useState<AiEdgeCaseFinding[]>([]);
  const [aiModelLabel, setAiModelLabel] = useState<string | null>(null);
  const [appliedFindingIds, setAppliedFindingIds] = useState<Set<string>>(new Set());

  const jumpTo = (chapterId: number, sectionKey?: string) => {
    onSelectChapter?.(chapterId);
    if (sectionKey) {
      setTimeout(() => onSelectSection?.(sectionKey), 0);
    }
  };

  // 1. Compile 11-Markdown bundle + .env.example
  const bundle = useMemo(() => {
    return compileMarkdownBundle(plan, formInputs, lockedChapters, cachedPrototypeHtml);
  }, [plan, formInputs, lockedChapters, cachedPrototypeHtml]);

  // 2. Docs list with metadata (SSOT)
  const docsList = useMemo(() => {
    return getMarkdownDocsList(bundle);
  }, [bundle]);

  const docImpactMap = useMemo(() => {
    const map: Record<string, 'updated' | 'locked' | 'idle'> = {};
    for (const d of docsList) {
      map[d.id] = getDocImpactStatus(d.id, formInputs, lockedChapters, updatedChapters);
    }
    return map;
  }, [docsList, formInputs, lockedChapters, updatedChapters]);

  const activeDoc: MarkdownDocInfo = useMemo(() => {
    return docsList.find((d) => d.id === activeDocId) || docsList[0];
  }, [docsList, activeDocId]);

  // Phase 4 Diagnostics: 0ms Gap Report + Env Spec + Multi-Entity summary
  const gapReport = useMemo(
    () => analyzeSpecGapsDeterministic(plan, formInputs, lockedChapters, language),
    [plan, formInputs, lockedChapters, language]
  );

  const envSpec = useMemo(() => generateEnvSpec(plan, formInputs), [plan, formInputs]);

  const resolvedEntities = useMemo(
    () =>
      resolveMultiEntitySchemas(plan, formInputs?.['4_data_columns']?.userRawInput || '', {
        reservedCamelKeys: ['id', 'status', 'createdAt', 'updatedAt'],
        reservedSnakeKeys: ['id', 'status', 'created_at', 'updated_at'],
      }),
    [plan, formInputs]
  );

  const isCh4RulesLocked = isChapterOrSectionLocked(
    4,
    'business_rules',
    formInputs,
    lockedChapters
  );

  // Golden Prompt for Cursor / Claude Code / Windsurf (Prototype-as-Spec 1:1 reverse engineering)
  const goldenPromptText = useMemo(() => {
    return generatePrototypePrompt(plan, formInputs, lockedChapters, Boolean(cachedPrototypeHtml));
  }, [plan, formInputs, lockedChapters, cachedPrototypeHtml]);

  // Quick kickoff instruction prompt
  const firstPromptText = useMemo(() => {
    const projName = plan.metadata?.projectName?.trim() || '웹 애플리케이션 프로젝트';
    return `안녕하세요! '${projName}' 웹 애플리케이션의 구현을 시작합니다.
프로젝트의 docs/ 디렉터리에 준비된 사양서 11종 중:
1. docs/04_SPEC.md (전체 화면 정보구조 및 기능 명세)
2. docs/06_DATA_SCHEMA.md (다중 엔터티 데이터베이스 모델 및 SQL/Zod 스키마)
3. docs/05_ARCH_CONSTITUTION.md (시스템 아키텍처 및 기술 스택 불변 규약)
4. docs/09_ENV_SETUP.md & .env.example (환경변수 및 외부 연동 구성)
를 면밀히 검토해 주세요.

그리고 prototype.html을 참고하여 메인 화면(대시보드 및 핵심 인터랙션 컴포넌트)을 구현해 주세요!`;
  }, [plan]);

  const handleRunAiAudit = async () => {
    if (isAuditingAi) return;
    setIsAuditingAi(true);
    setAiAuditError(null);
    try {
      const result = await runAiEdgeCaseAudit({
        plan,
        formInputs,
        lockedChapters,
        language,
      });
      setAiFindings(result.findings);
      setAiModelLabel(result.modelLabel);
    } catch (err: any) {
      setAiAuditError(
        err?.message ||
          pick({
            ko: 'AI 엣지 케이스 감사 요청에 실패했습니다. 환경 설정의 AI 연결 상태를 확인해 주세요.',
            en: 'AI edge-case audit failed. Verify your AI provider configuration in Settings.',
            ja: 'AIエッジケース監査に失敗しました。設定のAI接続をご確認ください。',
            id: 'Audit kasus tepi AI gagal. Periksa konfigurasi AI di Pengaturan.',
          })
      );
    } finally {
      setIsAuditingAi(false);
    }
  };

  const handleApplyEdgeCaseRule = (finding: AiEdgeCaseFinding) => {
    if (!onBusinessRulesChange || isCh4RulesLocked) return;
    const existing = getSectionBusinessRules(formInputs?.['4_business_rules']);
    const nextRule: DomainBusinessRule = {
      id: `rule_audit_${Date.now()}_${finding.id}`,
      when: finding.suggestedRule.when,
      then: finding.suggestedRule.then,
      exception: finding.suggestedRule.exception,
      isLocked: false,
    };
    onBusinessRulesChange(4, 'business_rules', [...existing, nextRule]);
    setAppliedFindingIds((prev) => {
      const next = new Set(prev);
      next.add(finding.id);
      return next;
    });
  };

  // Handle ZIP download
  const handleDownloadZip = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    setDownloadError(null);
    try {
      await downloadBlueprintZip(plan, formInputs, lockedChapters, cachedPrototypeHtml);
      setDownloadDone(true);
      setTimeout(() => setDownloadDone(false), 3000);
    } catch (e: any) {
      setDownloadError(
        pick({
          ko: 'ZIP 다운로드 중 오류가 발생했습니다: ',
          en: 'An error occurred during ZIP download: ',
          ja: 'ZIPダウンロード中にエラーが発生しました: ',
          id: 'Terjadi kesalahan saat mengunduh ZIP: ',
        }) +
          (e?.message ||
            pick({
              ko: '알 수 없는 오류',
              en: 'Unknown error',
              ja: '不明なエラー',
              id: 'Kesalahan tidak diketahui',
            }))
      );
    } finally {
      setIsDownloading(false);
    }
  };

  // Copy specific document
  const handleCopyDoc = async (doc: MarkdownDocInfo) => {
    try {
      await navigator.clipboard.writeText(doc.content);
      setCopiedDocId(doc.id);
      setTimeout(() => setCopiedDocId(null), 2000);
    } catch (e) {
      console.error('Failed to copy', e);
    }
  };

  // Copy first prompt
  const handleCopyFirstPrompt = async () => {
    try {
      await navigator.clipboard.writeText(firstPromptText);
      setCopiedFirstPrompt(true);
      setTimeout(() => setCopiedFirstPrompt(false), 2000);
    } catch (e) {
      console.error('Failed to copy', e);
    }
  };

  // Copy golden prompt
  const handleCopyGoldenPrompt = async () => {
    try {
      await navigator.clipboard.writeText(goldenPromptText);
      setCopiedGoldenPrompt(true);
      setTimeout(() => setCopiedGoldenPrompt(false), 2000);
    } catch (e) {
      console.error('Failed to copy golden prompt', e);
    }
  };

  // One-click Copy Vibe-Coding Prompt distilled from 00_EXECUTION_PLAYBOOK.md
  const handleCopyVibePrompt = async () => {
    try {
      const prompt = generatePlaybookVibePrompt({ plan, formInputs, lockedChapters });
      await navigator.clipboard.writeText(prompt);
      setCopiedVibePrompt(true);
      setTimeout(() => setCopiedVibePrompt(false), 2500);
    } catch (e) {
      console.error('Failed to copy vibe-coding prompt', e);
    }
  };

  // Open standalone prototype in new tab safely without window.open
  const handleOpenPrototype = () => {
    const html = compileStandalonePrototypeHtml(plan, { formInputs, cachedPrototypeHtml });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const projectName =
    plan.metadata?.projectName ||
    pick({ ko: '새 프로젝트', en: 'New Project', ja: '新規プロジェクト', id: 'Proyek Baru' });

  return (
    <div className="flex-1 flex flex-col space-y-14 pb-16 text-[var(--theme-ink-primary)]">
      {/* 1. Sejong Editorial Header & Metrics */}
      <div className="space-y-8">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[15px] sm:text-[16px] font-bold uppercase tracking-[0.16em] text-[var(--theme-ink-secondary)]">
            CHAPTER 09 · ARTIFACTS &amp; VIBE-CODING HUB
          </span>
        </div>

        <header className="border-t-2 border-t-[var(--theme-ink-strong)] border-b border-b-[var(--theme-border-hairline)] pt-8 pb-8 sm:pt-10 sm:pb-10 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div className="space-y-4">
            <h1
              className={`font-extrabold text-[var(--theme-ink-strong)] tracking-[-0.03em] leading-tight ${
                largeTextMode ? 'text-3xl sm:text-5xl' : 'text-2xl sm:text-4xl'
              }`}
              style={{ textWrap: 'balance' }}
            >
              {pick({
                ko: '바이브 코딩 배포 허브',
                en: 'Vibe-Coding Deployment Hub',
                ja: 'バイブコーディング配布ハブ',
                id: 'Hub Distribusi Vibe-Coding',
              })}
            </h1>
            <p
              className={`text-[var(--theme-ink-secondary)] leading-[1.65] max-w-3xl ${
                largeTextMode ? 'text-[20px] sm:text-[23px]' : 'text-[18px] sm:text-[20px]'
              }`}
            >
              {pick({
                ko: `${projectName}의 11종 마크다운 사양서, 환경변수(.env.example), 에이전트 규약(.cursorrules/.clinerules), 단일 HTML 프로토타입 패키지입니다.`,
                en: `Complete package for ${projectName}: 11 Markdown specs, .env.example, agent rules (.cursorrules/.clinerules), and standalone HTML prototype.`,
                ja: `${projectName} の11種Markdown仕様書、.env.example、エージェント規約 (.cursorrules/.clinerules)、単一HTMLプロトタイプです。`,
                id: `Paket lengkap untuk ${projectName}: 11 spesifikasi Markdown, .env.example, aturan agen, dan prototipe HTML mandiri.`,
              })}
            </p>
          </div>

          <div className="shrink-0 flex flex-wrap items-center gap-2">
            <Tooltip
              content={pick({
                ko: '사양서 인쇄·내보내기',
                en: 'Print / Export Spec',
                ja: '仕様書印刷・出力',
                id: 'Cetak / Ekspor',
              })}
            >
              <button
                type="button"
                onClick={() => navigate('/export')}
                aria-label={pick({
                  ko: '사양서 인쇄·내보내기',
                  en: 'Print / Export Spec',
                  ja: '仕様書印刷・出力',
                  id: 'Cetak / Ekspor',
                })}
                className="w-11 h-11 flex items-center justify-center rounded-none border border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] hover:border-[var(--theme-hover-bg)] text-[var(--theme-ink-strong)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
              >
                <Printer size={17} />
              </button>
            </Tooltip>

            <Tooltip
              content={
                downloadDone
                  ? pick({
                      ko: '다운로드 완료',
                      en: 'Downloaded',
                      ja: 'ダウンロード完了',
                      id: 'Selesai Diunduh',
                    })
                  : isDownloading
                  ? pick({
                      ko: '압축 생성 중...',
                      en: 'Creating ZIP...',
                      ja: 'ZIP圧縮中...',
                      id: 'Membuat ZIP...',
                    })
                  : pick({
                      ko: '전체 번들 (.zip) 다운로드',
                      en: 'Download Full Bundle (.zip)',
                      ja: '完全バンドル (.zip) ダウンロード',
                      id: 'Unduh Bundel Lengkap (.zip)',
                    })
              }
            >
              <button
                id="dispatch-button"
                type="button"
                onClick={handleDownloadZip}
                disabled={isDownloading}
                aria-label={
                  downloadDone
                    ? pick({ ko: '다운로드 완료', en: 'Downloaded', ja: 'ダウンロード完了', id: 'Selesai Diunduh' })
                    : pick({ ko: '전체 번들 (.zip) 다운로드', en: 'Download Full Bundle (.zip)', ja: '完全バンドル (.zip) ダウンロード', id: 'Unduh Bundel Lengkap (.zip)' })
                }
                className="w-11 h-11 flex items-center justify-center rounded-none bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] text-[var(--theme-btn-text)] transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
              >
                {downloadDone ? (
                  <Check size={18} />
                ) : isDownloading ? (
                  <RefreshCw size={18} className="animate-spin" />
                ) : (
                  <FolderArchive size={18} />
                )}
              </button>
            </Tooltip>
          </div>
        </header>

        {downloadError && (
          <div className="px-5 py-3.5 rounded-none bg-[var(--theme-danger-bg)] border border-[var(--theme-danger)] text-[var(--theme-danger)] text-[16px] font-bold">
            {downloadError}
          </div>
        )}

        {/* Quick Spec Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 border border-[var(--theme-border-hairline)] divide-x divide-y sm:divide-y-0 divide-[var(--theme-border-hairline)] bg-[var(--theme-stage)]">
          <div className="p-5 sm:p-6 space-y-1.5">
            <div className="text-[15px] text-[var(--theme-ink-secondary)] font-medium">
              {pick({
                ko: '사양서 & 환경 템플릿',
                en: 'Specs & Env',
                ja: '仕様書・環境設定',
                id: 'Spek & Env',
              })}
            </div>
            <div className="text-[20px] font-extrabold tabular-nums text-[var(--theme-ink-strong)]">
              {pick({
                ko: '11종 + .env.example',
                en: '11 Docs + .env',
                ja: '11文書 + .env',
                id: '11 Dok + .env',
              })}
            </div>
            <div className="text-[14px] text-[var(--theme-ink-muted)] font-mono">
              {envSpec.detectedIntegrations.length > 0
                ? `${envSpec.detectedIntegrations.length} integrations`
                : 'Local-First Ready'}
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-1.5">
            <div className="text-[15px] text-[var(--theme-ink-secondary)] font-medium">
              {pick({
                ko: '데이터 엔터티 모델',
                en: 'Entity Schemas',
                ja: 'エンティティ定義',
                id: 'Model Entitas',
              })}
            </div>
            <div className="text-[20px] font-extrabold tabular-nums text-[var(--theme-ink-strong)]">
              {pick({
                ko: `${resolvedEntities.length}개 엔터티`,
                en: `${resolvedEntities.length} Entities`,
                ja: `${resolvedEntities.length}エンティティ`,
                id: `${resolvedEntities.length} Entitas`,
              })}
            </div>
            <div className="text-[14px] text-[var(--theme-ink-muted)] font-mono">
              {resolvedEntities.reduce((acc, e) => acc + e.relations.length, 0)} FK relations
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-1.5">
            <div className="text-[15px] text-[var(--theme-ink-secondary)] font-medium">
              {pick({
                ko: '핵심 설계 축',
                en: 'Core Pillars',
                ja: '主要設計軸',
                id: 'Pilar Inti',
              })}
            </div>
            <div className="text-[20px] font-extrabold tabular-nums text-[var(--theme-ink-strong)]">
              {gapReport.confirmedPillars} / {gapReport.totalPillars}
            </div>
            <div className="text-[14px] text-[var(--theme-ink-muted)] tabular-nums">
              {gapReport.issues.length === 0
                ? pick({ ko: '모순/누락 0건', en: '0 conflicts found', ja: '矛盾・漏れ 0件', id: '0 konflik' })
                : pick({
                    ko: `점검 항목 ${gapReport.issues.length}건`,
                    en: `${gapReport.issues.length} audit findings`,
                    ja: `点検項目 ${gapReport.issues.length}件`,
                    id: `${gapReport.issues.length} temuan`,
                  })}
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-1.5">
            <div className="text-[15px] text-[var(--theme-ink-secondary)] font-medium">
              {pick({
                ko: '에이전트 규칙',
                en: 'Agent Rules',
                ja: 'エージェント規則',
                id: 'Aturan Agen',
              })}
            </div>
            <div className="text-[20px] font-extrabold text-[var(--theme-ink-strong)]">
              .cursorrules
            </div>
            <div className="text-[14px] text-[var(--theme-ink-muted)] font-mono">
              .clinerules &amp; CLAUDE.md
            </div>
          </div>
        </div>
      </div>

      {/* 1.5 Cross-Chapter Spec Consistency & Edge-Case Auditor (Phase 4-3) */}
      <div className="bg-[var(--theme-stage)] border border-t-2 border-t-[var(--theme-ink-strong)] border-[var(--theme-border-hairline)] rounded-none p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[var(--theme-border-hairline)]">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <ShieldAlert size={19} className="text-[var(--theme-ink-strong)] shrink-0" />
              <h2 className="text-[20px] sm:text-[24px] font-extrabold text-[var(--theme-ink-strong)] tracking-[-0.02em]">
                {pick({
                  ko: '교차 챕터 정합성 & 엣지 케이스 감사',
                  en: 'Cross-Chapter Consistency & Edge-Case Audit',
                  ja: '章間整合性・エッジケース監査',
                  id: 'Audit Konsistensi Lintas Bab & Kasus Tepi',
                })}
              </h2>
            </div>
            <p className="text-[15px] text-[var(--theme-ink-secondary)] leading-relaxed">
              {pick({
                ko: 'ZIP 추출 전 플랫폼-스택 충돌, 기능 대비 스키마 누락, 고아 라우트, 미정(TBD) 항목을 0ms로 점검하고 AI로 누락된 도메인 예외 규칙을 찾아냅니다.',
                en: 'Checks platform-stack conflicts, missing data fields, route hygiene, and unresolved TBDs in 0ms, plus optional AI domain edge-case analysis.',
                ja: 'ZIP出力前にプラットフォーム・スタック競合やスキーマ漏れを0msで検証し、AIでドメイン例外ルールを検出します。',
                id: 'Memeriksa konflik platform-stack, kekurangan kolom data, rute layar, dan celah aturan domain sebelum ekspor ZIP.',
              })}
            </p>
          </div>

          <Tooltip
            content={
              isAuditingAi
                ? pick({
                    ko: 'AI 엣지 케이스 감사 중...',
                    en: 'Auditing Edge Cases...',
                    ja: 'AI監査実行中...',
                    id: 'Mengaudit Kasus Tepi...',
                  })
                : pick({
                    ko: 'AI 엣지 케이스 감사 실행',
                    en: 'Run AI Edge-Case Audit',
                    ja: 'AIエッジケース監査を実行',
                    id: 'Jalankan Audit Kasus Tepi AI',
                  })
            }
          >
            <button
              type="button"
              onClick={handleRunAiAudit}
              disabled={isAuditingAi}
              aria-label={pick({
                ko: 'AI 엣지 케이스 감사 실행',
                en: 'Run AI Edge-Case Audit',
                ja: 'AIエッジケース監査を実行',
                id: 'Jalankan Audit Kasus Tepi AI',
              })}
              className="shrink-0 w-10 h-10 flex items-center justify-center rounded-none bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] text-[var(--theme-btn-text)] disabled:opacity-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
            >
              <Sparkles size={16} className={isAuditingAi ? 'animate-pulse' : ''} />
            </button>
          </Tooltip>
        </div>

        {/* Deterministic 0ms Findings */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[14px] font-bold text-[var(--theme-ink-secondary)]">
            <span>
              {pick({
                ko: '규칙 기반 정합성 점검 결과 (0ms)',
                en: 'Deterministic Rule Checks (0ms)',
                ja: 'ルールベース整合性チェック結果 (0ms)',
                id: 'Hasil Pemeriksaan Deterministik (0ms)',
              })}
            </span>
            <span className="font-mono tabular-nums">
              Critical {gapReport.criticalCount} · Warning {gapReport.warningCount} · Info{' '}
              {gapReport.infoCount}
            </span>
          </div>

          {gapReport.issues.length === 0 ? (
            <div className="px-4 py-3.5 bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] rounded-none flex items-center gap-2.5 text-[15px] font-bold text-[var(--theme-ink-strong)]">
              <CheckCircle2 size={16} className="text-[var(--theme-success)] shrink-0" />
              <span>
                {pick({
                  ko: '플랫폼·스택 충돌, 빈 스키마, 미해결 TBD가 감지되지 않았습니다.',
                  en: 'No platform-stack conflicts, missing core schemas, or TBD markers detected.',
                  ja: 'スタック競合、スキーマ欠落、未解決TBDは検出されませんでした。',
                  id: 'Tidak ditemukan konflik stack, skema kosong, atau penanda TBD.',
                })}
              </span>
            </div>
          ) : (
            <div className="divide-y divide-[var(--theme-border-hairline)] border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)]">
              {gapReport.issues.map((issue) => (
                <div
                  key={issue.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`font-mono text-[12px] font-bold uppercase ${
                          issue.severity === 'critical'
                            ? 'text-[var(--theme-danger)]'
                            : issue.severity === 'warning'
                            ? 'text-[var(--theme-warning)]'
                            : 'text-[var(--theme-ink-muted)]'
                        }`}
                      >
                        [{issue.severity}]
                      </span>
                      <span className="text-[15px] font-bold text-[var(--theme-ink-strong)]">
                        {issue.title}
                      </span>
                    </div>
                    <p className="text-[14px] text-[var(--theme-ink-secondary)] leading-relaxed">
                      {issue.detail}
                    </p>
                  </div>
                  {onSelectChapter && (
                    <Tooltip
                      content={pick({
                        ko: `Ch.0${issue.targetChapter} 보완으로 이동`,
                        en: `Fix in Ch.0${issue.targetChapter}`,
                        ja: `Ch.0${issue.targetChapter} を修正`,
                        id: `Perbaiki di Bab 0${issue.targetChapter}`,
                      })}
                    >
                      <button
                        type="button"
                        onClick={() => jumpTo(issue.targetChapter, issue.targetSection)}
                        aria-label={pick({
                          ko: `Ch.0${issue.targetChapter} 보완으로 이동`,
                          en: `Fix in Ch.0${issue.targetChapter}`,
                          ja: `Ch.0${issue.targetChapter} を修正`,
                          id: `Perbaiki di Bab 0${issue.targetChapter}`,
                        })}
                        className="shrink-0 w-9 h-9 inline-flex items-center justify-center border border-[var(--theme-ink-strong)] bg-[var(--theme-stage)] hover:bg-[var(--theme-active-bg)] text-[var(--theme-ink-strong)] hover:text-[var(--theme-active-text)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                      >
                        <ArrowRight size={14} />
                      </button>
                    </Tooltip>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Honest AI Error Surface */}
        {aiAuditError && (
          <div className="p-4 bg-[var(--theme-danger-bg)] border border-[var(--theme-danger)] rounded-none flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-[var(--theme-danger)] text-[15px] font-bold">
              <AlertTriangle size={17} className="shrink-0 mt-0.5" />
              <span>{aiAuditError}</span>
            </div>
            <Tooltip
              content={pick({ ko: 'AI 엔진 설정', en: 'AI Engine Settings', ja: 'AI設定へ', id: 'Pengaturan AI' })}
            >
              <button
                type="button"
                onClick={() => navigate('/settings?tab=engine')}
                aria-label={pick({ ko: 'AI 엔진 설정', en: 'AI Engine Settings', ja: 'AI設定へ', id: 'Pengaturan AI' })}
                className="shrink-0 w-9 h-9 inline-flex items-center justify-center border border-[var(--theme-danger)] bg-[var(--theme-canvas)] text-[var(--theme-danger)] hover:opacity-85 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-danger)]"
              >
                <Settings size={15} />
              </button>
            </Tooltip>
          </div>
        )}

        {/* AI Edge-Case Findings with 1-Click Ch.4 Insertion */}
        {aiFindings.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-[var(--theme-border-hairline)]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[14px] font-bold text-[var(--theme-ink-strong)]">
              <span>
                {pick({
                  ko: `AI가 발견한 누락 예외 규칙 제안 (${aiFindings.length}건)`,
                  en: `AI Suggested Domain Edge-Case Rules (${aiFindings.length})`,
                  ja: `AIが検出した例外ルール提案 (${aiFindings.length}件)`,
                  id: `Saran Aturan Kasus Tepi AI (${aiFindings.length})`,
                })}
              </span>
              {aiModelLabel && (
                <span className="font-mono text-[12px] text-[var(--theme-ink-muted)]">
                  Model: {aiModelLabel}
                </span>
              )}
            </div>

            {isCh4RulesLocked && (
              <div className="px-4 py-2.5 bg-[var(--theme-canvas)] border border-[var(--theme-danger)] text-[var(--theme-danger)] text-[14px] font-bold">
                {pick({
                  ko: 'Ch.04 비즈니스 규칙이 잠금(Lock) 상태여서 자동 추가할 수 없습니다. Ch.04에서 잠금을 해제한 뒤 추가하세요.',
                  en: 'Ch.04 Business Rules are locked. Unlock Ch.04 to insert these rules.',
                  ja: 'Ch.04がロック中のため追加できません。ロック解除後に追加してください。',
                  id: 'Bab 04 terkunci. Buka kunci terlebih dahulu untuk menambahkan aturan.',
                })}
              </div>
            )}

            <div className="space-y-3">
              {aiFindings.map((finding) => {
                const isApplied = appliedFindingIds.has(finding.id);
                return (
                  <div
                    key={finding.id}
                    className="p-4 bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] space-y-2.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono text-[12px] font-bold uppercase ${
                              finding.severity === 'critical'
                                ? 'text-[var(--theme-danger)]'
                                : 'text-[var(--theme-warning)]'
                            }`}
                          >
                            [{finding.severity}]
                          </span>
                          <span className="text-[15px] font-extrabold text-[var(--theme-ink-strong)]">
                            {finding.title}
                          </span>
                        </div>
                        {finding.rationale && (
                          <p className="text-[14px] text-[var(--theme-ink-secondary)]">
                            {finding.rationale}
                          </p>
                        )}
                      </div>

                      {onBusinessRulesChange && (
                        <Tooltip
                          content={
                            isApplied
                              ? pick({ ko: 'Ch.4에 추가됨', en: 'Added to Ch.4', ja: 'Ch.4に追加済み', id: 'Ditambahkan' })
                              : pick({ ko: 'Ch.4 규칙에 추가', en: 'Add to Ch.4 Rules', ja: 'Ch.4ルールに追加', id: 'Tambah ke Bab 4' })
                          }
                        >
                          <button
                            type="button"
                            disabled={isApplied || isCh4RulesLocked}
                            onClick={() => handleApplyEdgeCaseRule(finding)}
                            aria-label={
                              isApplied
                                ? pick({ ko: 'Ch.4에 추가됨', en: 'Added to Ch.4', ja: 'Ch.4に追加済み', id: 'Ditambahkan' })
                                : pick({ ko: 'Ch.4 규칙에 추가', en: 'Add to Ch.4 Rules', ja: 'Ch.4ルールに追加', id: 'Tambah ke Bab 4' })
                            }
                            className={`shrink-0 w-9 h-9 inline-flex items-center justify-center border transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                              isApplied
                                ? 'border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] text-[var(--theme-success)] cursor-default'
                                : isCh4RulesLocked
                                ? 'border-[var(--theme-border-hairline)] text-[var(--theme-ink-muted)] cursor-not-allowed'
                                : 'border-[var(--theme-ink-strong)] bg-[var(--theme-btn-bg)] text-[var(--theme-btn-text)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] cursor-pointer'
                            }`}
                          >
                            {isApplied ? <Check size={15} /> : <Plus size={15} />}
                          </button>
                        </Tooltip>
                      )}
                    </div>

                    <div className="p-3 bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] text-[14px] space-y-1 font-mono">
                      <div>
                        <span className="font-bold text-[var(--theme-ink-muted)] mr-2">WHEN</span>
                        <span className="text-[var(--theme-ink-primary)]">{finding.suggestedRule.when}</span>
                      </div>
                      <div>
                        <span className="font-bold text-[var(--theme-ink-muted)] mr-2">THEN</span>
                        <span className="text-[var(--theme-ink-strong)] font-semibold">{finding.suggestedRule.then}</span>
                      </div>
                      {finding.suggestedRule.exception && (
                        <div>
                          <span className="font-bold text-[var(--theme-ink-muted)] mr-2">EXCEPT</span>
                          <span className="text-[var(--theme-ink-secondary)]">{finding.suggestedRule.exception}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 2. Dedicated Golden Prompt Callout */}
      <div className="bg-[var(--theme-stage)] border border-t-2 border-t-[var(--theme-ink-strong)] border-[var(--theme-border-hairline)] rounded-none p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[var(--theme-border-hairline)]">
          <div className="space-y-2">
            <h2 className="text-[22px] sm:text-[26px] font-extrabold text-[var(--theme-ink-strong)] tracking-[-0.02em]">
              {pick({
                ko: '골든 프롬프트 (Cursor / Claude Code)',
                en: 'Golden Prompt (Cursor / Claude Code)',
                ja: 'ゴールデンプロンプト (Cursor / Claude Code)',
                id: 'Golden Prompt (Cursor / Claude Code)',
              })}
            </h2>
            <p className="text-[17px] sm:text-[18px] text-[var(--theme-ink-secondary)] leading-[1.7]">
              {pick({
                ko: (
                  <>
                    <strong className="text-[var(--theme-ink-strong)]">Prototype-as-Spec 1:1 역공학 지침</strong>: AI 에이전트의 환각을 원천 차단하고 <code className="text-[var(--theme-ink-strong)] font-mono bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] px-2 py-0.5 rounded-none">prototype.html</code>과 사양서 11종을 프로덕션 코드로 직결합니다.
                  </>
                ),
                en: (
                  <>
                    <strong className="text-[var(--theme-ink-strong)]">Prototype-as-Spec 1:1 Grounding</strong>: Eliminates AI hallucination and binds <code className="text-[var(--theme-ink-strong)] font-mono bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] px-2 py-0.5 rounded-none">prototype.html</code> with all 11 specs directly into production code.
                  </>
                ),
                ja: (
                  <>
                    <strong className="text-[var(--theme-ink-strong)]">Prototype-as-Spec 1:1 リバース設計指針</strong>: AIのハルシネーションを防ぎ、<code className="text-[var(--theme-ink-strong)] font-mono bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] px-2 py-0.5 rounded-none">prototype.html</code> と11種の仕様書をプロダクションコードへ直結します。
                  </>
                ),
                id: (
                  <>
                    <strong className="text-[var(--theme-ink-strong)]">Panduan Rekayasa Balik 1:1 Prototype-as-Spec</strong>: Mencegah halusinasi AI dan menghubungkan <code className="text-[var(--theme-ink-strong)] font-mono bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] px-2 py-0.5 rounded-none">prototype.html</code> beserta 11 spesifikasi langsung ke kode produksi.
                  </>
                ),
              })}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Tooltip
              content={
                copiedGoldenPrompt
                  ? pick({ ko: '골든 프롬프트 복사됨', en: 'Golden Prompt Copied', ja: 'コピー完了', id: 'Golden Prompt Disalin' })
                  : pick({ ko: '골든 프롬프트 복사', en: 'Copy Golden Prompt', ja: 'ゴールデンプロンプトをコピー', id: 'Salin Golden Prompt' })
              }
            >
              <button
                type="button"
                onClick={handleCopyGoldenPrompt}
                aria-label={pick({ ko: '골든 프롬프트 복사', en: 'Copy Golden Prompt', ja: 'ゴールデンプロンプトをコピー', id: 'Salin Golden Prompt' })}
                className="w-10 h-10 flex items-center justify-center rounded-none bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] text-[var(--theme-btn-text)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
              >
                {copiedGoldenPrompt ? <Check size={16} /> : <Copy size={16} />}
              </button>
            </Tooltip>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[15px] font-bold text-[var(--theme-ink-secondary)]">
          <span>✓ Prototype-as-Spec</span>
          <span>·</span>
          <span>✓ Multi-Entity SQL &amp; Zod</span>
          <span>·</span>
          <span>✓ .env.example Boundary Rules</span>
          <span>·</span>
          <span>{pick({ ko: '✓ 환각 방지 불변 규약', en: '✓ Anti-Hallucination Guardrails', ja: '✓ ハルシネーション防止規約', id: '✓ Aturan Anti-Halusinasi' })}</span>
        </div>

        <pre
          className={`whitespace-pre-wrap font-mono text-[var(--theme-ink-primary)] bg-[var(--theme-canvas)] p-5 sm:p-6 rounded-none border border-[var(--theme-border-hairline)] select-text max-h-[360px] overflow-y-auto custom-scroll ${
            largeTextMode ? 'text-[17px] sm:text-[19px] leading-[1.8]' : 'text-[16px] sm:text-[17px] leading-[1.75]'
          }`}
        >
          {goldenPromptText}
        </pre>
      </div>

      {/* 3. Step-by-Step 3-Minute Vibe Coding Onboarding Guide */}
      <div className="space-y-6">
        <h2 className="text-[22px] sm:text-[26px] font-extrabold text-[var(--theme-ink-strong)] tracking-[-0.02em] pb-3 border-b border-[var(--theme-ink-strong)]">
          {pick({
            ko: '바이브 코딩 3단계 진행 가이드',
            en: '3-Step Vibe-Coding Workflow',
            ja: 'バイブコーディング 3ステップガイド',
            id: 'Panduan 3 Langkah Vibe-Coding',
          })}
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* STEP 1 */}
          <div className="bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] p-6 rounded-none flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <span className="text-[15px] text-[var(--theme-ink-secondary)] tabular-nums font-extrabold block">01</span>
              <h3 className="font-extrabold text-[var(--theme-ink-strong)] text-[19px]">
                {pick({ ko: 'ZIP 패키지 다운로드', en: 'Download ZIP Package', ja: 'ZIP パッケージをダウンロード', id: 'Unduh Paket ZIP' })}
              </h3>
              <p className="text-[16px] text-[var(--theme-ink-secondary)] leading-[1.7]">
                {pick({
                  ko: '상단의 [전체 번들 다운로드]를 클릭해 사양서·.env.example·에이전트 룰·프로토타입이 담긴 ZIP 파일을 받습니다.',
                  en: 'Click [Download Full Bundle] above to get specs, .env.example, agent rules, and prototype.',
                  ja: '上部の [完全バンドルダウンロード] をクリックし、仕様書・.env.example・ルール入りZIPを取得します。',
                  id: 'Klik tombol [Unduh Bundel Lengkap] di atas untuk mendapatkan ZIP spesifikasi, .env.example, dan prototipe.',
                })}
              </p>
            </div>
            <div className="flex justify-end">
              <Tooltip
                content={pick({ ko: 'ZIP 다운로드', en: 'Download ZIP', ja: 'ZIP ダウンロード', id: 'Unduh ZIP' })}
              >
                <button
                  type="button"
                  onClick={handleDownloadZip}
                  aria-label={pick({ ko: 'ZIP 다운로드', en: 'Download ZIP', ja: 'ZIP ダウンロード', id: 'Unduh ZIP' })}
                  className="w-10 h-10 rounded-none bg-[var(--theme-canvas)] hover:bg-[var(--theme-active-bg)] text-[var(--theme-ink-strong)] hover:text-[var(--theme-active-text)] flex items-center justify-center transition-colors cursor-pointer border border-[var(--theme-ink-strong)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                >
                  <Download size={16} />
                </button>
              </Tooltip>
            </div>
          </div>

          {/* STEP 2 */}
          <div className="bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] p-6 rounded-none flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <span className="text-[15px] text-[var(--theme-ink-secondary)] tabular-nums font-extrabold block">02</span>
              <h3 className="font-extrabold text-[var(--theme-ink-strong)] text-[19px]">
                {pick({ ko: '새 폴더에 압축 해제', en: 'Extract & Preview Prototype', ja: '新規フォルダに展開・確認', id: 'Ekstrak & Pratinjau Prototipe' })}
              </h3>
              <p className="text-[16px] text-[var(--theme-ink-secondary)] leading-[1.7]">
                {pick({
                  ko: (
                    <>
                      압축을 풀고 <code className="text-[var(--theme-ink-strong)] font-mono bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] px-1.5 py-0.5 rounded-none">prototype.html</code>로 동작을 확인한 뒤 <code className="text-[var(--theme-ink-strong)] font-mono bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] px-1.5 py-0.5 rounded-none">.env.example</code>을 참고해 키를 설정하세요.
                    </>
                  ),
                  en: (
                    <>
                      Extract, preview <code className="text-[var(--theme-ink-strong)] font-mono bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] px-1.5 py-0.5 rounded-none">prototype.html</code>, and configure keys from <code className="text-[var(--theme-ink-strong)] font-mono bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] px-1.5 py-0.5 rounded-none">.env.example</code>.
                    </>
                  ),
                  ja: (
                    <>
                      展開後に <code className="text-[var(--theme-ink-strong)] font-mono bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] px-1.5 py-0.5 rounded-none">prototype.html</code> と <code className="text-[var(--theme-ink-strong)] font-mono bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] px-1.5 py-0.5 rounded-none">.env.example</code> を確認してください。
                    </>
                  ),
                  id: (
                    <>
                      Ekstrak, buka <code className="text-[var(--theme-ink-strong)] font-mono bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] px-1.5 py-0.5 rounded-none">prototype.html</code>, lalu atur kunci dari <code className="text-[var(--theme-ink-strong)] font-mono bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] px-1.5 py-0.5 rounded-none">.env.example</code>.
                    </>
                  ),
                })}
              </p>
            </div>
            <div className="flex justify-end">
              <Tooltip
                content={pick({ ko: '프로토타입 열기', en: 'Open Prototype', ja: 'プロトタイプを開く', id: 'Buka Prototipe' })}
              >
                <button
                  type="button"
                  onClick={handleOpenPrototype}
                  aria-label={pick({ ko: '프로토타입 열기', en: 'Open Prototype', ja: 'プロトタイプを開く', id: 'Buka Prototipe' })}
                  className="w-10 h-10 rounded-none bg-[var(--theme-canvas)] hover:bg-[var(--theme-active-bg)] text-[var(--theme-ink-strong)] hover:text-[var(--theme-active-text)] flex items-center justify-center transition-colors cursor-pointer border border-[var(--theme-ink-strong)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                >
                  <ExternalLink size={16} />
                </button>
              </Tooltip>
            </div>
          </div>

          {/* STEP 3 */}
          <div className="bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] p-6 rounded-none flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <span className="text-[15px] text-[var(--theme-ink-secondary)] tabular-nums font-extrabold block">03</span>
              <h3 className="font-extrabold text-[var(--theme-ink-strong)] text-[19px]">
                {pick({ ko: '에이전트에 명령 전달', en: 'Prompt Your AI Agent', ja: 'AI エージェントに指示', id: 'Berikan Perintah ke Agen' })}
              </h3>
              <p className="text-[16px] text-[var(--theme-ink-secondary)] leading-[1.7]">
                {pick({
                  ko: (
                    <>
                      Cursor 또는 Claude Code 창에 <strong className="text-[var(--theme-ink-strong)]">[골든 프롬프트]</strong>를 붙여넣고 빌드를 시작합니다.
                    </>
                  ),
                  en: (
                    <>
                      Paste the <strong className="text-[var(--theme-ink-strong)]">[Golden Prompt]</strong> into Cursor or Claude Code and start building.
                    </>
                  ),
                  ja: (
                    <>
                      Cursor または Claude Code に <strong className="text-[var(--theme-ink-strong)]">[ゴールデンプロンプト]</strong> を貼り付けてビルドを開始します。
                    </>
                  ),
                  id: (
                    <>
                      Tempel <strong className="text-[var(--theme-ink-strong)]">[Golden Prompt]</strong> ke Cursor atau Claude Code untuk memulai build.
                    </>
                  ),
                })}
              </p>
            </div>
            <div className="flex justify-end">
              <Tooltip
                content={
                  copiedGoldenPrompt
                    ? pick({ ko: '복사 완료', en: 'Copied', ja: 'コピー完了', id: 'Tersalin' })
                    : pick({ ko: '골든 프롬프트 복사', en: 'Copy Golden Prompt', ja: 'ゴールデンプロンプトをコピー', id: 'Salin Golden Prompt' })
                }
              >
                <button
                  type="button"
                  onClick={handleCopyGoldenPrompt}
                  aria-label={pick({ ko: '골든 프롬프트 복사', en: 'Copy Golden Prompt', ja: 'ゴールデンプロンプトをコピー', id: 'Salin Golden Prompt' })}
                  className="w-10 h-10 rounded-none bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] text-[var(--theme-btn-text)] flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                >
                  {copiedGoldenPrompt ? <Check size={16} /> : <Copy size={16} />}
                </button>
              </Tooltip>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Quick Kickoff Prompt Callout */}
      <div className="bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] rounded-none p-6 sm:p-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Terminal size={18} className="text-[var(--theme-ink-strong)]" />
            <span className="text-[19px] font-extrabold text-[var(--theme-ink-strong)]">
              {pick({ ko: '간편 킥오프 프롬프트', en: 'Quick Kickoff Prompt', ja: 'クイックキックオフプロンプト', id: 'Prompt Awal Cepat' })}
            </span>
          </div>
          <Tooltip
            content={
              copiedFirstPrompt
                ? pick({ ko: '복사됨', en: 'Copied', ja: 'コピー済み', id: 'Tersalin' })
                : pick({ ko: '복사', en: 'Copy', ja: 'コピー', id: 'Salin' })
            }
          >
            <button
              type="button"
              onClick={handleCopyFirstPrompt}
              aria-label={pick({ ko: '간편 킥오프 프롬프트 복사', en: 'Copy Quick Kickoff Prompt', ja: 'クイックキックオフをコピー', id: 'Salin Prompt Awal Cepat' })}
              className="w-9 h-9 flex items-center justify-center rounded-none bg-[var(--theme-canvas)] hover:bg-[var(--theme-active-bg)] border border-[var(--theme-ink-strong)] text-[var(--theme-ink-strong)] hover:text-[var(--theme-active-text)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
            >
              {copiedFirstPrompt ? <Check size={15} /> : <Copy size={15} />}
            </button>
          </Tooltip>
        </div>
        <pre
          className={`whitespace-pre-wrap font-mono text-[var(--theme-ink-primary)] bg-[var(--theme-canvas)] p-5 rounded-none border border-[var(--theme-border-hairline)] select-text ${
            largeTextMode ? 'text-[17px] sm:text-[19px] leading-[1.8]' : 'text-[16px] sm:text-[17px] leading-[1.75]'
          }`}
        >
          {firstPromptText}
        </pre>
      </div>

      {/* 5. Complete 11-Spec + .env.example Blueprint Viewer */}
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-3 border-b border-[var(--theme-ink-strong)]">
          <div className="flex items-center gap-2.5">
            <FileCode size={20} className="text-[var(--theme-ink-strong)]" />
            <h2 className="text-[22px] sm:text-[26px] font-extrabold text-[var(--theme-ink-strong)] tracking-[-0.02em]">
              {pick({
                ko: '11종 사양서 & .env.example 개별 열람',
                en: '11-Spec & .env.example Inspector',
                ja: '11種仕様書 & .env.example 閲覧',
                id: 'Pemeriksa 11 Spesifikasi & .env.example',
              })}
            </h2>
          </div>
          <span className="text-[15px] text-[var(--theme-ink-muted)]">
            {pick({
              ko: '문서 탭을 선택하여 내용을 확인하세요.',
              en: 'Select a document tab to inspect its contents.',
              ja: 'ドキュメントタブを選択して内容を確認してください。',
              id: 'Pilih tab dokumen untuk melihat isinya.',
            })}
          </span>
        </div>

        {/* Document Tabs Strip */}
        <div role="tablist" className="flex flex-wrap gap-2 bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] p-3 rounded-none">
          {docsList.map((doc) => {
            const isActive = doc.id === activeDocId;
            const isPlaybook = doc.id === '00_EXECUTION_PLAYBOOK';
            const status = docImpactMap[doc.id] || 'idle';
            const docNum = doc.docNumber === 0 ? '00' : doc.docNumber <= 11 ? String(doc.docNumber).padStart(2, '0') : '★';
            return (
              <div
                key={doc.id}
                role="tab"
                tabIndex={0}
                aria-selected={isActive}
                onClick={() => setActiveDocId(doc.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveDocId(doc.id);
                  }
                }}
                className={`px-3 py-2 rounded-none text-[14px] font-bold transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap border outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                  isActive
                    ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border-[var(--theme-ink-strong)]'
                    : isPlaybook
                    ? 'bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] border-[var(--theme-ink-strong)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] hover:border-[var(--theme-hover-bg)]'
                    : 'bg-[var(--theme-canvas)] text-[var(--theme-ink-secondary)] border-[var(--theme-border-hairline)] hover:text-[var(--theme-ink-strong)] hover:border-[var(--theme-ink-strong)]'
                }`}
              >
                <span className="font-mono">{docNum}</span>
                <span>{doc.filename}</span>
                {!isPlaybook && status !== 'idle' && (
                  <span className="text-[12px] opacity-80">
                    ({status === 'locked' ? 'Locked' : 'Updated'})
                  </span>
                )}
                <Tooltip content={`${doc.relativePath} · ${doc.title}`}>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveDocId(doc.id);
                    }}
                    aria-label={`${doc.filename} (${doc.title})`}
                    className="w-5 h-5 inline-flex items-center justify-center rounded-none cursor-pointer opacity-80 hover:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                  >
                    {isActive ? <Check size={12} /> : <FileCode size={12} />}
                  </button>
                </Tooltip>
              </div>
            );
          })}
        </div>

        {/* Active Document Viewer */}
        <div className="bg-[var(--theme-canvas)] rounded-none border border-t-2 border-t-[var(--theme-ink-strong)] border-[var(--theme-border-hairline)] overflow-hidden">
          <div className="bg-[var(--theme-stage)] px-5 py-4 border-b border-[var(--theme-border-hairline)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 truncate text-[16px]">
              <span className="font-mono text-[var(--theme-ink-strong)] font-bold">
                {activeDoc.relativePath}
              </span>
              <span className="text-[var(--theme-border-strong)]">·</span>
              <span className="text-[var(--theme-ink-secondary)] truncate font-medium">
                {activeDoc.title}
              </span>
              {docImpactMap[activeDoc.id] && docImpactMap[activeDoc.id] !== 'idle' && (
                <span
                  className={`text-[14px] font-bold whitespace-nowrap shrink-0 ${
                    docImpactMap[activeDoc.id] === 'locked' ? 'text-[var(--theme-danger)]' : 'text-[var(--theme-ink-strong)]'
                  }`}
                >
                  · {docImpactMap[activeDoc.id] === 'locked' ? 'Locked' : 'Updated'}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Tooltip
                content={
                  copiedVibePrompt
                    ? pick({ ko: '바이브 프롬프트 복사됨', en: 'Copied Vibe-Coding Prompt', ja: 'バイブプロンプトコピー済み', id: 'Prompt Vibe-Coding Disalin' })
                    : pick({ ko: '바이브 프롬프트 복사', en: 'Copy Vibe-Coding Prompt', ja: 'バイブプロンプトをコピー', id: 'Salin Prompt Vibe-Coding' })
                }
              >
                <button
                  type="button"
                  onClick={handleCopyVibePrompt}
                  aria-label={pick({ ko: '바이브 프롬프트 복사', en: 'Copy Vibe-Coding Prompt', ja: 'バイブプロンプトをコピー', id: 'Salin Prompt Vibe-Coding' })}
                  className="w-9 h-9 flex items-center justify-center rounded-none bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] text-[var(--theme-btn-text)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                >
                  {copiedVibePrompt ? <Check size={15} /> : <Bot size={15} />}
                </button>
              </Tooltip>
              <Tooltip
                content={
                  copiedDocId === activeDoc.id
                    ? pick({ ko: '복사됨', en: 'Copied', ja: 'コピー済み', id: 'Tersalin' })
                    : pick({ ko: '문서 복사', en: 'Copy Spec', ja: '仕様書をコピー', id: 'Salin Dokumen' })
                }
              >
                <button
                  type="button"
                  onClick={() => handleCopyDoc(activeDoc)}
                  aria-label={pick({ ko: '문서 복사', en: 'Copy Spec', ja: '仕様書をコピー', id: 'Salin Dokumen' })}
                  className="w-9 h-9 flex items-center justify-center rounded-none bg-[var(--theme-canvas)] hover:bg-[var(--theme-active-bg)] border border-[var(--theme-ink-strong)] text-[var(--theme-ink-strong)] hover:text-[var(--theme-active-text)] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                >
                  {copiedDocId === activeDoc.id ? <Check size={15} /> : <Copy size={15} />}
                </button>
              </Tooltip>
            </div>
          </div>

          <div className="p-6 max-h-[520px] overflow-y-auto font-mono text-[var(--theme-ink-primary)] bg-[var(--theme-canvas)] custom-scroll">
            <pre
              className={`whitespace-pre-wrap select-text ${
                largeTextMode ? 'text-[17px] sm:text-[19px] leading-[1.85]' : 'text-[16px] sm:text-[17px] leading-[1.8]'
              }`}
            >
              {activeDoc.content}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
