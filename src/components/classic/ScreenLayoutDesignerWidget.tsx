import React, { useMemo, useState, useEffect } from 'react';
import {
  Monitor,
  Smartphone,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Bell,
  User,
  Menu,
  Image as ImageIcon,
  FileText,
  BarChart3,
  List as ListIcon,
  MousePointerClick,
  Home,
  Search,
  Calendar,
  Bookmark,
  Settings,
  ShoppingCart,
  Lock,
  Sparkles,
  Check,
  Circle,
  Square,
  Columns2,
  Columns3,
  Grid2x2,
  AlignCenter,
  AlignLeft,
} from 'lucide-react';
import { Tooltip } from '../guide/Tooltip';
import {
  FormInputEntity,
  LandingSectionSpec,
  LandingWireframeConfig,
  MobileWidgetKind,
  SitePlan,
  WireframeSectionRole,
  WireframeSlotKind,
} from '../../types';
import { useLanguage } from '../../contexts/LanguageContext';
import { extractProjectTitleFromInput } from '../../lib/documentAttachmentParser';
import { resolvePrototypeTheme } from '../../lib/prototypeCompiler';
import {
  DEFAULT_BOTTOM_TABS,
  SCREEN_LAYOUT_PRESETS,
  ResolvedMobileWelcomeConfig,
  ScreenPresetDefinition,
  clampColumns,
  formatScreenWireframeSummaryLine,
  resizeSlots,
  resolveLandingWireframeConfig,
  resolveMobileWelcomeConfig,
  syncLandingToLegacyFields,
} from '../../lib/screenWireframeSerializer';

interface ScreenLayoutDesignerWidgetProps {
  plan: SitePlan;
  setPlan: (plan: SitePlan) => void;
  formInputs?: Record<string, FormInputEntity>;
  largeTextMode?: boolean;
  isLocked?: boolean;
}

const TAB_ICON_OPTIONS: Array<{ id: string; label: string; Icon: React.FC<{ size?: number }> }> = [
  { id: 'home', label: '홈', Icon: Home },
  { id: 'search', label: '탐색', Icon: Search },
  { id: 'calendar', label: '일정', Icon: Calendar },
  { id: 'bookmark', label: '저장', Icon: Bookmark },
  { id: 'cart', label: '장바구니', Icon: ShoppingCart },
  { id: 'chart', label: '통계', Icon: BarChart3 },
  { id: 'bell', label: '알림', Icon: Bell },
  { id: 'user', label: '마이', Icon: User },
  { id: 'settings', label: '설정', Icon: Settings },
];

function renderTabIcon(iconId: string, size = 14) {
  const found = TAB_ICON_OPTIONS.find((item) => item.id === iconId) || TAB_ICON_OPTIONS[0];
  const IconComp = found.Icon;
  return <IconComp size={size} />;
}

