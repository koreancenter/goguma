import React, { useMemo, useState } from 'react';
import {
  Monitor,
  Smartphone,
  Pencil,
  Plus,
  Image as ImageIcon,
  FileText,
  BarChart3,
  List as ListIcon,
  MousePointerClick,
  Menu,
  Bell,
  User,
  Home,
  Search,
  Calendar,
  Bookmark,
  ShoppingCart,
  Settings,
} from 'lucide-react';
import { FormInputEntity, SitePlan, WireframeSlotKind } from '../../types';
import { useLanguage } from '../../contexts/LanguageContext';
import { extractProjectTitleFromInput } from '../../lib/documentAttachmentParser';
import { resolvePrototypeTheme } from '../../lib/prototypeCompiler';
import {
  resolveLandingWireframeConfig,
  resolveMobileWelcomeConfig,
} from '../../lib/screenWireframeSerializer';
import { Tooltip } from '../guide/Tooltip';

export type WireframeViewportMode = 'desktop' | 'mobile';

interface WireframePreviewStageProps {
  plan: SitePlan;
  formInputs?: Record<string, FormInputEntity>;
  viewMode: WireframeViewportMode;
  onChangeViewMode: (mode: WireframeViewportMode) => void;
  onJumpToScreenDesigner?: () => void;
}

const TAB_ICON_OPTIONS: Array<{ id: string; Icon: React.FC<{ size?: number }> }> = [
  { id: 'home', Icon: Home },
  { id: 'search', Icon: Search },
  { id: 'calendar', Icon: Calendar },
  { id: 'bookmark', Icon: Bookmark },
  { id: 'cart', Icon: ShoppingCart },
  { id: 'chart', Icon: BarChart3 },
  { id: 'bell', Icon: Bell },
  { id: 'user', Icon: User },
  { id: 'settings', Icon: Settings },
];

function renderTabIcon(iconId: string, size = 16) {
  const found = TAB_ICON_OPTIONS.find((item) => item.id === iconId) || TAB_ICON_OPTIONS[0];
  const IconComp = found.Icon;
  return <IconComp size={size} />;
}

