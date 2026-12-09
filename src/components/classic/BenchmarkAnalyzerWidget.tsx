import React, { useMemo, useState } from 'react';
import {
  Globe,
  Sparkles,
  Loader2,
  ExternalLink,
  Plus,
  Check,
  AlertTriangle,
  Trash2,
  Compass,
  Layers,
  Database,
  Layout,
  Palette,
  ArrowUpRight,
} from 'lucide-react';
import {
  BenchmarkCompetitorSuggestion,
  BenchmarkSiteAnalysis,
  BenchmarkSpecData,
  FormInputEntity,
  SitePlan,
} from '../../types';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  analyzeBenchmarkUrlWithAi,
  formatBenchmarkMarkdownSummary,
  isSafeExternalHttpUrl,
  recommendBenchmarkCompetitorsWithAi,
} from '../../lib/benchmarkAnalyzer';
import { markdownOrTextToHtml, stripHtmlToPlainText } from '../../lib/documentAttachmentParser';
import { parseDataColumnsInput } from '../../lib/schemaTranslator';
import { Tooltip } from '../guide/Tooltip';

interface BenchmarkAnalyzerWidgetProps {
  plan: SitePlan;
  setPlan: (plan: SitePlan) => void;
  formInputs: Record<string, FormInputEntity>;
  onInputChange: (chapterId: number, sectionKey: string, text: string) => void;
  largeTextMode?: boolean;
  isLocked?: boolean;
}

