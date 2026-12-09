import React, { useMemo } from 'react';
import {
  ArrowRight,
  Lock,
  Sparkles,
  CheckCircle2,
  CircleDashed,
  Layers,
  Database,
  Shield,
  GitBranch,
  Play,
  AlertTriangle,
  Link2,
  Pencil,
  ArrowUpRight,
} from 'lucide-react';
import { Tooltip } from '../guide/Tooltip';
import { SitePlan, FormInputEntity } from '../../types';
import { GOGUMA_CHAPTERS } from '../../lib/chapterData';
import {
  getSectionBusinessRules,
  hasMeaningfulRuleContent,
  isChapterOrSectionLocked,
} from '../../lib/businessRulesSerializer';
import {
  stripHtmlToPlainText,
  extractProjectTitleFromInput,
} from '../../lib/documentAttachmentParser';
import { resolveMultiEntitySchemas } from '../../lib/schemaTranslator';
import { analyzeSpecGapsDeterministic } from '../../lib/specGapAnalyzer';
import {
  hasCustomScreenDesign,
  resolveLandingWireframeConfig,
  resolveMobileWelcomeConfig,
} from '../../lib/screenWireframeSerializer';
import { resolveRaciConfig } from '../../lib/roadmapScheduleSerializer';
import RoadmapChart from './RoadmapChart';
import { useLanguage } from '../../contexts/LanguageContext';

export interface LiveBlueprintViewProps {
  plan: SitePlan;
  formInputs?: Record<string, FormInputEntity>;
  currentChapter: number;
  lockedChapters?: number[];
  onSelectChapter?: (chapterId: number) => void;
  onSelectSection?: (sectionKey: string) => void;
  onOpenPrototypeTab?: () => void;
  onOpenSitemapTab?: () => void;
  onOpenAiArchitect?: () => void;
  hasCachedPrototype?: boolean;
}