export const ScreenLayoutDesignerWidget: React.FC<ScreenLayoutDesignerWidgetProps> = ({
  plan,
  setPlan,
  formInputs,
  largeTextMode = false,
  isLocked = false,
}) => {
  const { pick } = useLanguage();

  const projectName = useMemo(
    () =>
      extractProjectTitleFromInput(formInputs?.['1_project_name']?.userRawInput || '') ||
      extractProjectTitleFromInput(plan.metadata?.projectName || '') ||
      pick({ ko: '내 서비스', en: 'My Service', ja: 'マイサービス', id: 'Layanan Saya' }),
    [formInputs, plan.metadata?.projectName, pick]
  );

  const isMobilePrimary =
    plan.metadata?.platform === 'APP' ||
    plan.metadata?.appProfile?.formType === 'mobile_hybrid' ||
    plan.metadata?.appProfile?.formType === 'mobile_native';

  const [viewMode, setViewMode] = useState<'web' | 'mobile'>(() => (isMobilePrimary ? 'mobile' : 'web'));
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
  const [activeMobileTabIdx, setActiveMobileTabIdx] = useState(0);

  useEffect(() => {
    if (isMobilePrimary) {
      setViewMode('mobile');
    }
  }, [isMobilePrimary]);

  const landing = useMemo(
    () => resolveLandingWireframeConfig(plan.design, projectName),
    [plan.design, projectName]
  );

  const mobile = useMemo(
    () => resolveMobileWelcomeConfig(plan.design, projectName),
    [plan.design, projectName]
  );

  const themeTokens = useMemo(() => resolvePrototypeTheme(plan.design), [plan.design]);

  const commitDesign = (nextLanding: LandingWireframeConfig, nextMobile: ResolvedMobileWelcomeConfig) => {
    if (isLocked) return;
    const updatedPlan: SitePlan = {
      ...plan,
      design: {
        ...plan.design,
        ...syncLandingToLegacyFields(nextLanding),
        mobileConfig: {
          ...plan.design?.mobileConfig,
          widgetCount: nextMobile.widgetCount,
          columns: nextMobile.columns,
          rows: Math.max(1, Math.ceil(nextMobile.widgetCount / nextMobile.columns)),
          showNotifications: nextMobile.showNotifications,
          showUserProfile: nextMobile.showUserProfile,
          bottomNav: nextMobile.bottomNav,
          showMenuDrawer: nextMobile.showMenuDrawer,
          widgetNames: nextMobile.widgetNames,
          widgetTypes: nextMobile.widgetTypes,
          bottomTabItems: nextMobile.bottomTabItems,
          welcomeHeadline: nextMobile.welcomeHeadline,
          welcomeSubtext: nextMobile.welcomeSubtext,
          primaryActionLabel: nextMobile.primaryActionLabel,
        },
      },
    };
    updatedPlan.metadata = {
      ...updatedPlan.metadata,
      projectOverview: {
        ...updatedPlan.metadata.projectOverview,
        wireframe: formatScreenWireframeSummaryLine(updatedPlan),
      },
    };
    setPlan(updatedPlan);
  };

  const applyPreset = (preset: ScreenPresetDefinition) => {
    if (isLocked) return;
    const clonedLanding: LandingWireframeConfig = {
      ...preset.landingConfig,
      sections: preset.landingConfig.sections.map((s, idx) => ({
        ...s,
        id: `sec_${Date.now()}_${idx}`,
        slots: [...s.slots],
      })),
    };
    const clonedMobile: ResolvedMobileWelcomeConfig = {
      ...preset.mobileConfig,
      widgetNames: [...preset.mobileConfig.widgetNames],
      widgetTypes: [...preset.mobileConfig.widgetTypes],
      bottomTabItems: preset.mobileConfig.bottomTabItems.map((t) => ({ ...t })),
    };
    commitDesign(clonedLanding, clonedMobile);
    setSelectedSectionId(clonedLanding.sections[0]?.id || null);
    setActiveMobileTabIdx(0);
  };

  // --- Web Landing Handlers ---
  const handleAddSection = () => {
    if (isLocked) return;
    const nextIdx = landing.sections.length + 1;
    const newSec: LandingSectionSpec = {
      id: `sec_${Date.now()}`,
      title: `신규 기능 섹션 ${nextIdx}`,
      role: 'features',
      columns: 2,
      slots: ['text', 'image'],
    };
    const nextLanding: LandingWireframeConfig = {
      ...landing,
      sections: [...landing.sections, newSec],
    };
    commitDesign(nextLanding, mobile);
    setSelectedSectionId(newSec.id);
  };

  const handleUpdateSection = (secId: string, patch: Partial<LandingSectionSpec>) => {
    if (isLocked) return;
    const nextSections = landing.sections.map((s) => {
      if (s.id !== secId) return s;
      const nextCols = patch.columns ? clampColumns(patch.columns) : s.columns;
      const nextSlots = patch.slots ? resizeSlots(patch.slots, nextCols) : resizeSlots(s.slots, nextCols);
      return {
        ...s,
        ...patch,
        columns: nextCols,
        slots: nextSlots,
      };
    });
    commitDesign({ ...landing, sections: nextSections }, mobile);
  };

  const handleMoveSection = (secId: string, dir: -1 | 1) => {
    if (isLocked) return;
    const idx = landing.sections.findIndex((s) => s.id === secId);
    if (idx === -1) return;
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= landing.sections.length) return;
    const copy = [...landing.sections];
    const [removed] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, removed);
    commitDesign({ ...landing, sections: copy }, mobile);
  };

  const handleDeleteSection = (secId: string) => {
    if (isLocked) return;
    const nextSections = landing.sections.filter((s) => s.id !== secId);
    commitDesign({ ...landing, sections: nextSections }, mobile);
    if (selectedSectionId === secId) {
      setSelectedSectionId(nextSections[0]?.id || null);
    }
  };

  // --- Mobile Welcome Handlers ---
  const handleWidgetCountChange = (count: number) => {
    if (isLocked) return;
    const clamped = Math.max(1, Math.min(8, count));
    const nextNames = Array.from({ length: clamped }, (_, i) => mobile.widgetNames[i] || `핵심 위젯 ${i + 1}`);
    const nextTypes = Array.from({ length: clamped }, (_, i) => mobile.widgetTypes[i] || 'kpi');
    commitDesign(landing, {
      ...mobile,
      widgetCount: clamped,
      widgetNames: nextNames,
      widgetTypes: nextTypes,
    });
  };

  const handleUpdateWidget = (idx: number, patch: { name?: string; kind?: MobileWidgetKind }) => {
    if (isLocked) return;
    const nextNames = [...mobile.widgetNames];
    const nextTypes = [...mobile.widgetTypes];
    if (patch.name !== undefined) nextNames[idx] = patch.name;
    if (patch.kind !== undefined) nextTypes[idx] = patch.kind;
    commitDesign(landing, {
      ...mobile,
      widgetNames: nextNames,
      widgetTypes: nextTypes,
    });
  };

  const handleUpdateTab = (idx: number, patch: { label?: string; icon?: string }) => {
    if (isLocked) return;
    const nextTabs = mobile.bottomTabItems.map((tab, i) =>
      i === idx ? { ...tab, ...patch } : tab
    );
    commitDesign(landing, { ...mobile, bottomTabItems: nextTabs });
  };

  const handleAddTab = () => {
    if (isLocked || mobile.bottomTabItems.length >= 5) return;
    const fallback = DEFAULT_BOTTOM_TABS[mobile.bottomTabItems.length % DEFAULT_BOTTOM_TABS.length];
    commitDesign(landing, {
      ...mobile,
      bottomNav: true,
      bottomTabItems: [...mobile.bottomTabItems, { label: `메뉴 ${mobile.bottomTabItems.length + 1}`, icon: fallback.icon }],
    });
  };

  const handleRemoveTab = (idx: number) => {
    if (isLocked || mobile.bottomTabItems.length <= 2) return;
    const nextTabs = mobile.bottomTabItems.filter((_, i) => i !== idx);
    commitDesign(landing, { ...mobile, bottomTabItems: nextTabs });
    if (activeMobileTabIdx >= nextTabs.length) {
      setActiveMobileTabIdx(Math.max(0, nextTabs.length - 1));
    }
  };

  const slotIcon = (kind: WireframeSlotKind) => {
    switch (kind) {
      case 'image':
        return <ImageIcon size={12} />;
      case 'metrics':
        return <BarChart3 size={12} />;
      case 'list':
        return <ListIcon size={12} />;
      case 'cta':
        return <MousePointerClick size={12} />;
      default:
        return <FileText size={12} />;
    }
  };

  const slotLabel = (kind: WireframeSlotKind) => {
    switch (kind) {
      case 'image':
        return pick({ ko: '이미지', en: 'Media' });
      case 'metrics':
        return pick({ ko: '지표', en: 'Metrics' });
      case 'list':
        return pick({ ko: '목록', en: 'List' });
      case 'cta':
        return pick({ ko: '버튼 CTA', en: 'CTA' });
      default:
        return pick({ ko: '텍스트', en: 'Text' });
    }
  };

  return (
    <div className="space-y-8 pt-8 border-t border-[var(--theme-border-hairline)] text-[var(--theme-ink-primary)] font-sans">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[var(--theme-ink-strong)]">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex items-baseline gap-3.5 flex-wrap">
            <span className="text-[16px] sm:text-[18px] font-extrabold tabular-nums text-[var(--theme-ink-secondary)] tracking-[0.08em] shrink-0">
              04
            </span>
            <h2
              className={`font-extrabold text-[var(--theme-ink-strong)] tracking-[-0.02em] leading-snug ${
                largeTextMode ? 'text-[26px] sm:text-[30px]' : 'text-[22px] sm:text-[26px]'
              }`}
            >
              {pick({
                ko: '첫 화면(랜딩 · 모바일 웰컴) 직접 설계',
                en: 'Landing Page & Welcome Screen Visual Designer',
                ja: 'ランディング・モバイルウェルカム画面設計',
                id: 'Desainer Layar Utama & Welcome Screen',
              })}
            </h2>
            <span className="text-[14px] font-mono font-bold text-[var(--theme-ink-secondary)]">
              03_DESIGN.md · prototype.html
            </span>
          </div>
          <p className={`text-[var(--theme-ink-secondary)] pl-9 ${largeTextMode ? 'text-[17px]' : 'text-[15px]'}`}>
            {pick({
              ko: '개발할 앱의 첫 인상을 결정하는 웹 랜딩 섹션과 모바일 웰컴 홈·하단 탭을 직접 조립하고 실시간 와이어프레임으로 미리 확인하세요.',
              en: 'Visually compose your target app landing sections, columns, mobile welcome widgets, and bottom tabs with an instant wireframe preview.',
              ja: '構築するアプリの第一印象となるランディングページ構成とモバイルウェルカム画面・下部タブを直接組み立ててプレビューします。',
              id: 'Rancang langsung bagian landing page, grid kolom, widget welcome seluler, dan tab bawah aplikasi Anda dengan pratinjau instan.',
            })}
          </p>
        </div>

        {/* Viewport Designer Switcher */}
        <div className="flex items-center border border-[var(--theme-ink-strong)] bg-[var(--theme-stage)] p-1 gap-1 shrink-0">
          <Tooltip
            content={pick({ ko: '웹 랜딩 설계', en: 'Web Landing', ja: 'Webランディング', id: 'Landing Web' })}
            position="bottom"
          >
            <button
              type="button"
              onClick={() => setViewMode('web')}
              aria-label={pick({ ko: '웹 랜딩 설계', en: 'Web Landing', ja: 'Webランディング', id: 'Landing Web' })}
              aria-pressed={viewMode === 'web'}
              className={`w-9 h-9 inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors rounded-none ${
                viewMode === 'web'
                  ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                  : 'text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)]'
              }`}
            >
              <Monitor size={15} />
            </button>
          </Tooltip>
          <Tooltip
            content={pick({ ko: '모바일 웰컴 설계', en: 'Mobile Welcome', ja: 'モバイルホーム', id: 'Welcome Seluler' })}
            position="bottom"
          >
            <button
              type="button"
              onClick={() => setViewMode('mobile')}
              aria-label={pick({ ko: '모바일 웰컴 설계', en: 'Mobile Welcome', ja: 'モバイルホーム', id: 'Welcome Seluler' })}
              aria-pressed={viewMode === 'mobile'}
              className={`w-9 h-9 inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors rounded-none ${
                viewMode === 'mobile'
                  ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                  : 'text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)]'
              }`}
            >
              <Smartphone size={15} />
            </button>
          </Tooltip>
        </div>
      </div>

      {isLocked && (
        <div className="px-4 py-3 border border-[var(--theme-border-strong)] bg-[var(--theme-stage)] text-xs font-bold text-[var(--theme-ink-secondary)] flex items-center gap-2">
          <Lock size={14} />
          <span>
            {pick({
              ko: 'Chapter 6이 Spec Lock 상태입니다. 잠금을 해제하면 화면 구성을 편집할 수 있습니다.',
              en: 'Chapter 6 is locked via Spec Lock. Unlock to modify the screen wireframe.',
            })}
          </span>
        </div>
      )}

      {/* 1-Click Starter Layout Presets */}
      {!isLocked && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--theme-ink-secondary)]">
            <Sparkles size={13} className="text-[var(--theme-ink-strong)]" />
            <span>
              {pick({
                ko: '도메인별 첫 화면 스타터 템플릿 불러오기 (선택 후 자유 수정 가능)',
                en: 'Quick Starter Layouts (customize every block below)',
              })}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {SCREEN_LAYOUT_PRESETS.map((preset) => {
              const applyTip = pick({ ko: `${preset.label} 템플릿 적용`, en: `Apply ${preset.label}` });
              return (
                <div
                  key={preset.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => applyPreset(preset)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      applyPreset(preset);
                    }
                  }}
                  className="p-3.5 text-left border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] hover:border-[var(--theme-ink-strong)] hover:bg-[var(--theme-canvas)] transition-colors cursor-pointer space-y-1.5 outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] flex flex-col justify-between"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-extrabold text-[var(--theme-ink-strong)] truncate">
                      {preset.label}
                    </div>
                    <Tooltip content={applyTip} position="top">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          applyPreset(preset);
                        }}
                        aria-label={applyTip}
                        className="w-6 h-6 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)] hover:border-[var(--theme-ink-strong)] rounded-none cursor-pointer shrink-0"
                      >
                        <Sparkles size={11} />
                      </button>
                    </Tooltip>
                  </div>
                  <p className="text-[11px] text-[var(--theme-ink-secondary)] leading-snug line-clamp-2">
                    {preset.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Split: Interactive Builder Controls + Live Visual Wireframe Canvas */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Interactive Controls (7 cols) */}
        <div className="xl:col-span-7 space-y-6">
          {viewMode === 'web' ? (
            <>
              {/* Hero Impression Editor */}
              <div className="p-4 sm:p-5 border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--theme-border-hairline)] pb-3">
                  <h3 className="text-sm font-extrabold text-[var(--theme-ink-strong)]">
                    {pick({ ko: '1. 히어로(첫 화면 상단) 구성', en: '1. Hero Section Setup' })}
                  </h3>
                  <div className="flex items-center gap-1 bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] p-0.5">
                    {(
                      [
                        { id: 'split', label: pick({ ko: '2단 분할', en: 'Split Hero' }), icon: <Columns2 size={13} /> },
                        { id: 'centered', label: pick({ ko: '중앙 집중', en: 'Centered Hero' }), icon: <AlignCenter size={13} /> },
                        { id: 'editorial', label: pick({ ko: '좌측 에디토리얼', en: 'Editorial Left' }), icon: <AlignLeft size={13} /> },
                      ] as const
                    ).map((opt) => (
                      <Tooltip key={opt.id} content={opt.label} position="top">
                        <button
                          type="button"
                          disabled={isLocked}
                          onClick={() => commitDesign({ ...landing, heroStyle: opt.id }, mobile)}
                          aria-label={opt.label}
                          aria-pressed={landing.heroStyle === opt.id}
                          className={`w-7 h-7 inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors rounded-none disabled:opacity-50 ${
                            landing.heroStyle === opt.id
                              ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                              : 'text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)]'
                          }`}
                        >
                          {opt.icon}
                        </button>
                      </Tooltip>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[var(--theme-ink-secondary)] block">
                      {pick({ ko: '메인 헤드라인', en: 'Hero Headline' })}
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={landing.heroHeadline}
                      onChange={(e) => commitDesign({ ...landing, heroHeadline: e.target.value }, mobile)}
                      className="w-full px-3.5 py-2.5 bg-[var(--theme-canvas)] border border-[var(--theme-border-strong)] focus:border-[var(--theme-ink-strong)] text-sm font-bold text-[var(--theme-ink-strong)] outline-none disabled:opacity-60"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-xs font-bold text-[var(--theme-ink-secondary)] block">
                        {pick({ ko: '보조 설명 문구', en: 'Hero Subheadline' })}
                      </label>
                      <input
                        type="text"
                        disabled={isLocked}
                        value={landing.heroSubheadline}
                        onChange={(e) => commitDesign({ ...landing, heroSubheadline: e.target.value }, mobile)}
                        className="w-full px-3.5 py-2 bg-[var(--theme-canvas)] border border-[var(--theme-border-strong)] focus:border-[var(--theme-ink-strong)] text-xs text-[var(--theme-ink-primary)] outline-none disabled:opacity-60"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[var(--theme-ink-secondary)] block">
                        {pick({ ko: '대표 CTA 버튼', en: 'Primary CTA' })}
                      </label>
                      <input
                        type="text"
                        disabled={isLocked}
                        value={landing.primaryCtaLabel}
                        onChange={(e) => commitDesign({ ...landing, primaryCtaLabel: e.target.value }, mobile)}
                        className="w-full px-3.5 py-2 bg-[var(--theme-canvas)] border border-[var(--theme-border-strong)] focus:border-[var(--theme-ink-strong)] text-xs font-bold text-[var(--theme-ink-strong)] outline-none disabled:opacity-60"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Section Stack Builder */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-[var(--theme-ink-strong)]">
                    {pick({
                      ko: `2. 페이지 섹션 · 컬럼 그리드 설계 (${landing.sections.length}개)`,
                      en: `2. Page Sections & Column Grid (${landing.sections.length})`,
                    })}
                  </h3>
                  {!isLocked && (
                    <Tooltip content={pick({ ko: '섹션 추가', en: 'Add Section' })} position="left">
                      <button
                        type="button"
                        onClick={handleAddSection}
                        aria-label={pick({ ko: '섹션 추가', en: 'Add Section' })}
                        className="w-8 h-8 border border-[var(--theme-ink-strong)] bg-[var(--theme-btn-bg)] text-[var(--theme-btn-text)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors rounded-none"
                      >
                        <Plus size={15} />
                      </button>
                    </Tooltip>
                  )}
                </div>

                {landing.sections.length === 0 ? (
                  <div className="p-6 border border-dashed border-[var(--theme-border-strong)] bg-[var(--theme-stage)] text-center space-y-2">
                    <p className="text-xs text-[var(--theme-ink-secondary)]">
                      {pick({
                        ko: '아직 추가된 하위 섹션이 없습니다. 위의 템플릿을 선택하거나 [섹션 추가]를 눌러 1~4단 그리드를 설계하세요.',
                        en: 'No sections yet. Pick a starter layout above or click Add Section.',
                      })}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {landing.sections.map((sec, idx) => {
                      const isSelected = selectedSectionId === sec.id;
                      return (
                        <div
                          key={sec.id}
                          onClick={() => setSelectedSectionId(sec.id)}
                          className={`p-4 border transition-colors space-y-3 ${
                            isSelected
                              ? 'border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)]'
                              : 'border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] hover:border-[var(--theme-border-strong)]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-2 justify-between">
                            <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                              <span className="font-mono text-xs font-bold text-[var(--theme-ink-secondary)] tabular-nums shrink-0">
                                0{idx + 1}
                              </span>
                              <input
                                type="text"
                                disabled={isLocked}
                                value={sec.title}
                                onChange={(e) => handleUpdateSection(sec.id, { title: e.target.value })}
                                className="flex-1 min-w-0 px-2.5 py-1.5 bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] text-xs font-extrabold text-[var(--theme-ink-strong)] outline-none"
                              />
                            </div>

                            {/* Role + Columns + Move/Delete */}
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <select
                                disabled={isLocked}
                                value={sec.role}
                                onChange={(e) =>
                                  handleUpdateSection(sec.id, { role: e.target.value as WireframeSectionRole })
                                }
                                className="px-2 py-1.5 bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] text-[11px] font-bold text-[var(--theme-ink-primary)] outline-none"
                              >
                                <option value="features">기능 소개</option>
                                <option value="metrics">지표/증명</option>
                                <option value="feed">목록/피드</option>
                                <option value="cta">전환 CTA</option>
                                <option value="footer">푸터</option>
                              </select>

                              <div className="flex items-center border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)]">
                                {(
                                  [
                                    { col: 1 as const, icon: <Square size={12} /> },
                                    { col: 2 as const, icon: <Columns2 size={12} /> },
                                    { col: 3 as const, icon: <Columns3 size={12} /> },
                                    { col: 4 as const, icon: <Grid2x2 size={12} /> },
                                  ]
                                ).map(({ col, icon }) => (
                                  <Tooltip key={col} content={pick({ ko: `${col}단 컬럼 그리드`, en: `${col} Columns` })} position="top">
                                    <button
                                      type="button"
                                      disabled={isLocked}
                                      onClick={() => handleUpdateSection(sec.id, { columns: col })}
                                      aria-label={pick({ ko: `${col}단 컬럼 그리드`, en: `${col} Columns` })}
                                      aria-pressed={sec.columns === col}
                                      className={`w-7 h-7 inline-flex items-center justify-center cursor-pointer transition-colors disabled:opacity-50 ${
                                        sec.columns === col
                                          ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                                          : 'text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)]'
                                      }`}
                                    >
                                      {icon}
                                    </button>
                                  </Tooltip>
                                ))}
                              </div>

                              {!isLocked && (
                                <>
                                  <Tooltip content={pick({ ko: '위로 이동', en: 'Move up' })} position="top">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleMoveSection(sec.id, -1);
                                      }}
                                      disabled={idx === 0}
                                      aria-label={pick({ ko: '위로 이동', en: 'Move up' })}
                                      className="p-1.5 border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] disabled:opacity-30 cursor-pointer"
                                    >
                                      <ArrowUp size={12} />
                                    </button>
                                  </Tooltip>
                                  <Tooltip content={pick({ ko: '아래로 이동', en: 'Move down' })} position="top">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleMoveSection(sec.id, 1);
                                      }}
                                      disabled={idx === landing.sections.length - 1}
                                      aria-label={pick({ ko: '아래로 이동', en: 'Move down' })}
                                      className="p-1.5 border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] disabled:opacity-30 cursor-pointer"
                                    >
                                      <ArrowDown size={12} />
                                    </button>
                                  </Tooltip>
                                  <Tooltip content={pick({ ko: '섹션 삭제', en: 'Delete section' })} position="top">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleDeleteSection(sec.id);
                                      }}
                                      aria-label={pick({ ko: '섹션 삭제', en: 'Delete section' })}
                                      className="p-1.5 border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-muted)] hover:text-[var(--theme-danger)] cursor-pointer"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </Tooltip>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Column Content Slots Config */}
                          <div
                            className="grid gap-2"
                            style={{ gridTemplateColumns: `repeat(${sec.columns}, minmax(0, 1fr))` }}
                          >
                            {sec.slots.map((slotKind, slotIdx) => (
                              <div
                                key={`${sec.id}_slot_${slotIdx}`}
                                className="p-2 border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] space-y-1"
                              >
                                <div className="flex items-center justify-between text-[10px] font-mono text-[var(--theme-ink-muted)]">
                                  <span>COL {slotIdx + 1}</span>
                                  {slotIcon(slotKind)}
                                </div>
                                <select
                                  disabled={isLocked}
                                  value={slotKind}
                                  onChange={(e) => {
                                    const nextSlots = [...sec.slots];
                                    nextSlots[slotIdx] = e.target.value as WireframeSlotKind;
                                    handleUpdateSection(sec.id, { slots: nextSlots });
                                  }}
                                  className="w-full px-1.5 py-1 bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] text-[11px] font-bold text-[var(--theme-ink-strong)] outline-none"
                                >
                                  <option value="text">텍스트 카드</option>
                                  <option value="image">이미지/미디어</option>
                                  <option value="metrics">지표/KPI</option>
                                  <option value="list">목록/피드</option>
                                  <option value="cta">행동 버튼 CTA</option>
                                </select>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              {/* Mobile Welcome Header & Chrome Toggles */}
              <div className="p-4 sm:p-5 border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] space-y-4">
                <h3 className="text-sm font-extrabold text-[var(--theme-ink-strong)] border-b border-[var(--theme-border-hairline)] pb-2.5">
                  {pick({ ko: '1. 모바일 웰컴 인사 · 상단/하단 바 설정', en: '1. Mobile Welcome & Chrome Controls' })}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[var(--theme-ink-secondary)] block">
                      {pick({ ko: '웰컴 헤더 문구', en: 'Welcome Headline' })}
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={mobile.welcomeHeadline}
                      onChange={(e) =>
                        commitDesign(landing, { ...mobile, welcomeHeadline: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-[var(--theme-canvas)] border border-[var(--theme-border-strong)] text-xs font-bold text-[var(--theme-ink-strong)] outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[var(--theme-ink-secondary)] block">
                      {pick({ ko: '엄지 영역 주요 버튼 (Thumb CTA)', en: 'Thumb-Zone Primary CTA' })}
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={mobile.primaryActionLabel}
                      onChange={(e) =>
                        commitDesign(landing, { ...mobile, primaryActionLabel: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-[var(--theme-canvas)] border border-[var(--theme-border-strong)] text-xs font-bold text-[var(--theme-ink-strong)] outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-[var(--theme-ink-secondary)] block">
                    {pick({ ko: '보조 안내 문구', en: 'Welcome Subtext' })}
                  </label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={mobile.welcomeSubtext}
                    onChange={(e) =>
                      commitDesign(landing, { ...mobile, welcomeSubtext: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-[var(--theme-canvas)] border border-[var(--theme-border-strong)] text-xs text-[var(--theme-ink-primary)] outline-none"
                  />
                </div>

                {/* Chrome Feature Toggles */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  {(
                    [
                      { key: 'showMenuDrawer', label: pick({ ko: '메뉴 서랍', en: 'Menu Drawer' }) },
                      { key: 'showNotifications', label: pick({ ko: '알림 아이콘', en: 'Notifications' }) },
                      { key: 'showUserProfile', label: pick({ ko: '프로필 버튼', en: 'User Profile' }) },
                      { key: 'bottomNav', label: pick({ ko: '하단 탭바', en: 'Bottom Tabs' }) },
                    ] as const
                  ).map((item) => {
                    const active = Boolean(mobile[item.key]);
                    const chromeTip = `${item.label}: ${active ? 'ON' : 'OFF'}`;
                    return (
                      <div
                        key={item.key}
                        role="switch"
                        aria-checked={active}
                        aria-disabled={isLocked}
                        tabIndex={isLocked ? -1 : 0}
                        onClick={() => !isLocked && commitDesign(landing, { ...mobile, [item.key]: !active })}
                        onKeyDown={(e) => {
                          if (!isLocked && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            commitDesign(landing, { ...mobile, [item.key]: !active });
                          }
                        }}
                        className={`pl-3 pr-1.5 py-1.5 text-xs font-bold border flex items-center justify-between gap-1.5 transition-colors outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                          isLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                        } ${
                          active
                            ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border-[var(--theme-ink-strong)]'
                            : 'bg-[var(--theme-canvas)] text-[var(--theme-ink-secondary)] border-[var(--theme-border-hairline)]'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        <Tooltip content={chromeTip} position="top">
                          <button
                            type="button"
                            disabled={isLocked}
                            aria-label={chromeTip}
                            aria-pressed={active}
                            onClick={(e) => {
                              e.stopPropagation();
                              commitDesign(landing, { ...mobile, [item.key]: !active });
                            }}
                            className="w-5 h-5 inline-flex items-center justify-center border border-current/35 rounded-none cursor-pointer shrink-0 disabled:opacity-50"
                          >
                            {active ? <Check size={11} /> : <Circle size={9} />}
                          </button>
                        </Tooltip>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Widget Grid Designer */}
              <div className="p-4 sm:p-5 border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--theme-border-hairline)] pb-2.5">
                  <h3 className="text-sm font-extrabold text-[var(--theme-ink-strong)]">
                    {pick({ ko: '2. 홈 위젯 그리드 배치', en: '2. Home Widget Grid' })}
                  </h3>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)]">
                      {(
                        [
                          { col: 1 as const, icon: <Square size={12} /> },
                          { col: 2 as const, icon: <Columns2 size={12} /> },
                          { col: 3 as const, icon: <Columns3 size={12} /> },
                        ]
                      ).map(({ col, icon }) => (
                        <Tooltip key={col} content={pick({ ko: `${col}열 위젯 그리드`, en: `${col}-Column Grid` })} position="top">
                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => commitDesign(landing, { ...mobile, columns: col })}
                            aria-label={pick({ ko: `${col}열 위젯 그리드`, en: `${col}-Column Grid` })}
                            aria-pressed={mobile.columns === col}
                            className={`w-7 h-7 inline-flex items-center justify-center cursor-pointer transition-colors disabled:opacity-50 ${
                              mobile.columns === col
                                ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                                : 'text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)]'
                            }`}
                          >
                            {icon}
                          </button>
                        </Tooltip>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="font-bold text-[var(--theme-ink-secondary)]">개수:</span>
                      <select
                        disabled={isLocked}
                        value={mobile.widgetCount}
                        onChange={(e) => handleWidgetCountChange(Number(e.target.value))}
                        className="px-2 py-1 bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] font-mono font-bold text-xs text-[var(--theme-ink-strong)] outline-none"
                      >
                        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                          <option key={n} value={n}>
                            {n}개
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {Array.from({ length: mobile.widgetCount }, (_, idx) => (
                    <div
                      key={`mob_widget_${idx}`}
                      className="p-2.5 border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] flex items-center gap-2"
                    >
                      <span className="font-mono text-[11px] font-bold text-[var(--theme-ink-muted)] tabular-nums shrink-0">
                        W{idx + 1}
                      </span>
                      <input
                        type="text"
                        disabled={isLocked}
                        value={mobile.widgetNames[idx] || ''}
                        onChange={(e) => handleUpdateWidget(idx, { name: e.target.value })}
                        className="flex-1 min-w-0 px-2 py-1 bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] text-xs font-bold text-[var(--theme-ink-strong)] outline-none"
                      />
                      <select
                        disabled={isLocked}
                        value={mobile.widgetTypes[idx] || 'kpi'}
                        onChange={(e) => handleUpdateWidget(idx, { kind: e.target.value as MobileWidgetKind })}
                        className="px-1.5 py-1 bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] text-[11px] font-bold text-[var(--theme-ink-strong)] outline-none"
                      >
                        <option value="kpi">지표</option>
                        <option value="action">액션</option>
                        <option value="chart">차트</option>
                        <option value="feed">피드</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bottom Tab Bar Designer */}
              {mobile.bottomNav && (
                <div className="p-4 sm:p-5 border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] space-y-3">
                  <div className="flex items-center justify-between gap-2 border-b border-[var(--theme-border-hairline)] pb-2.5">
                    <h3 className="text-sm font-extrabold text-[var(--theme-ink-strong)]">
                      {pick({
                        ko: `3. 하단 탭 네비게이션 (${mobile.bottomTabItems.length}/5)`,
                        en: `3. Bottom Tab Navigation (${mobile.bottomTabItems.length}/5)`,
                      })}
                    </h3>
                    {!isLocked && mobile.bottomTabItems.length < 5 && (
                      <Tooltip content={pick({ ko: '하단 탭 추가', en: 'Add Bottom Tab' })} position="left">
                        <button
                          type="button"
                          onClick={handleAddTab}
                          aria-label={pick({ ko: '하단 탭 추가', en: 'Add Bottom Tab' })}
                          className="w-7 h-7 border border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)] inline-flex items-center justify-center cursor-pointer rounded-none transition-colors"
                        >
                          <Plus size={13} />
                        </button>
                      </Tooltip>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {mobile.bottomTabItems.map((tab, idx) => (
                      <div
                        key={`tab_cfg_${idx}`}
                        className="p-2.5 border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] flex items-center gap-2"
                      >
                        <span className="shrink-0 text-[var(--theme-ink-strong)]">
                          {renderTabIcon(tab.icon, 14)}
                        </span>
                        <input
                          type="text"
                          disabled={isLocked}
                          value={tab.label}
                          onChange={(e) => handleUpdateTab(idx, { label: e.target.value })}
                          className="flex-1 min-w-0 px-2 py-1 bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] text-xs font-bold text-[var(--theme-ink-strong)] outline-none"
                        />
                        <select
                          disabled={isLocked}
                          value={tab.icon}
                          onChange={(e) => handleUpdateTab(idx, { icon: e.target.value })}
                          className="px-1.5 py-1 bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] text-[11px] text-[var(--theme-ink-strong)] outline-none"
                        >
                          {TAB_ICON_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        {!isLocked && mobile.bottomTabItems.length > 2 && (
                          <Tooltip content={pick({ ko: '탭 삭제', en: 'Remove tab' })} position="top">
                            <button
                              type="button"
                              onClick={() => handleRemoveTab(idx)}
                              aria-label={pick({ ko: '탭 삭제', en: 'Remove tab' })}
                              className="p-1 text-[var(--theme-ink-muted)] hover:text-[var(--theme-danger)] cursor-pointer"
                            >
                              <Trash2 size={12} />
                            </button>
                          </Tooltip>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Right: Real-Time Interactive Wireframe Preview Frame (5 cols) */}
        <div className="xl:col-span-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-[var(--theme-ink-secondary)]">
            <span className="font-extrabold text-[var(--theme-ink-strong)]">
              {viewMode === 'web'
                ? pick({ ko: '실시간 웹 랜딩 와이어프레임', en: 'Live Web Landing Wireframe' })
                : pick({ ko: '실시간 모바일 웰컴 와이어프레임', en: 'Live Mobile Welcome Wireframe' })}
            </span>
            <span className="font-mono text-[11px]">
              {themeTokens.aestheticLabel}
            </span>
          </div>

          {viewMode === 'web' ? (
            <div
              className="border overflow-hidden transition-colors"
              style={{
                backgroundColor: themeTokens.canvasBg,
                borderColor: themeTokens.border,
                color: themeTokens.ink,
              }}
            >
              {/* Browser Chrome + 3-Zone Top Bar */}
              <div
                className="px-4 py-2.5 border-b flex items-center justify-between gap-3 text-[11px]"
                style={{
                  backgroundColor: themeTokens.surfaceBg,
                  borderColor: themeTokens.border,
                }}
              >
                <span className="font-bold truncate max-w-[110px]">{projectName}</span>
                <div className="hidden sm:flex items-center gap-3 opacity-75 text-[10px]">
                  <span>기능</span>
                  <span>사례</span>
                  <span>요금</span>
                </div>
                <span
                  className="px-2.5 py-1 text-[10px] font-bold whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: themeTokens.primary,
                    color: themeTokens.primaryText,
                  }}
                >
                  {landing.primaryCtaLabel || '시작하기'}
                </span>
              </div>

              {/* Hero Preview */}
              <div
                className={`p-5 border-b ${
                  landing.heroStyle === 'split'
                    ? 'grid grid-cols-1 sm:grid-cols-12 gap-4 items-center'
                    : landing.heroStyle === 'centered'
                    ? 'text-center space-y-3'
                    : 'space-y-3'
                }`}
                style={{ borderColor: themeTokens.border }}
              >
                <div className={landing.heroStyle === 'split' ? 'sm:col-span-7 space-y-2.5' : 'space-y-2.5'}>
                  <h4
                    className="text-base font-extrabold leading-snug tracking-tight"
                    style={{ textWrap: 'balance' }}
                  >
                    {landing.heroHeadline || projectName}
                  </h4>
                  {landing.heroSubheadline && (
                    <p className="text-[11px] leading-relaxed" style={{ color: themeTokens.inkMuted }}>
                      {landing.heroSubheadline}
                    </p>
                  )}
                  <div className={landing.heroStyle === 'centered' ? 'pt-1 flex justify-center' : 'pt-1'}>
                    <span
                      className="inline-block px-3.5 py-1.5 text-[11px] font-bold"
                      style={{
                        backgroundColor: themeTokens.primary,
                        color: themeTokens.primaryText,
                      }}
                    >
                      {landing.primaryCtaLabel || '지금 시작하기'}
                    </span>
                  </div>
                </div>
                {landing.heroStyle === 'split' && (
                  <div
                    className="sm:col-span-5 h-28 border flex flex-col items-center justify-center gap-1 p-3 text-center"
                    style={{
                      backgroundColor: themeTokens.surfaceBg,
                      borderColor: themeTokens.border,
                      color: themeTokens.inkMuted,
                    }}
                  >
                    <ImageIcon size={18} />
                    <span className="text-[10px] font-mono">16:9 / Visual Anchor</span>
                  </div>
                )}
              </div>

              {/* Configured Multi-Column Sections Preview */}
              <div className="p-4 space-y-4">
                {landing.sections.length === 0 ? (
                  <div
                    className="p-4 border border-dashed text-center text-[11px]"
                    style={{ borderColor: themeTokens.border, color: themeTokens.inkMuted }}
                  >
                    하위 섹션을 추가하면 여기에 실시간 그리드가 표시됩니다.
                  </div>
                ) : (
                  landing.sections.map((sec) => {
                    const isFocused = selectedSectionId === sec.id;
                    return (
                      <div
                        key={sec.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedSectionId(sec.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedSectionId(sec.id);
                          }
                        }}
                        className="w-full text-left p-3 border transition-all cursor-pointer space-y-2 outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
                        style={{
                          backgroundColor: themeTokens.surfaceBg,
                          borderColor: isFocused ? themeTokens.primary : themeTokens.border,
                        }}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold truncate">{sec.title}</span>
                          <span className="font-mono text-[10px]" style={{ color: themeTokens.inkMuted }}>
                            {sec.columns} cols
                          </span>
                        </div>
                        <div
                          className="grid gap-2"
                          style={{ gridTemplateColumns: `repeat(${sec.columns}, minmax(0, 1fr))` }}
                        >
                          {sec.slots.map((slotKind, sIdx) => (
                            <div
                              key={`${sec.id}_prev_${sIdx}`}
                              className="p-2 border min-h-[54px] flex flex-col justify-between"
                              style={{
                                backgroundColor: themeTokens.cardBg,
                                borderColor: themeTokens.border,
                              }}
                            >
                              <div
                                className="flex items-center gap-1 text-[10px] font-bold"
                                style={{ color: slotKind === 'cta' ? themeTokens.primary : themeTokens.inkMuted }}
                              >
                                {slotIcon(slotKind)}
                                <span>{slotLabel(slotKind)}</span>
                              </div>
                              <div className="space-y-1 pt-1">
                                <div
                                  className="h-1.5 w-3/4 opacity-30"
                                  style={{ backgroundColor: themeTokens.ink }}
                                />
                                <div
                                  className="h-1.5 w-1/2 opacity-20"
                                  style={{ backgroundColor: themeTokens.ink }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            /* Mobile 375px Ergonomic Phone Frame Preview */
            <div className="flex justify-center">
              <div
                className="w-full max-w-[330px] border-2 flex flex-col justify-between min-h-[520px] overflow-hidden"
                style={{
                  backgroundColor: themeTokens.canvasBg,
                  borderColor: themeTokens.inkMuted,
                  color: themeTokens.ink,
                }}
              >
                <div>
                  {/* Mobile Top App Bar */}
                  <div
                    className="h-12 px-3.5 border-b flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: themeTokens.surfaceBg,
                      borderColor: themeTokens.border,
                    }}
                  >
                    <div className="w-7 flex items-center">
                      {mobile.showMenuDrawer && <Menu size={15} />}
                    </div>
                    <span className="text-xs font-extrabold truncate">{projectName}</span>
                    <div className="flex items-center gap-2">
                      {mobile.showNotifications && <Bell size={14} />}
                      {mobile.showUserProfile && <User size={14} />}
                    </div>
                  </div>

                  {/* Welcome Header */}
                  <div className="p-4 space-y-1.5">
                    <h4 className="text-sm font-extrabold leading-snug">{mobile.welcomeHeadline}</h4>
                    {mobile.welcomeSubtext && (
                      <p className="text-[11px] leading-relaxed" style={{ color: themeTokens.inkMuted }}>
                        {mobile.welcomeSubtext}
                      </p>
                    )}
                  </div>

                  {/* Widget Grid */}
                  <div
                    className="px-4 pb-4 grid gap-2.5"
                    style={{ gridTemplateColumns: `repeat(${mobile.columns}, minmax(0, 1fr))` }}
                  >
                    {Array.from({ length: mobile.widgetCount }, (_, idx) => {
                      const kind = mobile.widgetTypes[idx] || 'kpi';
                      return (
                        <div
                          key={`mob_prev_${idx}`}
                          className="p-3 border space-y-1.5 min-h-[76px] flex flex-col justify-between"
                          style={{
                            backgroundColor: themeTokens.cardBg,
                            borderColor: themeTokens.border,
                          }}
                        >
                          <span className="text-[11px] font-bold leading-tight line-clamp-2">
                            {mobile.widgetNames[idx] || `위젯 ${idx + 1}`}
                          </span>
                          <div className="flex items-center justify-between text-[10px] font-mono" style={{ color: themeTokens.accent }}>
                            <span>{kind.toUpperCase()}</span>
                            <span className="tabular-nums font-bold">
                              {kind === 'kpi' ? '24' : kind === 'chart' ? '78%' : '→'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Ergonomic Bottom Thumb Zone: Sticky CTA + Bottom Tab Bar */}
                <div className="mt-auto">
                  {mobile.primaryActionLabel && (
                    <div className="px-4 pb-3">
                      <div
                        className="w-full py-2.5 text-center text-xs font-bold"
                        style={{
                          backgroundColor: themeTokens.primary,
                          color: themeTokens.primaryText,
                        }}
                      >
                        {mobile.primaryActionLabel}
                      </div>
                    </div>
                  )}

                  {mobile.bottomNav && (
                    <div
                      className="border-t grid h-14 items-center"
                      style={{
                        backgroundColor: themeTokens.surfaceBg,
                        borderColor: themeTokens.border,
                        gridTemplateColumns: `repeat(${mobile.bottomTabItems.length}, minmax(0, 1fr))`,
                      }}
                    >
                      {mobile.bottomTabItems.map((tab, idx) => {
                        const isActive = activeMobileTabIdx === idx;
                        return (
                          <Tooltip key={`mob_tab_prev_${idx}`} content={tab.label} position="top">
                            <button
                              type="button"
                              onClick={() => setActiveMobileTabIdx(idx)}
                              aria-label={tab.label}
                              aria-pressed={isActive}
                              className="flex items-center justify-center w-full h-full cursor-pointer transition-colors"
                              style={{
                                color: isActive ? themeTokens.primary : themeTokens.inkMuted,
                              }}
                            >
                              {renderTabIcon(tab.icon, 16)}
                            </button>
                          </Tooltip>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