export const WireframePreviewStage: React.FC<WireframePreviewStageProps> = ({
  plan,
  formInputs,
  viewMode,
  onChangeViewMode,
  onJumpToScreenDesigner,
}) => {
  const { pick } = useLanguage();
  const [focusedSectionId, setFocusedSectionId] = useState<string | null>(null);
  const [activeMobileTabIdx, setActiveMobileTabIdx] = useState(0);

  const projectName = useMemo(
    () =>
      extractProjectTitleFromInput(formInputs?.['1_project_name']?.userRawInput || '') ||
      extractProjectTitleFromInput(plan.metadata?.projectName || '') ||
      pick({ ko: '내 서비스', en: 'My Service', ja: 'マイサービス', id: 'Layanan Saya' }),
    [formInputs, plan.metadata?.projectName, pick]
  );

  const landing = useMemo(
    () => resolveLandingWireframeConfig(plan.design, projectName),
    [plan.design, projectName]
  );

  const mobile = useMemo(
    () => resolveMobileWelcomeConfig(plan.design, projectName),
    [plan.design, projectName]
  );

  const themeTokens = useMemo(() => resolvePrototypeTheme(plan.design), [plan.design]);

  const topNavItems = useMemo(() => {
    const pages = (plan.navigation?.pageStructure || [])
      .map((p) => p.name?.trim())
      .filter((name): name is string => Boolean(name));
    if (pages.length > 0) {
      return pages.slice(0, 4);
    }
    return [
      pick({ ko: '기능', en: 'Features', ja: '機能', id: 'Fitur' }),
      pick({ ko: '사례', en: 'Cases', ja: '事例', id: 'Studi' }),
      pick({ ko: '요금', en: 'Pricing', ja: '料金', id: 'Harga' }),
    ];
  }, [plan.navigation?.pageStructure, pick]);

  const domainDisplay = useMemo(() => {
    const rawDomain = (plan.metadata?.projectOverview?.targetUrl || '').trim();
    if (rawDomain) return rawDomain.replace(/^https?:\/\//i, '');
    const sub = (plan.metadata?.projectOverview?.gogumaSubdomain || '').trim();
    if (sub && plan.metadata?.projectOverview?.domainMode === 'goguma') {
      return `${sub}.goguma.app`;
    }
    const slug = projectName
      .toLowerCase()
      .replace(/[^a-z0-9가-힣]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 20);
    return slug ? `${slug}.app` : 'app.goguma.local';
  }, [
    plan.metadata?.projectOverview?.targetUrl,
    plan.metadata?.projectOverview?.gogumaSubdomain,
    plan.metadata?.projectOverview?.domainMode,
    projectName,
  ]);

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
        return pick({ ko: '이미지', en: 'Media', ja: 'メディア', id: 'Media' });
      case 'metrics':
        return pick({ ko: '지표', en: 'Metrics', ja: '指標', id: 'Metrik' });
      case 'list':
        return pick({ ko: '목록', en: 'List', ja: 'リスト', id: 'Daftar' });
      case 'cta':
        return pick({ ko: '버튼 CTA', en: 'CTA', ja: 'ボタン CTA', id: 'CTA' });
      default:
        return pick({ ko: '텍스트', en: 'Text', ja: 'テキスト', id: 'Teks' });
    }
  };

  return (
    <div className="w-full h-full flex flex-col bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] overflow-hidden">
      {/* Toolbar: Title + Desktop/Mobile Switcher + Edit Jump */}
      <div className="px-4 py-2.5 bg-[var(--theme-stage)] border-b border-[var(--theme-border-hairline)] flex items-center justify-between gap-3 shrink-0 no-print">
        <div className="flex items-center gap-2 min-w-0 text-xs">
          <span className="font-bold text-[var(--theme-ink-strong)] whitespace-nowrap shrink-0">
            {viewMode === 'desktop'
              ? pick({ ko: '실시간 웹 랜딩 와이어프레임', en: 'Live Web Landing Wireframe', ja: 'リアルタイムWebランディング構成', id: 'Wireframe Landing Web Langsung' })
              : pick({ ko: '실시간 모바일 웰컴 와이어프레임', en: 'Live Mobile Welcome Wireframe', ja: 'リアルタイムモバイル構成', id: 'Wireframe Mobile Welcome Langsung' })}
          </span>
          <span className="text-[var(--theme-ink-muted)] hidden sm:inline shrink-0" aria-hidden="true">·</span>
          <span className="font-mono text-[11px] text-[var(--theme-ink-secondary)] truncate hidden sm:inline">
            {themeTokens.aestheticLabel}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Desktop / Mobile View Switcher */}
          <div className="inline-flex items-center p-0.5 bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] rounded-[2px]">
            <Tooltip
              content={pick({ ko: '데스크탑 뷰', en: 'Desktop View', ja: 'デスクトップビュー', id: 'Tampilan Desktop' })}
              position="bottom"
            >
              <button
                type="button"
                onClick={() => onChangeViewMode('desktop')}
                aria-label={pick({ ko: '데스크탑 뷰', en: 'Desktop View', ja: 'デスクトップビュー', id: 'Tampilan Desktop' })}
                aria-pressed={viewMode === 'desktop'}
                className={`w-7 h-7 rounded-[2px] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                  viewMode === 'desktop'
                    ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                    : 'text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)]'
                }`}
              >
                <Monitor size={13} />
              </button>
            </Tooltip>

            <Tooltip
              content={pick({ ko: '모바일 뷰', en: 'Mobile View', ja: 'モバイルビュー', id: 'Tampilan Seluler' })}
              position="bottom"
            >
              <button
                type="button"
                onClick={() => onChangeViewMode('mobile')}
                aria-label={pick({ ko: '모바일 뷰', en: 'Mobile View', ja: 'モバイルビュー', id: 'Tampilan Seluler' })}
                aria-pressed={viewMode === 'mobile'}
                className={`w-7 h-7 rounded-[2px] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                  viewMode === 'mobile'
                    ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                    : 'text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)]'
                }`}
              >
                <Smartphone size={13} />
              </button>
            </Tooltip>
          </div>

          {onJumpToScreenDesigner && (
            <Tooltip
              content={pick({ ko: 'Ch.06 화면 설계 편집하기', en: 'Edit Screen Layout (Ch.06)', ja: 'Ch.06で画面構成を編集', id: 'Edit Tata Letak (Bab 06)' })}
              position="bottom"
            >
              <button
                type="button"
                onClick={onJumpToScreenDesigner}
                aria-label={pick({ ko: 'Ch.06 화면 설계 편집하기', en: 'Edit Screen Layout (Ch.06)', ja: 'Ch.06で画面構成を編集', id: 'Edit Tata Letak (Bab 06)' })}
                className="w-7 h-7 rounded-[2px] bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:border-[var(--theme-ink-strong)] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
              >
                <Pencil size={13} />
              </button>
            </Tooltip>
          )}
        </div>
      </div>

      {/* Main Viewport Canvas */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scroll bg-[var(--theme-stage)] p-4 sm:p-6">
        {viewMode === 'desktop' ? (
          /* DESKTOP VIEWPORT FRAME */
          <div
            className="w-full max-w-5xl mx-auto border rounded-[2px] overflow-hidden transition-colors"
            style={{
              backgroundColor: themeTokens.canvasBg,
              borderColor: themeTokens.border,
              color: themeTokens.ink,
            }}
          >
            {/* Browser Chrome Strip */}
            <div
              className="px-4 py-2 border-b flex items-center justify-between gap-3 text-[11px]"
              style={{
                backgroundColor: themeTokens.surfaceBg,
                borderColor: themeTokens.border,
                color: themeTokens.inkMuted,
              }}
            >
              <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
                <span className="w-2 h-2 rounded-full opacity-35" style={{ backgroundColor: themeTokens.ink }} />
                <span className="w-2 h-2 rounded-full opacity-25" style={{ backgroundColor: themeTokens.ink }} />
                <span className="w-2 h-2 rounded-full opacity-20" style={{ backgroundColor: themeTokens.ink }} />
              </div>
              <div
                className="px-3 py-0.5 border font-mono text-[10px] truncate max-w-[260px]"
                style={{
                  backgroundColor: themeTokens.canvasBg,
                  borderColor: themeTokens.border,
                  color: themeTokens.inkMuted,
                }}
              >
                https://{domainDisplay}
              </div>
              <span className="font-mono text-[10px] whitespace-nowrap shrink-0">Desktop 1440px</span>
            </div>

            {/* 3-Zone App Navigation Header */}
            <div
              className="px-5 py-3 border-b flex items-center justify-between gap-4 text-xs"
              style={{
                backgroundColor: themeTokens.surfaceBg,
                borderColor: themeTokens.border,
              }}
            >
              <span className="font-bold truncate max-w-[160px] shrink-0" style={{ color: themeTokens.ink }}>
                {projectName}
              </span>

              <div
                className="flex items-center gap-4 min-w-0 overflow-hidden text-[11px] font-medium"
                style={{ color: themeTokens.inkMuted }}
              >
                {topNavItems.map((navLabel, idx) => (
                  <span key={`${navLabel}_${idx}`} className="whitespace-nowrap shrink-0">
                    {navLabel}
                  </span>
                ))}
              </div>

              <span
                className="px-3 py-1.5 text-[11px] font-bold whitespace-nowrap shrink-0 rounded-[2px]"
                style={{
                  backgroundColor: themeTokens.primary,
                  color: themeTokens.primaryText,
                }}
              >
                {landing.primaryCtaLabel || pick({ ko: '시작하기', en: 'Get Started', ja: '始める', id: 'Mulai' })}
              </span>
            </div>

            {/* Hero Section */}
            <div
              className={`p-6 sm:p-8 border-b ${
                landing.heroStyle === 'split'
                  ? 'grid grid-cols-1 md:grid-cols-12 gap-6 items-center'
                  : landing.heroStyle === 'centered'
                  ? 'text-center space-y-4'
                  : 'space-y-4'
              }`}
              style={{ borderColor: themeTokens.border }}
            >
              <div
                className={
                  landing.heroStyle === 'split'
                    ? 'md:col-span-7 space-y-3 min-w-0'
                    : landing.heroStyle === 'centered'
                    ? 'max-w-xl mx-auto space-y-3'
                    : 'max-w-2xl space-y-3'
                }
              >
                <h3
                  className="text-xl sm:text-2xl font-extrabold leading-tight tracking-tight"
                  style={{ color: themeTokens.ink, textWrap: 'balance' }}
                >
                  {landing.heroHeadline || projectName}
                </h3>
                {landing.heroSubheadline && (
                  <p className="text-xs sm:text-[13px] leading-relaxed" style={{ color: themeTokens.inkMuted }}>
                    {landing.heroSubheadline}
                  </p>
                )}
                <div className={landing.heroStyle === 'centered' ? 'pt-1 flex justify-center' : 'pt-1'}>
                  <span
                    className="inline-block px-4 py-2 text-xs font-bold rounded-[2px] whitespace-nowrap"
                    style={{
                      backgroundColor: themeTokens.primary,
                      color: themeTokens.primaryText,
                    }}
                  >
                    {landing.primaryCtaLabel || pick({ ko: '지금 시작하기', en: 'Get Started', ja: '今すぐ始める', id: 'Mulai Sekarang' })}
                  </span>
                </div>
              </div>

              {landing.heroStyle === 'split' && (
                <div
                  className="md:col-span-5 aspect-[16/10] border rounded-[2px] flex flex-col items-center justify-center gap-1.5 p-4 text-center"
                  style={{
                    backgroundColor: themeTokens.surfaceBg,
                    borderColor: themeTokens.border,
                    color: themeTokens.inkMuted,
                  }}
                >
                  <ImageIcon size={20} />
                  <span className="text-[11px] font-mono">16:9 Visual Stage</span>
                </div>
              )}
            </div>

            {/* Configured Multi-Column Sections */}
            <div className="p-5 sm:p-6 space-y-4">
              {landing.sections.length === 0 ? (
                <div
                  className="p-6 border border-dashed rounded-[2px] text-center space-y-3"
                  style={{ borderColor: themeTokens.border, color: themeTokens.inkMuted }}
                >
                  <p className="text-xs leading-relaxed">
                    {pick({
                      ko: '좌측 Ch.06 화면 설계에서 하위 섹션을 추가하면 여기에 1~4단 실시간 컬럼 그리드가 표시됩니다.',
                      en: 'Add page sections in Ch.06 Screen Layout Designer on the left to inspect the 1–4 column live grid here.',
                      ja: '左側のCh.06画面設計でセクションを追加すると、1〜4列のリアルタイムグリッドが表示されます。',
                      id: 'Tambahkan bagian halaman di Desainer Layar Bab 06 di sebelah kiri untuk melihat grid langsung di sini.',
                    })}
                  </p>
                  {onJumpToScreenDesigner && (
                    <div className="flex justify-center">
                      <Tooltip
                        content={pick({ ko: 'Ch.06에서 섹션 추가하기', en: 'Add Section in Ch.06', ja: 'Ch.06でセクション追加', id: 'Tambah Bagian di Bab 06' })}
                        position="top"
                      >
                        <button
                          type="button"
                          onClick={onJumpToScreenDesigner}
                          aria-label={pick({ ko: 'Ch.06에서 섹션 추가하기', en: 'Add Section in Ch.06', ja: 'Ch.06でセクション追加', id: 'Tambah Bagian di Bab 06' })}
                          className="w-8 h-8 rounded-[2px] border inline-flex items-center justify-center cursor-pointer transition-opacity hover:opacity-80"
                          style={{
                            borderColor: themeTokens.border,
                            backgroundColor: themeTokens.surfaceBg,
                            color: themeTokens.ink,
                          }}
                        >
                          <Plus size={14} />
                        </button>
                      </Tooltip>
                    </div>
                  )}
                </div>
              ) : (
                landing.sections.map((sec) => {
                  const isFocused = focusedSectionId === sec.id;
                  return (
                    <div
                      key={sec.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setFocusedSectionId(sec.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setFocusedSectionId(sec.id);
                        }
                      }}
                      className="w-full text-left p-4 border rounded-[2px] transition-colors cursor-pointer space-y-2.5 outline-none focus-visible:ring-1"
                      style={{
                        backgroundColor: themeTokens.surfaceBg,
                        borderColor: isFocused ? themeTokens.primary : themeTokens.border,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold truncate" style={{ color: themeTokens.ink }}>
                          {sec.title}
                        </span>
                        <span className="font-mono text-[10px] shrink-0 tabular-nums" style={{ color: themeTokens.inkMuted }}>
                          {sec.columns} cols
                        </span>
                      </div>
                      <div
                        className="grid gap-2.5"
                        style={{ gridTemplateColumns: `repeat(${sec.columns}, minmax(0, 1fr))` }}
                      >
                        {sec.slots.map((slotKind, sIdx) => (
                          <div
                            key={`${sec.id}_prev_${sIdx}`}
                            className="p-3 border rounded-[2px] min-h-[68px] flex flex-col justify-between gap-2"
                            style={{
                              backgroundColor: themeTokens.cardBg,
                              borderColor: themeTokens.border,
                            }}
                          >
                            <div
                              className="flex items-center gap-1.5 text-[11px] font-bold"
                              style={{ color: slotKind === 'cta' ? themeTokens.primary : themeTokens.inkMuted }}
                            >
                              {slotIcon(slotKind)}
                              <span className="truncate">{slotLabel(slotKind)}</span>
                            </div>
                            <div className="space-y-1.5">
                              <div className="h-1.5 w-3/4 opacity-30" style={{ backgroundColor: themeTokens.ink }} />
                              <div className="h-1.5 w-1/2 opacity-20" style={{ backgroundColor: themeTokens.ink }} />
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
          /* MOBILE 390px VIEWPORT FRAME */
          <div className="flex justify-center py-2">
            <div
              className="w-full max-w-[375px] border-2 rounded-[16px] flex flex-col justify-between min-h-[560px] overflow-hidden shadow-lg"
              style={{
                backgroundColor: themeTokens.canvasBg,
                borderColor: themeTokens.border,
                color: themeTokens.ink,
              }}
            >
              <div>
                {/* Mobile Top App Bar */}
                <div
                  className="h-12 px-4 border-b flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: themeTokens.surfaceBg,
                    borderColor: themeTokens.border,
                  }}
                >
                  <div className="w-7 flex items-center">
                    {mobile.showMenuDrawer && <Menu size={15} />}
                  </div>
                  <span className="text-xs font-extrabold truncate" style={{ color: themeTokens.ink }}>
                    {projectName}
                  </span>
                  <div className="flex items-center gap-2">
                    {mobile.showNotifications && <Bell size={14} />}
                    {mobile.showUserProfile && <User size={14} />}
                  </div>
                </div>

                {/* Mobile Welcome Header */}
                <div className="p-4 space-y-1.5">
                  <h4
                    className="text-base font-extrabold leading-snug"
                    style={{ color: themeTokens.ink, textWrap: 'balance' }}
                  >
                    {mobile.welcomeHeadline}
                  </h4>
                  {mobile.welcomeSubtext && (
                    <p className="text-xs leading-relaxed" style={{ color: themeTokens.inkMuted }}>
                      {mobile.welcomeSubtext}
                    </p>
                  )}
                </div>

                {/* Mobile Widget Grid */}
                <div
                  className="px-4 pb-4 grid gap-2.5"
                  style={{ gridTemplateColumns: `repeat(${mobile.columns}, minmax(0, 1fr))` }}
                >
                  {Array.from({ length: mobile.widgetCount }, (_, idx) => {
                    const kind = mobile.widgetTypes[idx] || 'kpi';
                    return (
                      <div
                        key={`mob_prev_${idx}`}
                        className="p-3 border rounded-[2px] space-y-2 min-h-[82px] flex flex-col justify-between"
                        style={{
                          backgroundColor: themeTokens.cardBg,
                          borderColor: themeTokens.border,
                        }}
                      >
                        <span className="text-[11px] font-bold leading-tight line-clamp-2" style={{ color: themeTokens.ink }}>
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

              {/* Mobile Thumb Zone */}
              <div className="mt-auto">
                {mobile.primaryActionLabel && (
                  <div className="px-4 pb-3">
                    <div
                      className="w-full py-2.5 text-center text-xs font-bold rounded-[2px]"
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
  );
};
export default WireframePreviewStage;