export const LiveBlueprintView: React.FC<LiveBlueprintViewProps> = ({
  plan,
  formInputs,
  currentChapter,
  lockedChapters = [],
  onSelectChapter,
  onSelectSection,
  onOpenPrototypeTab,
  onOpenSitemapTab,
  onOpenAiArchitect,
  hasCachedPrototype = false,
}) => {
  const { language, pick } = useLanguage();

  const jumpTo = (chapterId: number, sectionKey?: string) => {
    onSelectChapter?.(chapterId);
    if (sectionKey) {
      setTimeout(() => onSelectSection?.(sectionKey), 0);
    }
  };

  const gapReport = useMemo(
    () => analyzeSpecGapsDeterministic(plan, formInputs, lockedChapters, language),
    [plan, formInputs, lockedChapters, language]
  );

  const blueprint = useMemo(() => {
    const projectName =
      extractProjectTitleFromInput(formInputs?.['1_project_name']?.userRawInput || '') ||
      extractProjectTitleFromInput(plan.metadata?.projectName || '');

    const purpose =
      stripHtmlToPlainText(formInputs?.['1_problem_background']?.userRawInput || '') ||
      stripHtmlToPlainText(plan.metadata?.projectOverview?.purpose || '');

    const appProfile = plan.metadata?.appProfile;
    const formTypeMap: Record<string, string> = {
      web_responsive: pick({ ko: '반응형 웹', en: 'Responsive Web', ja: 'レスポンシブWeb', id: 'Web Responsif' }),
      web_pwa: pick({ ko: '웹 + PWA', en: 'Web + PWA', ja: 'Web + PWA', id: 'Web + PWA' }),
      mobile_hybrid: pick({ ko: '크로스플랫폼 앱', en: 'Hybrid Mobile App', ja: 'ハイブリッドアプリ', id: 'Aplikasi Mobile Hibrida' }),
      mobile_native: pick({ ko: '네이티브 모바일 앱', en: 'Native Mobile App', ja: 'ネイティブアプリ', id: 'Aplikasi Native' }),
      desktop_app: pick({ ko: '데스크톱 앱', en: 'Desktop App', ja: 'デスクトップアプリ', id: 'Aplikasi Desktop' }),
      multi_platform: pick({ ko: '웹 + 앱 통합', en: 'Web + Mobile Unified', ja: 'Web・アプリ統合', id: 'Web + Mobile Terpadu' }),
    };
    const pwaLabelMap: Record<string, string> = {
      none: '',
      installable: 'Installable PWA',
      offline_first: 'Offline-First PWA',
    };
    const platformLabel =
      (appProfile?.formType ? formTypeMap[appProfile.formType] : null) ||
      (plan.metadata?.platform === 'APP' ? formTypeMap.mobile_hybrid : formTypeMap.web_responsive);
    const pwaLabel = appProfile?.pwaSupport ? pwaLabelMap[appProfile.pwaSupport] : '';

    const targetPersona =
      stripHtmlToPlainText(formInputs?.['2_target_persona']?.userRawInput || '') ||
      stripHtmlToPlainText(plan.metadata?.projectOverview?.target || '');
    const userProblems = stripHtmlToPlainText(formInputs?.['2_user_problems']?.userRawInput || '');

    const rawFeatures = stripHtmlToPlainText(formInputs?.['3_key_features']?.userRawInput || '');
    const features = rawFeatures
      .split(/\n+/)
      .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter((l) => l.length > 0);

    const rawHappyPath = stripHtmlToPlainText(formInputs?.['3_happy_path']?.userRawInput || '');
    const happyPathSteps = rawHappyPath
      .split(/\s*(?:➔|->|→|>|\n)\s*/)
      .map((s) => s.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter((s) => s.length > 0);

    const entities = resolveMultiEntitySchemas(
      plan,
      formInputs?.['4_data_columns']?.userRawInput || '',
      {
        reservedCamelKeys: ['id', 'createdAt', 'updatedAt'],
        reservedSnakeKeys: ['id', 'created_at', 'updated_at'],
      }
    );
    const translatedFields = entities.flatMap((e) => e.fields);

    const rules: Array<{
      id: string;
      chapterId: number;
      sectionKey: string;
      sectionTitle: string;
      when: string;
      then: string;
      exception: string;
      isLocked: boolean;
    }> = [];

    if (formInputs) {
      for (const ch of GOGUMA_CHAPTERS) {
        for (const sec of ch.sections) {
          const secKey = `${ch.id}_${sec.key}`;
          const secLocked = isChapterOrSectionLocked(ch.id, sec.key, formInputs, lockedChapters);
          const list = getSectionBusinessRules(formInputs[secKey]).filter(hasMeaningfulRuleContent);
          for (const r of list) {
            rules.push({
              id: r.id,
              chapterId: ch.id,
              sectionKey: sec.key,
              sectionTitle: sec.title,
              when: stripHtmlToPlainText(r.when),
              then: stripHtmlToPlainText(r.then),
              exception: stripHtmlToPlainText(r.exception),
              isLocked: Boolean(r.isLocked || secLocked),
            });
          }
        }
      }
    }

    const pages = (plan.navigation?.pageStructure || []).map((p) => ({
      name: p.name,
      route: p.route || p.slug || '/',
      purpose: stripHtmlToPlainText(p.purpose || p.script || ''),
    }));

    const brandMood = stripHtmlToPlainText(formInputs?.['5_brand_mood']?.userRawInput || '');
    const uiTone = stripHtmlToPlainText(formInputs?.['5_ui_tone']?.userRawInput || '');
    const stackText = stripHtmlToPlainText(formInputs?.['7_stack_requirements']?.userRawInput || '');
    const securityText = stripHtmlToPlainText(formInputs?.['7_data_sovereignty']?.userRawInput || '');
    const milestones = stripHtmlToPlainText(formInputs?.['8_milestone_phases']?.userRawInput || '')
      .split(/\n+/)
      .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter(Boolean);

    const corePillars = [
      Boolean(projectName && purpose),
      Boolean(targetPersona),
      Boolean(features.length > 0),
      Boolean(translatedFields.length > 0),
      Boolean(pages.length > 0),
    ];
    const benchmarkSummary =
      stripHtmlToPlainText(formInputs?.['1_benchmark_reference']?.userRawInput || '') ||
      stripHtmlToPlainText(plan.metadata?.projectOverview?.benchmarkAnalysis || '');
    const benchmarkData = plan.metadata?.projectOverview?.benchmarkData;

    const confirmedCount = corePillars.filter(Boolean).length;

    const hasScreenDesign = hasCustomScreenDesign(plan.design);
    const landingDesign = resolveLandingWireframeConfig(plan.design, projectName);
    const mobileDesign = resolveMobileWelcomeConfig(plan.design, projectName);
    const scheduleText = plan.metadata?.projectOverview?.schedule || '';
    const workstreamRaci = resolveRaciConfig(
      plan,
      formInputs?.['8_rollout_readiness']?.userRawInput || ''
    );

    return {
      projectName,
      purpose,
      benchmarkSummary,
      benchmarkData,
      hasScreenDesign,
      landingDesign,
      mobileDesign,
      platformLabel,
      pwaLabel,
      targetDevices: appProfile?.targetDevices || [],
      targetPersona,
      userProblems,
      features,
      happyPathSteps,
      entities,
      translatedFields,
      rules,
      pages,
      brandMood,
      uiTone,
      stackText,
      securityText,
      milestones,
      scheduleText,
      workstreamRaci,
      confirmedCount,
      totalPillars: corePillars.length,
      themeColor: plan.design?.themeColor || '#2563EB',
      accentColor: plan.design?.accentColor || '#38BDF8',
      aesthetic: plan.design?.aesthetic || '',
    };
  }, [plan, formInputs, lockedChapters, pick]);

  const isChLocked = (chId: number) =>
    lockedChapters.includes(chId) ||
    Boolean(
      GOGUMA_CHAPTERS.find((c) => c.id === chId)?.sections.some(
        (s) => formInputs?.[`${chId}_${s.key}`]?.isLocked
      )
    );

  const renderMissingSlot = (label: string, chapterId: number, sectionKey: string) => (
    <div
      role="button"
      tabIndex={0}
      onClick={() => jumpTo(chapterId, sectionKey)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          jumpTo(chapterId, sectionKey);
        }
      }}
      className="w-full text-left px-3.5 py-2.5 rounded-[2px] border border-dashed border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] transition-colors flex items-center justify-between gap-3 cursor-pointer group outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
    >
      <div className="flex items-center gap-2 min-w-0">
        <CircleDashed size={13} className="text-[var(--theme-ink-muted)] shrink-0" />
        <span className="text-xs text-[var(--theme-ink-secondary)] truncate">{label}</span>
      </div>
      <Tooltip
        content={pick({
          ko: '미정 · AI에게 추천받기',
          en: 'Empty · Open / Ask AI',
          ja: '未定 · AIに提案してもらう',
          id: 'Kosong · Tanya AI',
        })}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            jumpTo(chapterId, sectionKey);
          }}
          aria-label={pick({
            ko: `${label} · AI에게 추천받기`,
            en: `${label} · Open / Ask AI`,
            ja: `${label} · AIに提案してもらう`,
            id: `${label} · Tanya AI`,
          })}
          className="w-6 h-6 inline-flex items-center justify-center rounded-[2px] text-[var(--theme-ink-strong)] hover:bg-[var(--theme-stage)] shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
        >
          <Sparkles size={12} />
        </button>
      </Tooltip>
    </div>
  );

  const sectionBorderClass = (chapters: number[]) =>
    chapters.includes(currentChapter)
      ? 'border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)]'
      : 'border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)]';

  return (
    <div className="w-full h-full overflow-y-auto custom-scroll bg-[var(--theme-stage)] p-4 sm:p-6">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Blueprint Readiness Summary Header */}
        <div className="p-4 sm:p-5 rounded-[2px] border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 text-[11px] text-[var(--theme-ink-muted)]">
              <span className="font-mono font-semibold text-[var(--theme-ink-strong)]">
                {pick({ ko: '무(無)샘플 라이브 청사진', en: 'ZERO-SAMPLE LIVE BLUEPRINT', ja: '無サンプル・ライブ設計図', id: 'BLUEPRINT LANGSUNG TANPA SAMPEL' })}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {pick({
                  ko: `핵심 축 ${blueprint.confirmedCount}/${blueprint.totalPillars} 확정됨`,
                  en: `${blueprint.confirmedCount}/${blueprint.totalPillars} core pillars defined`,
                  ja: `主要軸 ${blueprint.confirmedCount}/${blueprint.totalPillars} 確定`,
                  id: `${blueprint.confirmedCount}/${blueprint.totalPillars} pilar terisi`,
                })}
              </span>
            </div>
            <p className="text-xs text-[var(--theme-ink-secondary)] leading-relaxed">
              {pick({
                ko: '사용자가 직접 확정하거나 AI와 함께 정리한 사양만 실시간으로 표시합니다. 가짜 샘플 데이터는 생성하지 않습니다.',
                en: 'Reflects only what you have explicitly defined or confirmed—zero fabricated CRUD placeholder rows.',
                ja: 'ユーザーが確定・入力した仕様のみをリアルタイム表示します。仮のダミーデータは生成しません。',
                id: 'Hanya menampilkan spesifikasi yang Anda tetapkan—tanpa data contoh buatan.',
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenAiArchitect && (
              <Tooltip
                content={pick({
                  ko: 'AI 아키텍트 인터뷰',
                  en: 'AI Architect Interview',
                  ja: 'AIインタビュー',
                  id: 'Wawancara AI',
                })}
              >
                <button
                  type="button"
                  onClick={onOpenAiArchitect}
                  aria-label={pick({
                    ko: 'AI 아키텍트 인터뷰',
                    en: 'AI Architect Interview',
                    ja: 'AIインタビュー',
                    id: 'Wawancara AI',
                  })}
                  className="w-8 h-8 rounded-[2px] border border-[var(--theme-border-strong)] bg-[var(--theme-canvas)] hover:bg-[var(--theme-stage)] text-[var(--theme-ink-strong)] inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                >
                  <Sparkles size={14} />
                </button>
              </Tooltip>
            )}
            <Tooltip
              content={
                hasCachedPrototype
                  ? pick({ ko: 'AI 도메인 시뮬레이션 보기', en: 'Open AI Simulation', ja: 'AIシミュレーションを見る', id: 'Lihat Simulasi AI' })
                  : pick({ ko: 'AI 도메인 프로토타입 생성', en: 'Generate AI Prototype', ja: 'AIプロトタイプ生成', id: 'Buat Prototipe AI' })
              }
            >
              <button
                type="button"
                onClick={onOpenPrototypeTab}
                aria-label={
                  hasCachedPrototype
                    ? pick({ ko: 'AI 도메인 시뮬레이션 보기', en: 'Open AI Simulation', ja: 'AIシミュレーションを見る', id: 'Lihat Simulasi AI' })
                    : pick({ ko: 'AI 도메인 프로토타입 생성', en: 'Generate AI Prototype', ja: 'AIプロトタイプ生成', id: 'Buat Prototipe AI' })
                }
                className="w-8 h-8 rounded-[2px] bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] text-[var(--theme-btn-text)] hover:text-[var(--theme-hover-text)] inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
              >
                <Play size={14} />
              </button>
            </Tooltip>
          </div>
        </div>

        {/* 0ms Cross-Chapter Consistency & Gap Report */}
        {gapReport.issues.length > 0 && (
          <div className="p-4 rounded-[2px] border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-[var(--theme-ink-strong)]">
                <AlertTriangle size={13} className="text-[var(--theme-warning)] shrink-0" />
                <span>
                  {pick({
                    ko: '교차 챕터 정합성 점검 (0ms)',
                    en: 'Cross-Chapter Consistency Check',
                    ja: '章間整合性チェック',
                    id: 'Pemeriksaan Konsistensi Lintas Bab',
                  })}
                </span>
                <span className="font-mono text-[11px] text-[var(--theme-ink-muted)] tabular-nums">
                  · {gapReport.issues.length}
                </span>
              </div>
              <Tooltip
                content={pick({
                  ko: 'Ch.09 엣지 케이스 감사',
                  en: 'Full Audit in Ch.09',
                  ja: 'Ch.09 で詳細監査',
                  id: 'Audit Lengkap di Bab 09',
                })}
              >
                <button
                  type="button"
                  onClick={() => jumpTo(9)}
                  aria-label={pick({
                    ko: 'Ch.09 엣지 케이스 감사',
                    en: 'Full Audit in Ch.09',
                    ja: 'Ch.09 で詳細監査',
                    id: 'Audit Lengkap di Bab 09',
                  })}
                  className="w-6 h-6 rounded-[2px] flex items-center justify-center text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:bg-[var(--theme-stage)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                >
                  <ArrowUpRight size={13} />
                </button>
              </Tooltip>
            </div>
            <div className="divide-y divide-[var(--theme-border-hairline)] border border-[var(--theme-border-hairline)] rounded-[2px]">
              {gapReport.issues.slice(0, 4).map((issue) => (
                <div
                  key={issue.id}
                  className="px-3 py-2 flex items-center justify-between gap-3 text-xs bg-[var(--theme-stage)]"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span
                      className={`font-mono text-[10px] font-bold uppercase shrink-0 ${
                        issue.severity === 'critical'
                          ? 'text-[var(--theme-danger)]'
                          : issue.severity === 'warning'
                          ? 'text-[var(--theme-warning)]'
                          : 'text-[var(--theme-ink-muted)]'
                      }`}
                    >
                      [{issue.severity}]
                    </span>
                    <span className="text-[var(--theme-ink-primary)] truncate">{issue.title}</span>
                  </div>
                  <Tooltip
                    content={pick({
                      ko: `Ch.0${issue.targetChapter}로 이동`,
                      en: `Jump to Ch.0${issue.targetChapter}`,
                      ja: `Ch.0${issue.targetChapter}へ移動`,
                      id: `Ke Bab 0${issue.targetChapter}`,
                    })}
                  >
                    <button
                      type="button"
                      onClick={() => jumpTo(issue.targetChapter, issue.targetSection)}
                      aria-label={pick({
                        ko: `Ch.0${issue.targetChapter}로 이동`,
                        en: `Jump to Ch.0${issue.targetChapter}`,
                        ja: `Ch.0${issue.targetChapter}へ移動`,
                        id: `Ke Bab 0${issue.targetChapter}`,
                      })}
                      className="w-6 h-6 rounded-[2px] flex items-center justify-center text-[var(--theme-ink-strong)] hover:bg-[var(--theme-canvas)] shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                    >
                      <ArrowUpRight size={13} />
                    </button>
                  </Tooltip>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 01 · Service Identity, Platform & Design Direction */}
        <section className={`p-5 rounded-[2px] border space-y-4 transition-colors ${sectionBorderClass([1, 5])}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--theme-border-hairline)]">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono font-bold text-[var(--theme-ink-strong)] tabular-nums">01</span>
              <span className="font-semibold text-[var(--theme-ink-strong)]">
                {pick({ ko: '서비스 정의 · 플랫폼 · 디자인 토큰', en: 'Service Identity · Platform · Design', ja: 'サービス定義・プラットフォーム・デザイン', id: 'Identitas Layanan · Platform · Desain' })}
              </span>
              {(isChLocked(1) || isChLocked(5)) && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--theme-ink-muted)]">
                  <span aria-hidden="true">·</span>
                  <Lock size={11} />
                  <span>{pick({ ko: '잠금', en: 'Locked', ja: 'ロック', id: 'Terkunci' })}</span>
                </span>
              )}
            </div>
            <Tooltip content={pick({ ko: '01 편집', en: 'Edit Ch.01', ja: '01 編集', id: 'Ubah Bab 01' })}>
              <button
                type="button"
                onClick={() => jumpTo(1, 'project_name')}
                aria-label={pick({ ko: '01 편집', en: 'Edit Ch.01', ja: '01 編集', id: 'Ubah Bab 01' })}
                className="w-6 h-6 rounded-[2px] flex items-center justify-center text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:bg-[var(--theme-stage)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
              >
                <Pencil size={12} />
              </button>
            </Tooltip>
          </div>

          <div className="space-y-2.5">
            {blueprint.projectName ? (
              <h3 className="text-lg font-bold tracking-tight text-[var(--theme-ink-strong)]">
                {blueprint.projectName}
              </h3>
            ) : (
              renderMissingSlot(
                pick({ ko: '서비스 명칭 및 한 줄 정의', en: 'Service name & one-line definition', ja: 'サービス名称・概要', id: 'Nama layanan & definisi singkat' }),
                1,
                'project_name'
              )
            )}

            {blueprint.purpose ? (
              <p className="text-xs sm:text-[13px] text-[var(--theme-ink-primary)] leading-relaxed whitespace-pre-line">
                {blueprint.purpose}
              </p>
            ) : (
              renderMissingSlot(
                pick({ ko: '개발 배경 및 해결하려는 핵심 목적', en: 'Problem background & core objective', ja: '開発背景と解決すべき課題', id: 'Latar belakang & tujuan utama' }),
                1,
                'problem_background'
              )
            )}
          </div>

          <div className="pt-3 border-t border-[var(--theme-border-hairline)] flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--theme-ink-secondary)]">
            <div className="flex flex-wrap items-center gap-2">
              <span>{blueprint.platformLabel}</span>
              {blueprint.pwaLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{blueprint.pwaLabel}</span>
                </>
              )}
              {blueprint.targetDevices.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[11px]">{blueprint.targetDevices.join(', ')}</span>
                </>
              )}
            </div>

            <div
              role="button"
              tabIndex={0}
              onClick={() => jumpTo(5, 'brand_mood')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  jumpTo(5, 'brand_mood');
                }
              }}
              className="inline-flex items-center gap-2 text-[11px] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] rounded-[2px] px-1 py-0.5"
            >
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-[1px] border border-[var(--theme-border-hairline)]" style={{ backgroundColor: blueprint.themeColor }} />
                <span className="w-2.5 h-2.5 rounded-[1px] border border-[var(--theme-border-hairline)]" style={{ backgroundColor: blueprint.accentColor }} />
              </span>
              <span>{blueprint.aesthetic || pick({ ko: '디자인 토큰 설정', en: 'Design tokens', ja: 'デザイントークン', id: 'Token desain' })}</span>
              <Tooltip content={pick({ ko: 'Ch.05 디자인 토큰 편집', en: 'Edit Ch.05 Design tokens', ja: 'Ch.05 編集', id: 'Ubah Token Desain' })}>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    jumpTo(5, 'brand_mood');
                  }}
                  aria-label={pick({ ko: 'Ch.05 디자인 토큰 편집', en: 'Edit Ch.05 Design tokens', ja: 'Ch.05 編集', id: 'Ubah Token Desain' })}
                  className="w-5 h-5 rounded-[2px] inline-flex items-center justify-center hover:bg-[var(--theme-stage)] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                >
                  <Pencil size={11} />
                </button>
              </Tooltip>
            </div>
          </div>

          {(blueprint.benchmarkData?.analyses.length || blueprint.benchmarkData?.recommendations.length || blueprint.benchmarkSummary) ? (
            <div className="pt-3 border-t border-[var(--theme-border-hairline)] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[var(--theme-ink-muted)]">
                  {pick({ ko: '벤치마크 & 비교 레퍼런스', en: 'Benchmark & Comparable References', ja: 'ベンチマーク＆比較リファレンス', id: 'Referensi Benchmark & Pembanding' })}
                </span>
                <Tooltip content={pick({ ko: '분석/추천 열기', en: 'Open Analyzer', ja: '分析を開く', id: 'Buka Analisis' })}>
                  <button
                    type="button"
                    onClick={() => jumpTo(1, 'benchmark_reference')}
                    aria-label={pick({ ko: '분석/추천 열기', en: 'Open Analyzer', ja: '分析を開く', id: 'Buka Analisis' })}
                    className="w-6 h-6 rounded-[2px] flex items-center justify-center text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:bg-[var(--theme-stage)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                  >
                    <ArrowUpRight size={13} />
                  </button>
                </Tooltip>
              </div>
              {blueprint.benchmarkData && (blueprint.benchmarkData.analyses.length > 0 || blueprint.benchmarkData.recommendations.length > 0) ? (
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {blueprint.benchmarkData.analyses.map((a) => (
                    <span
                      key={a.id}
                      className="px-2 py-0.5 border border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] font-semibold"
                    >
                      분석: {a.siteName}
                    </span>
                  ))}
                  {blueprint.benchmarkData.recommendations.map((r) => (
                    <span
                      key={r.id}
                      className="px-2 py-0.5 border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-secondary)]"
                    >
                      비교: {r.name}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[var(--theme-ink-secondary)] line-clamp-2 whitespace-pre-line">
                  {blueprint.benchmarkSummary}
                </p>
              )}
            </div>
          ) : (
            renderMissingSlot(
              pick({ ko: '벤치마크 사이트 URL 분석 & 비교 웹/앱 추천받기', en: 'Analyze a benchmark URL or get comparable app recommendations', ja: 'ベンチマークURLを分析・比較アプリを探す', id: 'Analisis URL benchmark atau cari aplikasi pembanding' }),
              1,
              'benchmark_reference'
            )
          )}
        </section>

        {/* 02 · Target Roles & User Pain Points */}
        <section className={`p-5 rounded-[2px] border space-y-3.5 transition-colors ${sectionBorderClass([2])}`}>
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--theme-border-hairline)]">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono font-bold text-[var(--theme-ink-strong)] tabular-nums">02</span>
              <span className="font-semibold text-[var(--theme-ink-strong)]">
                {pick({ ko: '타깃 사용자 · 역할 · 해결 과제', en: 'Target Users · Roles · Pain Points', ja: '対象ユーザー・課題', id: 'Pengguna Target · Kebutuhan' })}
              </span>
              {isChLocked(2) && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--theme-ink-muted)]">
                  <span aria-hidden="true">·</span>
                  <Lock size={11} />
                </span>
              )}
            </div>
            <Tooltip content={pick({ ko: '02 편집', en: 'Edit Ch.02', ja: '02 編集', id: 'Ubah Bab 02' })}>
              <button
                type="button"
                onClick={() => jumpTo(2, 'target_persona')}
                aria-label={pick({ ko: '02 편집', en: 'Edit Ch.02', ja: '02 編集', id: 'Ubah Bab 02' })}
                className="w-6 h-6 rounded-[2px] flex items-center justify-center text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:bg-[var(--theme-stage)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
              >
                <Pencil size={12} />
              </button>
            </Tooltip>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[var(--theme-ink-muted)]">
                {pick({ ko: '주요 사용자 및 역할', en: 'Target Persona & Roles', ja: '主な利用者と役割', id: 'Persona & Peran' })}
              </div>
              {blueprint.targetPersona ? (
                <p className="text-xs text-[var(--theme-ink-primary)] leading-relaxed whitespace-pre-line">
                  {blueprint.targetPersona}
                </p>
              ) : (
                renderMissingSlot(
                  pick({ ko: '누가 이 서비스를 사용하나요?', en: 'Who uses this service?', ja: '誰がこのサービスを使いますか？', id: 'Siapa pengguna layanan ini?' }),
                  2,
                  'target_persona'
                )
              )}
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[var(--theme-ink-muted)]">
                {pick({ ko: '해결하려는 불편 · 핵심 니즈', en: 'Pain Points & Needs', ja: '解決したい課題・ニーズ', id: 'Masalah & Kebutuhan' })}
              </div>
              {blueprint.userProblems ? (
                <p className="text-xs text-[var(--theme-ink-primary)] leading-relaxed whitespace-pre-line line-clamp-5">
                  {blueprint.userProblems}
                </p>
              ) : (
                renderMissingSlot(
                  pick({ ko: '사용자의 핵심 불편 사항', en: 'Key user pain points', ja: 'ユーザーの主な不満点', id: 'Masalah utama pengguna' }),
                  2,
                  'user_problems'
                )
              )}
            </div>
          </div>
        </section>

        {/* 03 · Confirmed Features & Happy Path Chain */}
        <section className={`p-5 rounded-[2px] border space-y-4 transition-colors ${sectionBorderClass([3])}`}>
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--theme-border-hairline)]">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono font-bold text-[var(--theme-ink-strong)] tabular-nums">03</span>
              <span className="font-semibold text-[var(--theme-ink-strong)]">
                {pick({ ko: '확정된 핵심 기능 및 사용자 흐름', en: 'Confirmed Features & Happy Path', ja: '確定した主要機能と利用フロー', id: 'Fitur Inti & Alur Pengguna' })}
              </span>
              {blueprint.features.length > 0 && (
                <span className="text-[11px] text-[var(--theme-ink-muted)] tabular-nums">
                  · {blueprint.features.length}
                </span>
              )}
              {isChLocked(3) && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--theme-ink-muted)]">
                  <span aria-hidden="true">·</span>
                  <Lock size={11} />
                </span>
              )}
            </div>
            <Tooltip content={pick({ ko: '03 편집', en: 'Edit Ch.03', ja: '03 編集', id: 'Ubah Bab 03' })}>
              <button
                type="button"
                onClick={() => jumpTo(3, 'key_features')}
                aria-label={pick({ ko: '03 편집', en: 'Edit Ch.03', ja: '03 編集', id: 'Ubah Bab 03' })}
                className="w-6 h-6 rounded-[2px] flex items-center justify-center text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:bg-[var(--theme-stage)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
              >
                <Pencil size={12} />
              </button>
            </Tooltip>
          </div>

          {blueprint.features.length > 0 ? (
            <ol className="divide-y divide-[var(--theme-border-hairline)] border border-[var(--theme-border-hairline)] rounded-[2px]">
              {blueprint.features.map((feat, idx) => (
                <li key={idx} className="px-3.5 py-2.5 text-xs flex items-start gap-3">
                  <span className="font-mono text-[11px] font-bold text-[var(--theme-ink-muted)] tabular-nums pt-0.5 shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="text-[var(--theme-ink-primary)] leading-relaxed">{feat}</span>
                </li>
              ))}
            </ol>
          ) : (
            renderMissingSlot(
              pick({ ko: '필수 핵심 기능 목록이 아직 비어 있습니다', en: 'No core features defined yet', ja: '必須機能がまだ定義されていません', id: 'Fitur inti belum diisi' }),
              3,
              'key_features'
            )
          )}

          <div className="pt-2 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--theme-ink-muted)]">
              <GitBranch size={12} />
              <span>{pick({ ko: '사용자 핵심 이용 흐름 (Happy Path)', en: 'End-to-End Happy Path', ja: 'ユーザー主要動線 (Happy Path)', id: 'Alur Pengguna Utama' })}</span>
            </div>

            {blueprint.happyPathSteps.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {blueprint.happyPathSteps.map((step, i) => (
                  <React.Fragment key={i}>
                    <span className="px-2.5 py-1.5 rounded-[2px] border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] text-[var(--theme-ink-strong)] font-medium">
                      <span className="font-mono text-[10px] text-[var(--theme-ink-muted)] mr-1.5 tabular-nums">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      {step}
                    </span>
                    {i < blueprint.happyPathSteps.length - 1 && (
                      <ArrowRight size={12} className="text-[var(--theme-ink-muted)] shrink-0" />
                    )}
                  </React.Fragment>
                ))}
              </div>
            ) : (
              renderMissingSlot(
                pick({ ko: '첫 진입부터 완료까지의 사용자 여정', en: 'Step-by-step user flow from entry to completion', ja: '開始から完了までの利用ステップ', id: 'Langkah alur pengguna dari awal hingga selesai' }),
                3,
                'happy_path'
              )
            )}
          </div>
        </section>

        {/* 04 · Defined Data Fields & Locked Business Rules */}
        <section className={`p-5 rounded-[2px] border space-y-4 transition-colors ${sectionBorderClass([4])}`}>
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--theme-border-hairline)]">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono font-bold text-[var(--theme-ink-strong)] tabular-nums">04</span>
              <span className="font-semibold text-[var(--theme-ink-strong)]">
                {pick({ ko: '정의된 데이터 항목 및 도메인 규칙', en: 'Defined Data Schema & Business Rules', ja: 'データ項目とドメインルール', id: 'Skema Data & Aturan Bisnis' })}
              </span>
              {isChLocked(4) && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--theme-ink-muted)]">
                  <span aria-hidden="true">·</span>
                  <Lock size={11} />
                </span>
              )}
            </div>
            <Tooltip content={pick({ ko: '04 편집', en: 'Edit Ch.04', ja: '04 編集', id: 'Ubah Bab 04' })}>
              <button
                type="button"
                onClick={() => jumpTo(4, 'data_columns')}
                aria-label={pick({ ko: '04 편집', en: 'Edit Ch.04', ja: '04 編集', id: 'Ubah Bab 04' })}
                className="w-6 h-6 rounded-[2px] flex items-center justify-center text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:bg-[var(--theme-stage)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
              >
                <Pencil size={12} />
              </button>
            </Tooltip>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[var(--theme-ink-muted)]">
              <div className="flex items-center gap-1.5">
                <Database size={12} />
                <span>
                  {pick({
                    ko: `도메인 데이터 모델 (${blueprint.entities.length}개 엔터티 · ${blueprint.translatedFields.length}개 필드)`,
                    en: `Domain Data Model (${blueprint.entities.length} entities · ${blueprint.translatedFields.length} fields)`,
                    ja: `データモデル (${blueprint.entities.length}エンティティ・${blueprint.translatedFields.length}項目)`,
                    id: `Model Data (${blueprint.entities.length} entitas · ${blueprint.translatedFields.length} kolom)`,
                  })}
                </span>
              </div>
            </div>
            {blueprint.entities.length > 0 && blueprint.translatedFields.length > 0 ? (
              <div className="space-y-2.5">
                {blueprint.entities.map((ent) => (
                  <div
                    key={ent.id}
                    className="p-3 rounded-[2px] border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-[var(--theme-ink-strong)]">
                          {ent.name}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--theme-ink-muted)]">
                          ({ent.tableName})
                        </span>
                      </div>
                      {ent.relations.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[var(--theme-ink-secondary)]">
                          {ent.relations.map((rel) => (
                            <span key={rel.id} className="inline-flex items-center gap-1">
                              <Link2 size={10} />
                              <span>
                                {rel.type} → {rel.targetEntityName} ({rel.foreignKeySnake})
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {ent.fields.map((field) => (
                        <div
                          key={`${ent.id}_${field.id}`}
                          className="px-2.5 py-1.5 rounded-[2px] border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-semibold text-[var(--theme-ink-strong)] truncate">
                            {field.label}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--theme-ink-muted)] shrink-0">
                            {field.camelCase} · {field.tsType}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              renderMissingSlot(
                pick({ ko: '저장할 데이터 항목 (예: 예약자, 일시, 상태, 금액)', en: 'Entity fields (e.g. name, date, status, amount)', ja: '保存するデータ項目', id: 'Kolom data yang disimpan' }),
                4,
                'data_columns'
              )
            )}
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--theme-ink-muted)]">
              <div className="flex items-center gap-1.5">
                <Shield size={12} />
                <span>
                  {pick({
                    ko: `비즈니스 규칙 (WHEN / THEN) · ${blueprint.rules.length}건`,
                    en: `Domain Business Rules · ${blueprint.rules.length}`,
                    ja: `ビジネスルール · ${blueprint.rules.length}件`,
                    id: `Aturan Bisnis · ${blueprint.rules.length}`,
                  })}
                </span>
              </div>
              <Tooltip content={pick({ ko: '규칙 관리', en: 'Manage rules', ja: 'ルール管理', id: 'Kelola aturan' })}>
                <button
                  type="button"
                  onClick={() => jumpTo(4, 'business_rules')}
                  aria-label={pick({ ko: '규칙 관리', en: 'Manage rules', ja: 'ルール管理', id: 'Kelola aturan' })}
                  className="w-6 h-6 rounded-[2px] flex items-center justify-center text-[var(--theme-ink-muted)] hover:text-[var(--theme-ink-strong)] hover:bg-[var(--theme-stage)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                >
                  <Pencil size={12} />
                </button>
              </Tooltip>
            </div>

            {blueprint.rules.length > 0 ? (
              <div className="space-y-2">
                {blueprint.rules.map((rule) => (
                  <div
                    key={rule.id}
                    className="p-3 rounded-[2px] border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-[var(--theme-ink-strong)]">{rule.sectionTitle}</span>
                      {rule.isLocked && (
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--theme-ink-strong)]">
                          <Lock size={10} />
                          <span>LOCKED</span>
                        </span>
                      )}
                    </div>
                    <div className="text-[var(--theme-ink-primary)]">
                      <span className="font-mono text-[10px] font-bold text-[var(--theme-ink-muted)] mr-1.5">WHEN</span>
                      {rule.when || pick({ ko: '조건 미입력', en: 'Unspecified condition', ja: '条件未入力', id: 'Kondisi belum diisi' })}
                    </div>
                    <div className="text-[var(--theme-ink-strong)] font-medium">
                      <span className="font-mono text-[10px] font-bold text-[var(--theme-ink-muted)] mr-1.5">THEN</span>
                      {rule.then || pick({ ko: '동작 미입력', en: 'Unspecified action', ja: '動作未入力', id: 'Aksi belum diisi' })}
                    </div>
                    {rule.exception && (
                      <div className="text-[var(--theme-ink-secondary)]">
                        <span className="font-mono text-[10px] font-bold text-[var(--theme-ink-muted)] mr-1.5">EXCEPT</span>
                        {rule.exception}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              renderMissingSlot(
                pick({ ko: '예외/차단/승인 규칙 (WHEN / THEN)', en: 'Exception & validation rules (WHEN / THEN)', ja: '例外・検証ルール (WHEN / THEN)', id: 'Aturan pengecualian & validasi' }),
                4,
                'business_rules'
              )
            )}
          </div>
        </section>

        {/* 06 · Screen Architecture (IA) */}
        <section className={`p-5 rounded-[2px] border space-y-3.5 transition-colors ${sectionBorderClass([6])}`}>
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--theme-border-hairline)]">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono font-bold text-[var(--theme-ink-strong)] tabular-nums">06</span>
              <span className="font-semibold text-[var(--theme-ink-strong)]">
                {pick({ ko: '화면 구조 (IA)', en: 'Screen Architecture (IA)', ja: '画面構造 (IA)', id: 'Arsitektur Layar (IA)' })}
              </span>
              {blueprint.pages.length > 0 && (
                <span className="text-[11px] text-[var(--theme-ink-muted)] tabular-nums">
                  · {blueprint.pages.length}
                </span>
              )}
              {isChLocked(6) && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--theme-ink-muted)]">
                  <span aria-hidden="true">·</span>
                  <Lock size={11} />
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              {blueprint.pages.length > 0 && onOpenSitemapTab && (
                <Tooltip content={pick({ ko: '트리 구조도 보기', en: 'Open Tree Map', ja: 'ツリー図', id: 'Peta Pohon' })}>
                  <button
                    type="button"
                    onClick={onOpenSitemapTab}
                    aria-label={pick({ ko: '트리 구조도 보기', en: 'Open Tree Map', ja: 'ツリー図', id: 'Peta Pohon' })}
                    className="w-6 h-6 rounded-[2px] flex items-center justify-center text-[var(--theme-ink-strong)] hover:bg-[var(--theme-stage)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                  >
                    <GitBranch size={13} />
                  </button>
                </Tooltip>
              )}
              <Tooltip content={pick({ ko: '06 편집', en: 'Edit Ch.06', ja: '06 編集', id: 'Ubah Bab 06' })}>
                <button
                  type="button"
                  onClick={() => jumpTo(6, 'pages_structure')}
                  aria-label={pick({ ko: '06 편집', en: 'Edit Ch.06', ja: '06 編集', id: 'Ubah Bab 06' })}
                  className="w-6 h-6 rounded-[2px] flex items-center justify-center text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:bg-[var(--theme-stage)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                >
                  <Pencil size={12} />
                </button>
              </Tooltip>
            </div>
          </div>

          {blueprint.pages.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {blueprint.pages.map((page, idx) => (
                <div
                  key={`${page.route}-${idx}`}
                  className="p-3 rounded-[2px] border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--theme-ink-strong)] truncate">{page.name}</span>
                    <span className="font-mono text-[10px] text-[var(--theme-ink-muted)] shrink-0">{page.route}</span>
                  </div>
                  {page.purpose && (
                    <p className="text-[11px] text-[var(--theme-ink-secondary)] line-clamp-2 leading-relaxed">
                      {page.purpose}
                    </p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            renderMissingSlot(
              pick({ ko: '화면 목록과 경로(Route)가 아직 정의되지 않았습니다', en: 'Screen list & routes not defined yet', ja: '画面一覧とルートが未定義です', id: 'Daftar layar & rute belum diisi' }),
              6,
              'pages_structure'
            )
          )}

          {/* First-Screen Landing & Mobile Welcome Wireframe Summary */}
          {blueprint.hasScreenDesign ? (
            <div className="pt-3 border-t border-[var(--theme-border-hairline)] space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[var(--theme-ink-muted)]">
                  {pick({ ko: '첫 화면(랜딩 · 모바일 웰컴) 설계', en: 'First-Screen (Landing & Welcome) Design', ja: 'トップ・ウェルカム画面設計', id: 'Desain Layar Pertama' })}
                </span>
                <Tooltip content={pick({ ko: '와이어프레임 수정', en: 'Edit Wireframe', ja: 'ワイヤーフレーム編集', id: 'Ubah Wireframe' })}>
                  <button
                    type="button"
                    onClick={() => jumpTo(6, 'nav_hierarchy')}
                    aria-label={pick({ ko: '와이어프레임 수정', en: 'Edit Wireframe', ja: 'ワイヤーフレーム編集', id: 'Ubah Wireframe' })}
                    className="w-6 h-6 rounded-[2px] flex items-center justify-center text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:bg-[var(--theme-stage)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                  >
                    <Pencil size={12} />
                  </button>
                </Tooltip>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] space-y-1">
                  <div className="font-bold text-[var(--theme-ink-strong)]">
                    {pick({ ko: '웹 랜딩 구성', en: 'Web Landing', ja: 'Webランディング', id: 'Landing Web' })} · {blueprint.landingDesign.heroStyle}
                  </div>
                  <div className="text-[11px] text-[var(--theme-ink-secondary)] truncate">
                    {blueprint.landingDesign.heroHeadline}
                  </div>
                  {blueprint.landingDesign.sections.length > 0 && (
                    <div className="text-[11px] font-mono text-[var(--theme-ink-muted)] truncate">
                      {blueprint.landingDesign.sections.map((s) => `${s.title}[${s.columns}단]`).join(' · ')}
                    </div>
                  )}
                </div>

                <div className="p-2.5 border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] space-y-1">
                  <div className="font-bold text-[var(--theme-ink-strong)]">
                    {pick({ ko: '모바일 웰컴 구성', en: 'Mobile Welcome', ja: 'モバイルホーム', id: 'Welcome Seluler' })} · {blueprint.mobileDesign.columns}열 {blueprint.mobileDesign.widgetCount}위젯
                  </div>
                  <div className="text-[11px] text-[var(--theme-ink-secondary)] truncate">
                    {blueprint.mobileDesign.welcomeHeadline}
                  </div>
                  {blueprint.mobileDesign.bottomNav && (
                    <div className="text-[11px] font-mono text-[var(--theme-ink-muted)] truncate">
                      탭: {blueprint.mobileDesign.bottomTabItems.map((t) => t.label).join(' · ')}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            renderMissingSlot(
              pick({ ko: '웹 랜딩 섹션 또는 모바일 웰컴·하단 탭 직접 설계하기', en: 'Design Web Landing sections or Mobile Welcome widgets/tabs', ja: 'Webランディング・モバイルホーム画面を直接設計する', id: 'Rancang bagian Landing Web atau Welcome Seluler' }),
              6,
              'nav_hierarchy'
            )
          )}
        </section>

        {/* 07–08 · Architecture, Security & Milestones */}
        <section className={`p-5 rounded-[2px] border space-y-3.5 transition-colors ${sectionBorderClass([7, 8, 9])}`}>
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--theme-border-hairline)]">
            <div className="flex items-center gap-2 text-xs">
              <Layers size={13} className="text-[var(--theme-ink-strong)]" />
              <span className="font-semibold text-[var(--theme-ink-strong)]">
                {pick({ ko: '07–08 · 기술 스택 · 보안 · 출시 로드맵', en: '07–08 · Tech Stack · Security · Roadmap', ja: '07–08 · 技術・セキュリティ・工程', id: '07–08 · Stack · Keamanan · Peta Jalan' })}
              </span>
            </div>
            <Tooltip content={pick({ ko: '07–08 편집', en: 'Edit 07–08', ja: '07–08 編集', id: 'Ubah 07–08' })}>
              <button
                type="button"
                onClick={() => jumpTo(currentChapter >= 7 && currentChapter <= 8 ? currentChapter : 7)}
                aria-label={pick({ ko: '07–08 편집', en: 'Edit 07–08', ja: '07–08 編集', id: 'Ubah 07–08' })}
                className="w-6 h-6 rounded-[2px] flex items-center justify-center text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:bg-[var(--theme-stage)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
              >
                <Pencil size={12} />
              </button>
            </Tooltip>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[var(--theme-ink-muted)]">
                {pick({ ko: '기술 스택 · 데이터 보안', en: 'Tech Stack · Security', ja: '技術スタック・セキュリティ', id: 'Stack · Keamanan' })}
              </div>
              {blueprint.stackText || blueprint.securityText ? (
                <div className="space-y-1 text-xs text-[var(--theme-ink-primary)] leading-relaxed">
                  {blueprint.stackText && <p className="line-clamp-3">{blueprint.stackText}</p>}
                  {blueprint.securityText && <p className="text-[var(--theme-ink-secondary)] line-clamp-2">{blueprint.securityText}</p>}
                </div>
              ) : (
                renderMissingSlot(
                  pick({ ko: '기술 스택 및 데이터 보안 기준', en: 'Tech stack & security requirements', ja: '技術スタック・セキュリティ要件', id: 'Persyaratan stack & keamanan' }),
                  7,
                  'stack_requirements'
                )
              )}
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[var(--theme-ink-muted)]">
                {pick({ ko: '개발 마일스톤', en: 'Development Milestones', ja: '開発マイルストーン', id: 'Tonggak Pengembangan' })}
              </div>
              {blueprint.milestones.length > 0 ? (
                <ul className="space-y-1 text-xs text-[var(--theme-ink-primary)]">
                  {blueprint.milestones.slice(0, 4).map((ms, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <CheckCircle2 size={12} className="text-[var(--theme-ink-muted)] shrink-0 mt-0.5" />
                      <span className="line-clamp-1">{ms}</span>
                    </li>
                  ))}
                </ul>
              ) : blueprint.scheduleText ? (
                <ul className="space-y-1 text-xs text-[var(--theme-ink-primary)]">
                  {blueprint.scheduleText
                    .split('\n')
                    .filter(Boolean)
                    .slice(0, 5)
                    .map((line, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <CheckCircle2 size={12} className="text-[var(--theme-ink-muted)] shrink-0 mt-0.5" />
                        <span className="line-clamp-1">{line}</span>
                      </li>
                    ))}
                </ul>
              ) : (
                renderMissingSlot(
                  pick({ ko: '단계별 출시 일정 및 마일스톤', en: 'Release milestones & rollout gates', ja: 'リリース工程・マイルストーン', id: 'Jadwal & tonggak rilis' }),
                  8,
                  'milestone_phases'
                )
              )}
            </div>
          </div>

          {/* Workstream RACI Summary */}
          {blueprint.workstreamRaci.rows.length > 0 && (
            <div className="pt-3 border-t border-[var(--theme-border-hairline)] space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-[var(--theme-ink-muted)]">
                  {pick({
                    ko: '영역별 RACI 역할 분담 요약',
                    en: 'Workstream RACI Ownership Summary',
                    ja: '領域別 RACI 役割分担サマリー',
                    id: 'Ringkasan Kepemilikan RACI',
                  })}
                </span>
                <Tooltip content={pick({ ko: 'RACI 편집', en: 'Edit RACI', ja: 'RACI 編集', id: 'Ubah RACI' })}>
                  <button
                    type="button"
                    onClick={() => jumpTo(8, 'rollout_readiness')}
                    aria-label={pick({ ko: 'RACI 편집', en: 'Edit RACI', ja: 'RACI 編集', id: 'Ubah RACI' })}
                    className="w-6 h-6 rounded-[2px] flex items-center justify-center text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:bg-[var(--theme-stage)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                  >
                    <Pencil size={12} />
                  </button>
                </Tooltip>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {blueprint.workstreamRaci.rows.map((row) => {
                  const rOwners = blueprint.workstreamRaci.roles.filter(
                    (role) => row.assignments[role] === 'R'
                  );
                  const aOwners = blueprint.workstreamRaci.roles.filter(
                    (role) => row.assignments[role] === 'A'
                  );
                  return (
                    <div
                      key={row.id}
                      className="px-2.5 py-1 rounded-[2px] border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] text-[var(--theme-ink-primary)] flex items-center gap-1.5"
                    >
                      <span className="font-bold text-[var(--theme-ink-strong)]">{row.workstream}</span>
                      <span className="font-mono text-[10px] text-[var(--theme-ink-secondary)]">
                        R:{rOwners.length ? rOwners.join('/') : '미정'}
                        {aOwners.length ? ` · A:${aOwners.join('/')}` : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Compact Workstream Gantt Chart */}
          {blueprint.scheduleText && <RoadmapChart schedule={blueprint.scheduleText} compact />}
        </section>
      </div>
    </div>
  );
};

export default LiveBlueprintView;