export const BenchmarkAnalyzerWidget: React.FC<BenchmarkAnalyzerWidgetProps> = ({
  plan,
  setPlan,
  formInputs,
  onInputChange,
  largeTextMode = false,
  isLocked = false,
}) => {
  const { language, pick } = useLanguage();

  const benchmarkData: BenchmarkSpecData = useMemo(() => {
    const existing = plan.metadata?.projectOverview?.benchmarkData;
    return {
      primaryUrl: existing?.primaryUrl || plan.metadata?.projectOverview?.benchmarkUrl || '',
      analyses: Array.isArray(existing?.analyses) ? existing.analyses : [],
      recommendations: Array.isArray(existing?.recommendations) ? existing.recommendations : [],
      adoptedItems: Array.isArray(existing?.adoptedItems) ? existing.adoptedItems : [],
      adoptedKeys: Array.isArray(existing?.adoptedKeys) ? existing.adoptedKeys : [],
    };
  }, [plan.metadata?.projectOverview]);

  const [urlInput, setUrlInput] = useState(benchmarkData.primaryUrl || '');
  const [isAnalyzingUrl, setIsAnalyzingUrl] = useState(false);
  const [isRecommending, setIsRecommending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [recSources, setRecSources] = useState<{ title: string; uri: string }[]>([]);

  const adoptedSet = useMemo(
    () => new Set([...(benchmarkData.adoptedKeys || []), ...benchmarkData.adoptedItems]),
    [benchmarkData.adoptedKeys, benchmarkData.adoptedItems]
  );

  const persistBenchmarkState = (
    nextData: BenchmarkSpecData,
    overridePlan?: SitePlan,
    syncSectionMarkdown = true
  ) => {
    const basePlan = overridePlan || plan;
    const summaryMd = formatBenchmarkMarkdownSummary(nextData);
    const updatedPlan: SitePlan = {
      ...basePlan,
      metadata: {
        ...basePlan.metadata,
        projectOverview: {
          ...basePlan.metadata.projectOverview,
          benchmarkUrl: nextData.primaryUrl,
          benchmarkAnalysis: summaryMd,
          reference: nextData.analyses.map((a) => a.siteName).join(', '),
          benchmarkData: nextData,
        },
      },
    };
    setPlan(updatedPlan);
    if (syncSectionMarkdown && summaryMd) {
      onInputChange(1, 'benchmark_reference', markdownOrTextToHtml(summaryMd));
    }
  };

  const flashStatus = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => {
      setStatusMsg((curr) => (curr === msg ? null : curr));
    }, 3600);
  };

  const handleAnalyzeUrl = async (overrideUrl?: string) => {
    if (isLocked || isAnalyzingUrl) return;
    const target = (overrideUrl ?? urlInput).trim();
    if (!target) {
      setErrorMsg(
        pick({
          ko: '분석할 벤치마킹 사이트 주소를 입력해 주세요. (예: https://linear.app)',
          en: 'Enter a benchmark website URL to analyze (e.g., https://linear.app).',
          ja: '分析するベンチマークサイトのURLを入力してください。',
          id: 'Masukkan URL situs benchmark untuk dianalisis.',
        })
      );
      return;
    }
    setErrorMsg(null);
    setIsAnalyzingUrl(true);
    try {
      const { analysis, modelLabel } = await analyzeBenchmarkUrlWithAi({
        rawUrl: target,
        plan,
        formInputs,
        language,
      });

      const filteredExisting = benchmarkData.analyses.filter((a) => a.url !== analysis.url);
      const nextData: BenchmarkSpecData = {
        ...benchmarkData,
        primaryUrl: analysis.url,
        analyses: [analysis, ...filteredExisting].slice(0, 4),
      };
      setUrlInput(analysis.url);
      persistBenchmarkState(nextData);
      flashStatus(
        pick({
          ko: `${analysis.siteName} 사이트 분석 완료 (${modelLabel}) — 아래 항목을 클릭해 Ch.1~Ch.6 사양서에 반영하세요.`,
          en: `Analyzed ${analysis.siteName} (${modelLabel}). Click any insight below to elevate your specs.`,
          ja: `${analysis.siteName} の分析が完了しました（${modelLabel}）。`,
          id: `Analisis ${analysis.siteName} selesai (${modelLabel}).`,
        })
      );
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          pick({
            ko: '벤치마크 사이트를 분석하지 못했습니다.',
            en: 'Failed to analyze the benchmark URL.',
            ja: 'ベンチマークサイトの分析に失敗しました。',
            id: 'Gagal menganalisis URL benchmark.',
          })
      );
    } finally {
      setIsAnalyzingUrl(false);
    }
  };

  const handleRecommendCompetitors = async () => {
    if (isLocked || isRecommending) return;
    setErrorMsg(null);
    setIsRecommending(true);
    try {
      const { recommendations, groundingSources, modelLabel } = await recommendBenchmarkCompetitorsWithAi({
        primaryUrl: urlInput.trim() || benchmarkData.primaryUrl,
        latestAnalysis: benchmarkData.analyses[0],
        plan,
        formInputs,
        language,
      });

      const nextData: BenchmarkSpecData = {
        ...benchmarkData,
        recommendations,
      };
      setRecSources(groundingSources);
      persistBenchmarkState(nextData);
      flashStatus(
        pick({
          ko: `AI가 비교 가능한 웹/앱 ${recommendations.length}곳을 추천했습니다 (${modelLabel}).`,
          en: `AI recommended ${recommendations.length} comparable services (${modelLabel}).`,
          ja: `AIが比較サービス${recommendations.length}件を推薦しました（${modelLabel}）。`,
          id: `AI merekomendasikan ${recommendations.length} layanan pembanding (${modelLabel}).`,
        })
      );
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          pick({
            ko: '비교 웹/앱 추천을 생성하지 못했습니다.',
            en: 'Failed to recommend comparable apps.',
            ja: '比較サービスの推薦に失敗しました。',
            id: 'Gagal merekomendasikan aplikasi pembanding.',
          })
      );
    } finally {
      setIsRecommending(false);
    }
  };

  const markAdopted = (badgeKey: string, summaryLine: string, updatedPlan?: SitePlan) => {
    const nextAdoptedItems = Array.from(new Set([...benchmarkData.adoptedItems, summaryLine]));
    const nextAdoptedKeys = Array.from(new Set([...(benchmarkData.adoptedKeys || []), badgeKey]));
    const nextData: BenchmarkSpecData = {
      ...benchmarkData,
      adoptedItems: nextAdoptedItems,
      adoptedKeys: nextAdoptedKeys,
    };
    persistBenchmarkState(nextData, updatedPlan, true);
  };

  const appendTextToSection = (chapterId: number, sectionKey: string, addition: string) => {
    const existingPlain = stripHtmlToPlainText(formInputs?.[`${chapterId}_${sectionKey}`]?.userRawInput || '');
    if (existingPlain.includes(addition.trim())) return;
    const nextPlain = existingPlain ? `${existingPlain}\n- ${addition.trim()}` : `- ${addition.trim()}`;
    onInputChange(chapterId, sectionKey, markdownOrTextToHtml(nextPlain));
  };

  const handleAdoptFeatureToCh3 = (tag: string, featureText: string) => {
    if (isLocked) return;
    appendTextToSection(3, 'key_features', featureText);
    markAdopted(tag, `[Ch.3 기능] ${featureText}`);
    flashStatus(
      pick({
        ko: `Ch.3 핵심 기능에 추가했습니다: "${featureText}"`,
        en: `Added to Ch.3 Core Features: "${featureText}"`,
        ja: `Ch.3 主要機能に追加しました: "${featureText}"`,
        id: `Ditambahkan ke Fitur Inti Bab 3: "${featureText}"`,
      })
    );
  };

  const handleAdoptDifferentiationToCh1 = (tag: string, diffText: string) => {
    if (isLocked) return;
    appendTextToSection(1, 'problem_background', `[차별화 전략] ${diffText}`);
    markAdopted(tag, `[Ch.1 차별화] ${diffText}`);
    flashStatus(
      pick({
        ko: `Ch.1 개발 배경/차별화 전략에 반영했습니다.`,
        en: `Added differentiation point to Ch.1 Background.`,
        ja: `Ch.1 背景・差別化戦略に反映しました。`,
        id: `Poin diferensiasi ditambahkan ke Latar Belakang Bab 1.`,
      })
    );
  };

  const handleAdoptUxToCh5 = (tag: string, uxText: string) => {
    if (isLocked) return;
    appendTextToSection(5, 'brand_mood', `[벤치마크 UX 참고] ${uxText}`);
    markAdopted(tag, `[Ch.5 UX] ${uxText}`);
    flashStatus(
      pick({
        ko: `Ch.5 디자인 시스템 방향에 반영했습니다.`,
        en: `Added UX takeaway to Ch.5 Design System.`,
        ja: `Ch.5 デザインシステムに反映しました。`,
        id: `Referensi UX ditambahkan ke Sistem Desain Bab 5.`,
      })
    );
  };

  const handleAdoptDataFieldsToCh4 = (tag: string, fields: string[]) => {
    if (isLocked || fields.length === 0) return;
    const existingRaw = formInputs?.['4_data_columns']?.userRawInput || '';
    const existingCols = parseDataColumnsInput(existingRaw);
    const merged = Array.from(new Set([...existingCols, ...fields]));
    onInputChange(4, 'data_columns', merged.join(', '));
    markAdopted(tag, `[Ch.4 데이터 필드] ${fields.join(', ')}`);
    flashStatus(
      pick({
        ko: `Ch.4 데이터 항목에 ${fields.length}개 필드를 병합했습니다.`,
        en: `Merged ${fields.length} suggested fields into Ch.4 Data Schema.`,
        ja: `Ch.4 データ項目に${fields.length}件のフィールドを追加しました。`,
        id: `Menggabungkan ${fields.length} kolom ke Skema Data Bab 4.`,
      })
    );
  };

  const handleAdoptScreensToCh6 = (
    tag: string,
    screens: BenchmarkSiteAnalysis['suggestedScreens']
  ) => {
    if (isLocked || screens.length === 0) return;
    const currentPages = plan.navigation?.pageStructure || [];
    const existingRoutes = new Set(currentPages.map((p) => (p.route || p.slug || '').trim()));
    const added = screens
      .filter((s) => !existingRoutes.has(s.route))
      .map((s, idx) => ({
        id: `bench_page_${Date.now()}_${idx}`,
        name: s.name,
        slug: s.route,
        route: s.route,
        script: s.purpose,
        purpose: s.purpose,
      }));
    if (added.length === 0) {
      flashStatus(
        pick({
          ko: '이미 동일한 경로의 화면이 Ch.6에 존재합니다.',
          en: 'All suggested screen routes already exist in Ch.6.',
          ja: '提案された画面パスはすでにCh.6に存在します。',
          id: 'Semua rute layar sudah ada di Bab 6.',
        })
      );
      return;
    }
    const nextPages = [...currentPages, ...added];
    const nextPlan: SitePlan = {
      ...plan,
      navigation: {
        ...plan.navigation,
        pageStructure: nextPages,
      },
    };
    onInputChange(
      6,
      'pages_structure',
      markdownOrTextToHtml(nextPages.map((p) => `- ${p.name} (${p.route || p.slug}): ${p.purpose || p.script || ''}`).join('\n'))
    );
    markAdopted(tag, `[Ch.6 화면] ${added.map((a) => `${a.name}(${a.route})`).join(', ')}`, nextPlan);
    flashStatus(
      pick({
        ko: `Ch.6 화면 목록에 ${added.length}개 화면을 추가했습니다.`,
        en: `Added ${added.length} screen(s) to Ch.6 Information Architecture.`,
        ja: `Ch.6 画面一覧に${added.length}画面を追加しました。`,
        id: `Menambahkan ${added.length} layar ke Bab 6.`,
      })
    );
  };

  const handleRemoveAnalysis = (id: string) => {
    if (isLocked) return;
    const nextAnalyses = benchmarkData.analyses.filter((a) => a.id !== id);
    const nextData: BenchmarkSpecData = {
      ...benchmarkData,
      primaryUrl: nextAnalyses[0]?.url || '',
      analyses: nextAnalyses,
    };
    persistBenchmarkState(nextData, undefined, nextAnalyses.length > 0 || benchmarkData.recommendations.length > 0);
  };

  return (
    <div className="border border-[var(--theme-ink-strong)] bg-[var(--theme-stage)] p-5 sm:p-6 space-y-6 rounded-none">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--theme-border-hairline)] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Compass size={16} className="text-[var(--theme-ink-strong)]" />
            <span className="text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--theme-ink-secondary)]">
              BENCHMARK & COMPETITIVE ELEVATION
            </span>
          </div>
          <h3 className={`font-extrabold text-[var(--theme-ink-strong)] ${largeTextMode ? 'text-xl' : 'text-lg'}`}>
            {pick({
              ko: '벤치마크 사이트 AI 분석 · 비교 웹/앱 추천 고도화',
              en: 'AI Benchmark Analyzer & Comparable App Recommender',
              ja: 'ベンチマークURL AI分析・比較Web/アプリ推薦',
              id: 'Analisis URL Benchmark & Rekomendasi Aplikasi Pembanding AI',
            })}
          </h3>
          <p className="text-[13px] text-[var(--theme-ink-secondary)] leading-relaxed">
            {pick({
              ko: '참고하려는 사이트 주소를 입력하면 AI가 기능·UX·약점을 분석해 주고, 비슷한 웹/앱을 추천해 내 기획서(Ch.1~Ch.6)로 바로 반영해 줍니다.',
              en: 'Paste a reference URL for AI breakdown of features, UX, and gaps—or discover comparable apps and adopt winning ideas straight into Chapters 1–6.',
              ja: '参考サイトURLを入力するとAIが機能・UX・課題を分析し、類似Web/アプリも提案してCh.1〜Ch.6仕様書へワンクリック反映できます。',
              id: 'Masukkan URL situs referensi agar AI menganalisis fitur, UX, dan celah—serta merekomendasikan aplikasi pembanding untuk langsung diterapkan ke Bab 1–6.',
            })}
          </p>
        </div>
      </div>

      {/* URL Input & Action Controls */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Globe size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--theme-ink-muted)]" />
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            disabled={isLocked}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAnalyzeUrl();
              }
            }}
            placeholder="https://linear.app 또는 https://calendly.com"
            className="w-full pl-10 pr-4 py-2.5 bg-[var(--theme-canvas)] border border-[var(--theme-border-strong)] focus:border-[var(--theme-ink-strong)] text-sm text-[var(--theme-ink-strong)] placeholder-[var(--theme-ink-muted)] outline-none rounded-none disabled:opacity-60"
          />
        </div>

        <Tooltip
          content={
            isAnalyzingUrl
              ? pick({ ko: '사이트 분석 중...', en: 'Analyzing URL...', ja: '分析中...', id: 'Menganalisis...' })
              : pick({ ko: '벤치마크 URL 분석', en: 'Analyze URL', ja: 'URL分析', id: 'Analisis URL' })
          }
          position="top"
        >
          <button
            type="button"
            disabled={isLocked || isAnalyzingUrl}
            onClick={() => handleAnalyzeUrl()}
            aria-label={
              isAnalyzingUrl
                ? pick({ ko: '사이트 분석 중...', en: 'Analyzing URL...', ja: '分析中...', id: 'Menganalisis...' })
                : pick({ ko: '벤치마크 URL 분석', en: 'Analyze URL', ja: 'URL分析', id: 'Analisis URL' })
            }
            className="w-10 h-10 border border-[var(--theme-ink-strong)] bg-[var(--theme-btn-bg)] text-[var(--theme-btn-text)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] disabled:opacity-50 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 rounded-none"
          >
            {isAnalyzingUrl ? <Loader2 size={16} className="animate-spin" /> : <Globe size={16} />}
          </button>
        </Tooltip>

        <Tooltip
          content={
            isRecommending
              ? pick({ ko: '비교 앱 탐색 중...', en: 'Finding Apps...', ja: '探索中...', id: 'Mencari...' })
              : pick({ ko: 'AI 비교 웹/앱 추천', en: 'Recommend Comparable Apps', ja: 'AI比較サービス推薦', id: 'Rekomendasi Pembanding AI' })
          }
          position="top"
        >
          <button
            type="button"
            disabled={isLocked || isRecommending}
            onClick={handleRecommendCompetitors}
            aria-label={
              isRecommending
                ? pick({ ko: '비교 앱 탐색 중...', en: 'Finding Apps...', ja: '探索中...', id: 'Mencari...' })
                : pick({ ko: 'AI 비교 웹/앱 추천', en: 'Recommend Comparable Apps', ja: 'AI比較サービス推薦', id: 'Rekomendasi Pembanding AI' })
            }
            className="w-10 h-10 border border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)] disabled:opacity-50 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 rounded-none"
          >
            {isRecommending ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
          </button>
        </Tooltip>
      </div>

      {/* Inline Feedback Banners */}
      {statusMsg && (
        <div className="px-4 py-3 border border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] text-xs font-bold flex items-center gap-2">
          <Check size={14} className="shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="px-4 py-3 border border-[var(--theme-danger)] bg-[var(--theme-danger-bg)] text-[var(--theme-danger)] text-xs font-bold flex items-center gap-2">
          <AlertTriangle size={14} className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Analyzed Benchmark Site Cards */}
      {benchmarkData.analyses.length > 0 && (
        <div className="space-y-4">
          <div className="text-xs font-extrabold uppercase tracking-[0.1em] text-[var(--theme-ink-secondary)]">
            {pick({
              ko: `분석된 벤치마크 리포트 (${benchmarkData.analyses.length})`,
              en: `Analyzed Benchmark Reports (${benchmarkData.analyses.length})`,
              ja: `分析済みベンチマークレポート (${benchmarkData.analyses.length})`,
              id: `Laporan Benchmark Dianalisis (${benchmarkData.analyses.length})`,
            })}
          </div>

          {benchmarkData.analyses.map((a) => {
            const dataFieldsTag = `df_${a.id}`;
            const screensTag = `scr_${a.id}`;
            return (
              <div
                key={a.id}
                className="border border-[var(--theme-border-strong)] bg-[var(--theme-canvas)] p-4 sm:p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3 border-b border-[var(--theme-border-hairline)] pb-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base font-extrabold text-[var(--theme-ink-strong)]">
                        {a.siteName}
                      </h4>
                      {isSafeExternalHttpUrl(a.url) && (
                        <a
                          href={a.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-mono text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] underline truncate max-w-[320px]"
                        >
                          <span>{a.url}</span>
                          <ExternalLink size={11} />
                        </a>
                      )}
                    </div>
                    <p className="text-xs text-[var(--theme-ink-primary)] leading-relaxed">
                      {a.summary}
                    </p>
                    {a.targetAudience && (
                      <p className="text-[11px] text-[var(--theme-ink-secondary)]">
                        <strong>{pick({ ko: '주 타깃:', en: 'Target:', ja: '対象:', id: 'Target:' })}</strong> {a.targetAudience}
                      </p>
                    )}
                  </div>

                  {!isLocked && (
                    <Tooltip
                      content={pick({ ko: '분석 카드 삭제', en: 'Remove analysis', ja: '削除', id: 'Hapus' })}
                      position="left"
                    >
                      <button
                        type="button"
                        onClick={() => handleRemoveAnalysis(a.id)}
                        aria-label={pick({ ko: '분석 카드 삭제', en: 'Remove analysis', ja: '削除', id: 'Hapus' })}
                        className="p-1.5 text-[var(--theme-ink-muted)] hover:text-[var(--theme-danger)] cursor-pointer shrink-0 rounded-none"
                      >
                        <Trash2 size={14} />
                      </button>
                    </Tooltip>
                  )}
                </div>

                {/* 3-Column Insight Grid with 1-Click Spec Elevation */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Core Features -> Ch.3 */}
                  <div className="space-y-2 border border-[var(--theme-border-hairline)] p-3 bg-[var(--theme-stage)]">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--theme-ink-strong)]">
                      <Layers size={13} />
                      <span>{pick({ ko: '벤치마크 핵심 기능', en: 'Key Features', ja: '主要機能', id: 'Fitur Utama' })}</span>
                    </div>
                    <ul className="space-y-2">
                      {a.coreFeatures.map((feat, idx) => {
                        const tag = `feat_${a.id}_${idx}`;
                        const adopted = adoptedSet.has(tag);
                        const adoptLabel = adopted
                          ? pick({ ko: 'Ch.3 반영됨', en: 'Added to Ch.3', ja: 'Ch.3 反映済', id: 'Ditambahkan ke Bab 3' })
                          : pick({ ko: 'Ch.3 기능 추가', en: 'Add to Ch.3 Features', ja: 'Ch.3 機能追加', id: 'Tambah ke Fitur Bab 3' });
                        return (
                          <li key={tag} className="text-xs text-[var(--theme-ink-primary)] flex items-start justify-between gap-2">
                            <span className="flex-1">• {feat}</span>
                            {!isLocked && (
                              <Tooltip content={adoptLabel} position="top">
                                <button
                                  type="button"
                                  onClick={() => handleAdoptFeatureToCh3(tag, feat)}
                                  aria-label={adoptLabel}
                                  className={`w-6 h-6 inline-flex items-center justify-center border transition-colors cursor-pointer shrink-0 rounded-none ${
                                    adopted
                                      ? 'border-[var(--theme-ink-strong)] bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                                      : 'border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] hover:border-[var(--theme-ink-strong)]'
                                  }`}
                                >
                                  {adopted ? <Check size={11} /> : <Plus size={11} />}
                                </button>
                              </Tooltip>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {/* UX Highlights -> Ch.5 */}
                  <div className="space-y-2 border border-[var(--theme-border-hairline)] p-3 bg-[var(--theme-stage)]">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--theme-ink-strong)]">
                      <Palette size={13} />
                      <span>{pick({ ko: 'UX·UI 강점', en: 'UX Highlights', ja: 'UX・UIの強み', id: 'Keunggulan UX' })}</span>
                    </div>
                    <ul className="space-y-2">
                      {a.uxHighlights.map((ux, idx) => {
                        const tag = `ux_${a.id}_${idx}`;
                        const adopted = adoptedSet.has(tag);
                        const adoptLabel = adopted
                          ? pick({ ko: 'Ch.5 반영됨', en: 'Added to Ch.5', ja: 'Ch.5 反映済', id: 'Ditambahkan ke Bab 5' })
                          : pick({ ko: 'Ch.5 디자인 반영', en: 'Add to Ch.5 Design', ja: 'Ch.5 デザイン反映', id: 'Tambah ke Desain Bab 5' });
                        return (
                          <li key={tag} className="text-xs text-[var(--theme-ink-primary)] flex items-start justify-between gap-2">
                            <span className="flex-1">• {ux}</span>
                            {!isLocked && (
                              <Tooltip content={adoptLabel} position="top">
                                <button
                                  type="button"
                                  onClick={() => handleAdoptUxToCh5(tag, ux)}
                                  aria-label={adoptLabel}
                                  className={`w-6 h-6 inline-flex items-center justify-center border transition-colors cursor-pointer shrink-0 rounded-none ${
                                    adopted
                                      ? 'border-[var(--theme-ink-strong)] bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                                      : 'border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] hover:border-[var(--theme-ink-strong)]'
                                  }`}
                                >
                                  {adopted ? <Check size={11} /> : <Plus size={11} />}
                                </button>
                              </Tooltip>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {/* Gaps & Differentiation -> Ch.1 */}
                  <div className="space-y-2 border border-[var(--theme-border-hairline)] p-3 bg-[var(--theme-stage)]">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--theme-ink-strong)]">
                      <ArrowUpRight size={13} />
                      <span>{pick({ ko: '차별화 공략 포인트', en: 'Differentiation Gaps', ja: '差別化ポイント', id: 'Poin Diferensiasi' })}</span>
                    </div>
                    {a.weaknessesAndGaps.length > 0 && (
                      <div className="text-[11px] text-[var(--theme-ink-secondary)]">
                        {pick({ ko: '기존 한계:', en: 'Gaps:', ja: '課題:', id: 'Celah:' })} {a.weaknessesAndGaps.join(' · ')}
                      </div>
                    )}
                    <ul className="space-y-2">
                      {a.differentiationPoints.map((diff, idx) => {
                        const tag = `diff_${a.id}_${idx}`;
                        const adopted = adoptedSet.has(tag);
                        const adoptLabel = adopted
                          ? pick({ ko: 'Ch.1 반영됨', en: 'Added to Ch.1', ja: 'Ch.1 反映済', id: 'Ditambahkan ke Bab 1' })
                          : pick({ ko: 'Ch.1 차별화 추가', en: 'Add to Ch.1 Strategy', ja: 'Ch.1 差別化追加', id: 'Tambah ke Strategi Bab 1' });
                        return (
                          <li key={tag} className="text-xs text-[var(--theme-ink-primary)] flex items-start justify-between gap-2">
                            <span className="flex-1">• {diff}</span>
                            {!isLocked && (
                              <Tooltip content={adoptLabel} position="top">
                                <button
                                  type="button"
                                  onClick={() => handleAdoptDifferentiationToCh1(tag, diff)}
                                  aria-label={adoptLabel}
                                  className={`w-6 h-6 inline-flex items-center justify-center border transition-colors cursor-pointer shrink-0 rounded-none ${
                                    adopted
                                      ? 'border-[var(--theme-ink-strong)] bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                                      : 'border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] hover:border-[var(--theme-ink-strong)]'
                                  }`}
                                >
                                  {adopted ? <Check size={11} /> : <Plus size={11} />}
                                </button>
                              </Tooltip>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>

                {/* Schema Fields + Screens Batch Elevation Row */}
                {(a.suggestedDataFields.length > 0 || a.suggestedScreens.length > 0) && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--theme-border-hairline)]">
                    {a.suggestedDataFields.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-[var(--theme-ink-secondary)] inline-flex items-center gap-1">
                          <Database size={12} />
                          {pick({ ko: '추천 데이터:', en: 'Suggested Fields:', ja: '推奨データ:', id: 'Kolom Disarankan:' })}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--theme-ink-primary)]">
                          {a.suggestedDataFields.join(', ')}
                        </span>
                        {!isLocked && (
                          <Tooltip
                            content={
                              adoptedSet.has(dataFieldsTag)
                                ? pick({ ko: 'Ch.4 스키마 반영됨', en: 'Merged into Ch.4', ja: 'Ch.4 反映済', id: 'Digabung ke Bab 4' })
                                : pick({ ko: 'Ch.4 스키마 일괄 병합', en: 'Merge into Ch.4 Schema', ja: 'Ch.4 スキーマ一括統合', id: 'Gabung ke Skema Bab 4' })
                            }
                            position="top"
                          >
                            <button
                              type="button"
                              onClick={() => handleAdoptDataFieldsToCh4(dataFieldsTag, a.suggestedDataFields)}
                              aria-label={
                                adoptedSet.has(dataFieldsTag)
                                  ? pick({ ko: 'Ch.4 스키마 반영됨', en: 'Merged into Ch.4', ja: 'Ch.4 反映済', id: 'Digabung ke Bab 4' })
                                  : pick({ ko: 'Ch.4 스키마 일괄 병합', en: 'Merge into Ch.4 Schema', ja: 'Ch.4 スキーマ一括統合', id: 'Gabung ke Skema Bab 4' })
                              }
                              className={`w-7 h-7 inline-flex items-center justify-center border cursor-pointer rounded-none transition-colors ${
                                adoptedSet.has(dataFieldsTag)
                                  ? 'border-[var(--theme-ink-strong)] bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                                  : 'border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] hover:bg-[var(--theme-stage)]'
                              }`}
                            >
                              {adoptedSet.has(dataFieldsTag) ? <Check size={12} /> : <Database size={12} />}
                            </button>
                          </Tooltip>
                        )}
                      </div>
                    )}

                    {a.suggestedScreens.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-[var(--theme-ink-secondary)] inline-flex items-center gap-1">
                          <Layout size={12} />
                          {pick({ ko: '추천 화면:', en: 'Screens:', ja: '推奨画面:', id: 'Layar:' })}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--theme-ink-primary)]">
                          {a.suggestedScreens.map((s) => `${s.name}(${s.route})`).join(', ')}
                        </span>
                        {!isLocked && (
                          <Tooltip
                            content={
                              adoptedSet.has(screensTag)
                                ? pick({ ko: 'Ch.6 화면 반영됨', en: 'Added to Ch.6', ja: 'Ch.6 反映済', id: 'Ditambahkan ke Bab 6' })
                                : pick({ ko: 'Ch.6 화면 일괄 추가', en: 'Add Screens to Ch.6', ja: 'Ch.6 画面一括追加', id: 'Tambah Layar ke Bab 6' })
                            }
                            position="top"
                          >
                            <button
                              type="button"
                              onClick={() => handleAdoptScreensToCh6(screensTag, a.suggestedScreens)}
                              aria-label={
                                adoptedSet.has(screensTag)
                                  ? pick({ ko: 'Ch.6 화면 반영됨', en: 'Added to Ch.6', ja: 'Ch.6 反映済', id: 'Ditambahkan ke Bab 6' })
                                  : pick({ ko: 'Ch.6 화면 일괄 추가', en: 'Add Screens to Ch.6', ja: 'Ch.6 画面一括追加', id: 'Tambah Layar ke Bab 6' })
                              }
                              className={`w-7 h-7 inline-flex items-center justify-center border cursor-pointer rounded-none transition-colors ${
                                adoptedSet.has(screensTag)
                                  ? 'border-[var(--theme-ink-strong)] bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                                  : 'border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] hover:bg-[var(--theme-stage)]'
                              }`}
                            >
                              {adoptedSet.has(screensTag) ? <Check size={12} /> : <Layout size={12} />}
                            </button>
                          </Tooltip>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Grounding Citations */}
                {a.groundingSources && a.groundingSources.some((src) => isSafeExternalHttpUrl(src.uri)) && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-[var(--theme-ink-muted)]">
                    <span className="font-bold">Sources:</span>
                    {a.groundingSources
                      .filter((src) => isSafeExternalHttpUrl(src.uri))
                      .map((src, i) => (
                        <a
                          key={`${src.uri}_${i}`}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline hover:text-[var(--theme-ink-strong)] inline-flex items-center gap-0.5"
                        >
                          <span>{src.title}</span>
                          <ExternalLink size={10} />
                        </a>
                      ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* AI Recommended Comparable Web/Apps */}
      {benchmarkData.recommendations.length > 0 && (
        <div className="space-y-3 pt-2 border-t border-[var(--theme-border-hairline)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-[0.1em] text-[var(--theme-ink-secondary)]">
              {pick({
                ko: `AI 추천 비교 웹/앱 (${benchmarkData.recommendations.length})`,
                en: `AI Recommended Comparable Apps (${benchmarkData.recommendations.length})`,
                ja: `AI推薦比較サービス (${benchmarkData.recommendations.length})`,
                id: `Aplikasi Pembanding Rekomendasi AI (${benchmarkData.recommendations.length})`,
              })}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {benchmarkData.recommendations.map((rec: BenchmarkCompetitorSuggestion) => (
              <div
                key={rec.id}
                className="border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] p-4 space-y-2.5 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-extrabold text-[var(--theme-ink-strong)]">{rec.name}</span>
                        {rec.category && (
                          <span className="px-2 py-0.5 text-[10px] font-bold border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] text-[var(--theme-ink-secondary)]">
                            {rec.category}
                          </span>
                        )}
                      </div>
                      {isSafeExternalHttpUrl(rec.url) && (
                        <a
                          href={rec.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-mono text-[var(--theme-ink-muted)] hover:text-[var(--theme-ink-strong)] underline inline-flex items-center gap-1"
                        >
                          <span className="truncate max-w-[230px]">{rec.url}</span>
                          <ExternalLink size={10} />
                        </a>
                      )}
                    </div>

                    {!isLocked && isSafeExternalHttpUrl(rec.url) && (
                      <Tooltip
                        content={pick({ ko: 'URL 심층 분석', en: 'Analyze Site', ja: 'URL分析', id: 'Analisis Situs' })}
                        position="left"
                      >
                        <button
                          type="button"
                          disabled={isAnalyzingUrl}
                          onClick={() => handleAnalyzeUrl(rec.url)}
                          aria-label={pick({ ko: 'URL 심층 분석', en: 'Analyze Site', ja: 'URL分析', id: 'Analisis Situs' })}
                          className="w-7 h-7 inline-flex items-center justify-center border border-[var(--theme-ink-strong)] bg-[var(--theme-stage)] hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)] transition-colors cursor-pointer shrink-0 rounded-none disabled:opacity-50"
                        >
                          {isAnalyzingUrl ? <Loader2 size={13} className="animate-spin" /> : <ArrowUpRight size={14} />}
                        </button>
                      </Tooltip>
                    )}
                  </div>

                  <p className="text-xs text-[var(--theme-ink-primary)] leading-relaxed">{rec.whyRelevant}</p>

                  {rec.strengths.length > 0 && (
                    <div className="text-[11px] text-[var(--theme-ink-secondary)]">
                      <strong>{pick({ ko: '강점:', en: 'Strengths:', ja: '強み:', id: 'Keunggulan:' })}</strong>{' '}
                      {rec.strengths.join(' · ')}
                    </div>
                  )}
                  {rec.gapsToExploit.length > 0 && (
                    <div className="text-[11px] text-[var(--theme-ink-secondary)]">
                      <strong>{pick({ ko: '차별화 틈새:', en: 'Gaps:', ja: '差別化余地:', id: 'Celah:' })}</strong>{' '}
                      {rec.gapsToExploit.join(' · ')}
                    </div>
                  )}
                </div>

                {rec.adoptableFeatures.length > 0 && !isLocked && (
                  <div className="pt-2 border-t border-[var(--theme-border-hairline)] flex flex-wrap gap-1.5">
                    {rec.adoptableFeatures.map((feat, idx) => {
                      const tag = `recfeat_${rec.id}_${idx}`;
                      const adopted = adoptedSet.has(tag);
                      const featAdoptLabel = adopted
                        ? pick({ ko: 'Ch.3 반영됨', en: 'Added to Ch.3', ja: 'Ch.3 反映済', id: 'Ditambahkan' })
                        : pick({ ko: `Ch.3 기능으로 채택: ${feat}`, en: `Adopt to Ch.3: ${feat}`, ja: `Ch.3に追加: ${feat}`, id: `Tambahkan: ${feat}` });
                      return (
                        <div
                          key={tag}
                          onClick={() => handleAdoptFeatureToCh3(tag, feat)}
                          className={`inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-bold border transition-colors cursor-pointer text-left ${
                            adopted
                              ? 'border-[var(--theme-ink-strong)] bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                              : 'border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] text-[var(--theme-ink-strong)] hover:border-[var(--theme-ink-strong)]'
                          }`}
                        >
                          <span>{feat}</span>
                          <Tooltip content={featAdoptLabel} position="top">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAdoptFeatureToCh3(tag, feat);
                              }}
                              aria-label={featAdoptLabel}
                              className="w-5 h-5 inline-flex items-center justify-center border border-current/30 hover:border-current rounded-none cursor-pointer shrink-0"
                            >
                              {adopted ? <Check size={10} /> : <Plus size={10} />}
                            </button>
                          </Tooltip>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>

          {recSources.some((src) => isSafeExternalHttpUrl(src.uri)) && (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-[var(--theme-ink-muted)]">
              <span className="font-bold">Search Sources:</span>
              {recSources
                .filter((src) => isSafeExternalHttpUrl(src.uri))
                .map((src, i) => (
                  <a
                    key={`${src.uri}_${i}`}
                    href={src.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-[var(--theme-ink-strong)] inline-flex items-center gap-0.5"
                  >
                    <span>{src.title}</span>
                    <ExternalLink size={10} />
                  </a>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
