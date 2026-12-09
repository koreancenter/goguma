import React, { useState } from 'react';
import { SitePlan, FormInputEntity } from '../../types';
import { motion, AnimatePresence } from 'motion/react';
import { FileText, ChevronRight, ChevronDown, Network, GitGraph, ListTree } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { Tooltip, IconButton } from '../guide/Tooltip';
import { useSitePlan } from '../../contexts/SitePlanContext';
import { getIconForLabel } from '../../lib/utils';
import { resolveLandingWireframeConfig, hasCustomScreenDesign } from '../../lib/screenWireframeSerializer';
import {
  NavigationTreeNode,
  buildNavigationBranchTree,
  resolveMainMenuItems,
} from '../../lib/navigationTreeBuilder';
import D3SitePlanTree from './D3SitePlanTree';

type TreeNode = NavigationTreeNode;

export interface VisualSitemapProps {
  plan?: SitePlan;
  formInputs?: Record<string, FormInputEntity>;
  onSelectChapter?: (chapterId: number) => void;
  onSelectSection?: (sectionKey: string) => void;
  onPageClick?: (id: string) => void;
}

export default function VisualSitemap({ 
  plan: propPlan,
  formInputs,
  onSelectChapter,
  onSelectSection,
  onPageClick 
}: VisualSitemapProps) {
  const context = useSitePlan();
  const plan = propPlan || context.plan;
  const pages = plan?.navigation?.pageStructure || [];
  const menus = plan?.navigation?.menus || [];
  const targetUrl = plan.metadata?.projectOverview?.targetUrl;
  const { t, pick } = useLanguage();
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({});
  const [displayMode, setDisplayMode] = useState<'d3' | 'list'>('d3');

  const BottomTabIcon = ({ label }: { label: string; index: number }) => {
    const Icon = getIconForLabel(label);
    return <Icon size={14} />;
  };

  const toggleNode = (id: string) => {
    setExpandedNodes(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const tree = buildNavigationBranchTree(pages, menus);
  const liveMenus = resolveMainMenuItems(pages, menus);

  const renderNode = (node: TreeNode, index: number) => {
    const isExpanded = expandedNodes[node.id || ''] !== false;
    const hasChildren = node.children.length > 0;

    return (
      <div key={node.id || index} className="relative">
        <motion.div
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: index * 0.03 }}
          className="flex items-center gap-3 mb-3 relative z-10"
        >
          {/* Connector Line for children */}
          {(node.depth || 1) > 1 && (
            <div className="absolute -left-5 top-1/2 -translate-y-1/2 w-5 h-px bg-[var(--theme-border-hairline)]" />
          )}
          
          <div 
            onClick={() => onPageClick?.(node.id || '')}
            className="shrink-0 w-8 h-8 rounded-[2px] bg-[var(--theme-subtle)] text-[var(--theme-ink-strong)] border border-[var(--theme-border-hairline)] flex items-center justify-center cursor-pointer hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)] transition-colors"
          >
            <FileText size={14} />
          </div>
          
          <div 
            onClick={() => onPageClick?.(node.id || '')}
            className="bg-[var(--theme-stage)] px-4 py-2.5 rounded-[2px] border border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)] transition-all group cursor-pointer min-w-[220px]"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[9px] font-mono font-bold text-[var(--theme-ink-muted)] uppercase">
                    {node.nodeType}
                  </span>
                  <h4 className="text-xs font-sans font-semibold text-[var(--theme-ink-strong)] tracking-tight truncate max-w-[160px]">
                    {node.name || t('untitled_page')}
                  </h4>
                  {node.inMenu && (
                    <span className="px-1 py-0.5 bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] text-[9px] font-mono font-bold">
                      MENU
                    </span>
                  )}
                </div>
                <p className="text-[10px] font-mono text-[var(--theme-ink-secondary)] mt-0.5 truncate max-w-[220px]">
                  {targetUrl ? (
                    `${targetUrl.replace(/\/$/, '')}${node.slug}`
                  ) : (
                    node.slug || '/'
                  )}
                </p>
              </div>
              {hasChildren && (
                <IconButton
                  onClick={() => toggleNode(node.id || '')}
                  icon={isExpanded ? ChevronDown : ChevronRight}
                  tooltip={isExpanded ? t('collapse') : t('expand')}
                  variant="ghost"
                  size="sm"
                  className="!p-1 text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)]"
                />
              )}
            </div>
          </div>
        </motion.div>

        <AnimatePresence>
          {hasChildren && isExpanded && (
            <motion.div 
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="ml-8 pl-5 border-l border-[var(--theme-border-hairline)] mt-1 overflow-hidden"
            >
              {node.children.map((child, idx) => 
                renderNode(child, idx)
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  return (
    <div className="w-full h-full flex flex-col overflow-hidden text-[var(--theme-ink-primary)] bg-[var(--theme-canvas)]">
      {/* Compact View Switcher Bar */}
      <div className="px-4 sm:px-5 py-2.5 bg-[var(--theme-stage)] border-b border-[var(--theme-border-hairline)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-sans font-semibold text-[var(--theme-ink-strong)] tracking-tight truncate">
            {pick({ ko: '화면 및 기획 구조도', en: 'Architecture & Screen Map', ja: '画面・企画構造図', id: 'Peta Arsitektur & Layar' })}
          </span>
          <span className="hidden sm:inline text-[11px] font-sans text-[var(--theme-ink-muted)] truncate">
            · {pick({ ko: '노드 클릭 시 해당 챕터로 이동', en: 'Click any node to jump to its chapter', ja: 'ノードクリックで該当章へ移動', id: 'Klik node untuk menuju bab terkait' })}
          </span>
        </div>

        {/* Display Mode Toggle */}
        <div className="flex items-center gap-0.5 bg-[var(--theme-canvas)] p-0.5 rounded-[2px] border border-[var(--theme-border-hairline)] shrink-0">
          <Tooltip
            content={pick({
              ko: '관계 트리 (D3.js 인터랙티브 기획 연결 트리 보기)',
              en: 'Tree Map (View interactive D3.js spec tree)',
              ja: '関係ツリー (D3.js インタラクティブ企画連携ツリー)',
              id: 'Pohon Relasi (Lihat pohon spek interaktif D3.js)',
            })}
          >
            <button
              type="button"
              onClick={() => setDisplayMode('d3')}
              aria-label={pick({ ko: '관계 트리', en: 'Tree Map', ja: '関係ツリー', id: 'Pohon Relasi' })}
              className={`w-7 h-7 rounded-[2px] flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                displayMode === 'd3'
                  ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                  : 'text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)]'
              }`}
            >
              <GitGraph size={14} />
            </button>
          </Tooltip>
          <Tooltip
            content={pick({
              ko: '계층 목록 (목록형 사이트맵 계층 보기)',
              en: 'Hierarchy (View hierarchical list sitemap)',
              ja: '階層リスト (リスト形式サイトマップ階層)',
              id: 'Hierarki (Lihat daftar hierarki peta situs)',
            })}
          >
            <button
              type="button"
              onClick={() => setDisplayMode('list')}
              aria-label={pick({ ko: '계층 목록', en: 'Hierarchy', ja: '階層リスト', id: 'Hierarki' })}
              className={`w-7 h-7 rounded-[2px] flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                displayMode === 'list'
                  ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                  : 'text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)]'
              }`}
            >
              <ListTree size={14} />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Main View Area */}
      {displayMode === 'd3' ? (
        <div className="flex-1 w-full h-full overflow-hidden relative">
          <D3SitePlanTree
            plan={plan}
            formInputs={formInputs}
            onSelectChapter={onSelectChapter}
            onSelectSection={onSelectSection}
            onPageClick={onPageClick}
          />
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 bg-[var(--theme-canvas)] custom-scroll">
          <div className="flex items-center gap-3 mb-6 border-b border-[var(--theme-border-hairline)] pb-4">
            <div className="w-8 h-8 bg-[var(--theme-subtle)] text-[var(--theme-ink-strong)] rounded-[2px] flex items-center justify-center font-bold">
              <Network size={16} />
            </div>
            <div>
              <h3 className="text-sm font-sans font-semibold text-[var(--theme-ink-strong)] tracking-tight">{t('visual_sitemap')}</h3>
              <p className="text-xs text-[var(--theme-ink-secondary)] mt-0.5">{t('sitemap_desc')}</p>
            </div>
          </div>

          {liveMenus.length > 0 && (
            <div className="mb-6 p-3.5 bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] rounded-[2px] space-y-2">
              <div className="text-[10px] font-sans font-semibold tracking-widest text-[var(--theme-ink-secondary)] uppercase">
                {pick({ ko: `실시간 메인 메뉴 구성 (${liveMenus.length})`, en: `Live Main Menu (${liveMenus.length})` })}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {liveMenus.map((m) => (
                  <div
                    key={m.id}
                    className="px-2.5 py-1 bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] text-xs font-semibold text-[var(--theme-ink-strong)] inline-flex items-center gap-1.5"
                  >
                    <span>{m.label}</span>
                    <span className="font-mono text-[10px] text-[var(--theme-ink-muted)]">{m.slug}</span>
                    {m.childCount > 0 && (
                      <span className="font-mono text-[10px] text-[var(--theme-seal)]">+{m.childCount}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="relative overflow-x-auto pb-4">
            <div className="min-w-max space-y-2">
              {tree.map((node, idx) => renderNode(node, idx))}
            </div>
          </div>

          {hasCustomScreenDesign(plan.design) && resolveLandingWireframeConfig(plan.design, plan.metadata?.projectName).sections.length > 0 && (
            <div className="mt-8 pt-6 border-t border-[var(--theme-border-hairline)]">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-[10px] font-sans font-semibold tracking-widest text-[var(--theme-ink-secondary)] uppercase">
                  {pick({ ko: '첫 화면(랜딩) 섹션 그리드 구성', en: 'Landing Page Section Grid', ja: 'ランディングセクション構成', id: 'Grid Bagian Landing' })}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {resolveLandingWireframeConfig(plan.design, plan.metadata?.projectName).sections.map((sec, idx) => (
                  <div
                    key={sec.id}
                    className="p-3 bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] rounded-[2px] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--theme-ink-strong)] truncate">
                        0{idx + 1}. {sec.title}
                      </div>
                      <div className="text-[10px] font-mono text-[var(--theme-ink-muted)] truncate">
                        {sec.role} · {sec.slots.join(' / ')}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono font-bold text-[var(--theme-ink-secondary)] shrink-0">
                      {sec.columns}단
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(plan.metadata.platform === 'APP' ||
            plan.metadata.appProfile?.formType === 'web_pwa' ||
            plan.metadata.appProfile?.formType === 'multi_platform' ||
            hasCustomScreenDesign(plan.design)) &&
            plan.design.mobileConfig?.bottomNav &&
            plan.design.mobileConfig.bottomTabItems &&
            plan.design.mobileConfig.bottomTabItems.length > 0 && (
            <div className="mt-8 pt-6 border-t border-[var(--theme-border-hairline)]">
              <div className="flex items-center gap-2 mb-4">
                <span className="text-[10px] font-sans font-semibold tracking-widest text-[var(--theme-ink-secondary)]">{t('bottom_tab_config')}</span>
              </div>
              
              <div className="flex items-center gap-2.5 overflow-x-auto pb-2">
                {plan.design.mobileConfig.bottomTabItems.map((item, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className="flex flex-col items-center gap-2 p-3 bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] rounded-[2px] min-w-[90px] hover:border-[var(--theme-ink-strong)] transition-all"
                  >
                    <div className="w-8 h-8 bg-[var(--theme-subtle)] text-[var(--theme-ink-strong)] rounded-[2px] flex items-center justify-center">
                      <BottomTabIcon label={item.label || item.icon} index={i} />
                    </div>
                    <span className="text-[10px] font-sans text-[var(--theme-ink-primary)] truncate max-w-[70px]">{item.label || `Tab ${i+1}`}</span>
                  </motion.div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
