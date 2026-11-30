import React, { useState, useMemo, useEffect } from 'react';
import {
  Plus,
  Trash2,
  Edit3,
  Check,
  Layers,
  MoveRight,
  GitBranch,
  Menu,
  ArrowLeft,
  ArrowRight,
  Lock,
  CornerDownRight,
} from 'lucide-react';
import { SitePlan } from '../../types';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  NavNodeKind,
  NavigationTreeNode,
  buildNavigationBranchTree,
  normalizeNavSlug,
  resolveMainMenuItems,
  resolveNavigationPages,
} from '../../lib/navigationTreeBuilder';

interface PageItem {
  id: string;
  name: string;
  slug: string;
  type: NavNodeKind;
  parentId?: string;
  inMenu: boolean;
  script: string;
}

interface NavigationArchitectureInteractiveWidgetProps {
  plan: SitePlan;
  setPlan: (plan: SitePlan) => void;
  onInputChange: (chapterId: number, sectionKey: string, text: string) => void;
  largeTextMode?: boolean;
  isLocked?: boolean;
}

export const NavigationArchitectureInteractiveWidget: React.FC<NavigationArchitectureInteractiveWidgetProps> = ({
  plan,
  setPlan,
  onInputChange,
  largeTextMode = false,
  isLocked = false,
}) => {
  const { pick } = useLanguage();

  const defaultPages: PageItem[] = useMemo(
    () => [
      {
        id: 'p1',
        name: pick({ ko: '메인 관리 대시보드', en: 'Main Admin Dashboard', ja: 'メイン管理ダッシュボード', id: 'Dasbor Admin Utama' }),
        slug: '/',
        type: 'page',
        inMenu: true,
        script: pick({
          ko: '실시간 리소스 현황 조회, 키워드 검색, 주요 상태 지표 요약',
          en: 'Live resource status, keyword search, and key state KPI summary',
          ja: 'リアルタイムリソース状況照会、キーワード検索、主要指標サマリー',
          id: 'Status sumber daya langsung, pencarian kata kunci, dan ringkasan KPI',
        }),
      },
      {
        id: 'p2',
        name: pick({ ko: '신규 리소스 등록 모달', en: 'New Resource Modal', ja: '新規リソース登録モーダル', id: 'Modal Tambah Sumber Daya' }),
        slug: '/new',
        type: 'modal',
        parentId: 'p1',
        inMenu: false,
        script: pick({
          ko: '빠른 신규 레코드 생성 폼 (제목, 분류, 담당자, 상태)',
          en: 'Quick record creation form (title, category, assignee, status)',
          ja: 'クイック新規レコード作成フォーム (件名、分類、担当者、状態)',
          id: 'Formulir pembuatan entri cepat (judul, kategori, penanggung jawab, status)',
        }),
      },
      {
        id: 'p3',
        name: pick({ ko: '상세 정보 및 편집 드로어', en: 'Detail & Edit Drawer', ja: '詳細情報・編集ドロワー', id: 'Laci Detail & Edit' }),
        slug: '/detail',
        type: 'drawer',
        parentId: 'p1',
        inMenu: false,
        script: pick({
          ko: '상세 속성 및 변경 이력 타임라인, 상태 전이 제어',
          en: 'Detailed attributes, change history timeline, and state transition control',
          ja: '詳細属性、変更履歴タイムライン、状態遷移制御',
          id: 'Atribut detail, lini masa riwayat perubahan, dan kontrol transisi status',
        }),
      },
    ],
    [pick]
  );

  const suggestedPages = useMemo(
    () => [
      {
        name: pick({ ko: '데이터 분석 대시보드', en: 'Analytics Dashboard', ja: 'データ分析ダッシュボード', id: 'Dasbor Analitik' }),
        slug: '/analytics',
        type: 'page' as const,
        inMenu: true,
        script: pick({
          ko: '핵심 지표, 실시간 통계 및 시각화 리포트',
          en: 'Core KPIs, real-time statistics, and visual reports',
          ja: '主要指標、リアルタイム統計、可視化レポート',
          id: 'KPI utama, statistik real-time, dan laporan visual',
        }),
      },
      {
        name: pick({ ko: '리소스 관리 테이블', en: 'Resource Table', ja: 'リソース管理テーブル', id: 'Tabel Sumber Daya' }),
        slug: '/resources',
        type: 'page' as const,
        inMenu: true,
        script: pick({
          ko: '전체 데이터 그리드, 다중 필터 및 일괄 처리',
          en: 'Full data grid, multi-filters, and batch actions',
          ja: '全データグリッド、複数フィルター、一括処理',
          id: 'Grid data lengkap, multi-filter, dan aksi massal',
        }),
      },
      {
        name: pick({ ko: '리소스 상세 설정 모달', en: 'Resource Config Modal', ja: 'リソース設定モーダル', id: 'Modal Konfigurasi' }),
        slug: '/resources/settings',
        type: 'modal' as const,
        inMenu: false,
        script: pick({
          ko: '리소스 권한, 연동 규칙 및 세부 옵션 설정',
          en: 'Resource permissions, rules, and configuration modal',
          ja: '権限、連携ルール、詳細設定モーダル',
          id: 'Modal izin sumber daya, aturan, dan konfigurasi',
        }),
      },
    ],
    [pick]
  );

  const rawPageStructure = plan.navigation?.pageStructure;
  const rawMenus = plan.navigation?.menus || [];

  const hydrateFromPlan = (): PageItem[] => {
    if (rawPageStructure && rawPageStructure.length > 0) {
      const resolved = resolveNavigationPages(rawPageStructure, rawMenus);
      return resolved.map((r) => ({
        id: r.id,
        name: r.name,
        slug: r.slug,
        type: r.nodeType,
        parentId: r.parentId,
        inMenu: r.inMenu,
        script: r.script,
      }));
    }
    return defaultPages;
  };

  const planNavSignature = JSON.stringify({
    pages: (rawPageStructure || []).map((p) => [p.id, p.name, p.slug, p.route, p.depth, p.parentId, p.nodeType, p.inMenu, p.script]),
    menus: rawMenus,
  });

  const [pages, setPages] = useState<PageItem[]>(hydrateFromPlan);

  useEffect(() => {
    setPages(hydrateFromPlan());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planNavSignature]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editSlug, setEditSlug] = useState('');
  const [editType, setEditType] = useState<NavNodeKind>('page');
  const [editParentId, setEditParentId] = useState<string>('');
  const [editInMenu, setEditInMenu] = useState<boolean>(true);
  const [editScript, setEditScript] = useState('');

  const [navPattern, setNavPattern] = useState<'modal_flow' | 'sidebar_flow' | 'tab_flow'>('modal_flow');
  const [activeMenuSlug, setActiveMenuSlug] = useState<string>('/');
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const buildBranchMap = useMemo(() => {
    const rawList = pages.map((p, idx) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      route: p.slug,
      nodeType: p.type,
      parentId: p.parentId,
      inMenu: p.inMenu,
      depth: p.parentId ? 2 : p.type === 'page' ? (p.slug === '/' ? 0 : 1) : 2,
      script: p.script,
      purpose: p.script,
      idx,
    }));
    const tree = buildNavigationBranchTree(rawList, rawMenus);
    const resolved = resolveNavigationPages(rawList, rawMenus);
    const parentNameMap = new Map<string, string>();
    const byId = new Map(resolved.map((r) => [r.id, r]));
    resolved.forEach((r) => {
      if (r.parentId && byId.has(r.parentId)) {
        parentNameMap.set(r.id, byId.get(r.parentId)!.name);
      }
    });
    const menuItems = resolveMainMenuItems(rawList, rawMenus);
    return { tree, resolved, parentNameMap, menuItems };
  }, [pages, rawMenus]);

  useEffect(() => {
    if (buildBranchMap.menuItems.length > 0 && !buildBranchMap.menuItems.some((m) => m.slug === activeMenuSlug)) {
      setActiveMenuSlug(buildBranchMap.menuItems[0].slug);
    }
  }, [buildBranchMap.menuItems, activeMenuSlug]);

  const syncChanges = (
    updatedPages: PageItem[],
    pattern: 'modal_flow' | 'sidebar_flow' | 'tab_flow',
    explicitMenuOrder?: string[]
  ) => {
    if (isLocked) return;
    setPages(updatedPages);

    const patternText =
      pattern === 'modal_flow'
        ? pick({ ko: '모달 기반 팝업 워크플로우', en: 'Modal-based popup workflow', ja: 'モーダルベースのポップアップワークフロー', id: 'Alur kerja popup berbasis modal' })
        : pattern === 'sidebar_flow'
        ? pick({ ko: '사이드바 + 상세 드로어 복합 레이아웃', en: 'Sidebar + detail drawer composite layout', ja: 'サイドバー + 詳細ドロワー複合レイアウト', id: 'Tata letak gabungan sidebar + laci detail' })
        : pick({ ko: '상단 탭 바 이동 내비게이션', en: 'Top tab bar navigation', ja: '上部タブバー移動ナビゲーション', id: 'Navigasi bilah tab atas' });

    const rawMapped = updatedPages.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      depth: p.parentId ? 2 : p.type === 'page' ? 1 : 2,
      parentId: p.parentId,
      nodeType: p.type,
      inMenu: p.inMenu,
      script: p.script,
      route: p.slug,
      purpose: p.script,
    }));

    const branchResolved = resolveNavigationPages(rawMapped, explicitMenuOrder ?? rawMenus);
    const parentLookup = new Map(branchResolved.map((r) => [r.id, r]));

    // Derive final menu list respecting explicitMenuOrder if provided, otherwise existing menu order + new inMenu pages
    const prevOrder = explicitMenuOrder ?? rawMenus;
    const activeMenuPages = updatedPages.filter((p) => p.inMenu);
    const activeNamesSet = new Set(activeMenuPages.map((p) => p.name));
    const orderedMenuNames: string[] = [];
    prevOrder.forEach((name) => {
      if (activeNamesSet.has(name) && !orderedMenuNames.includes(name)) {
        orderedMenuNames.push(name);
      }
    });
    activeMenuPages.forEach((p) => {
      if (!orderedMenuNames.includes(p.name)) {
        orderedMenuNames.push(p.name);
      }
    });

    const pageListSummary = branchResolved
      .map((p, idx) => {
        const parentInfo = p.parentId && parentLookup.has(p.parentId) ? ` ↳ ${parentLookup.get(p.parentId)!.name}` : '';
        const menuBadge = p.inMenu ? ' [MAIN MENU]' : '';
        return `${idx + 1}. [${p.nodeType.toUpperCase()}] ${p.name} (${p.slug})${parentInfo}${menuBadge}\n   - ${p.script}`;
      })
      .join('\n\n');

    onInputChange(6, 'pages_structure', pageListSummary);
    onInputChange(
      6,
      'nav_hierarchy',
      pick({
        ko: `내비게이션 패턴: ${patternText}\n메인 메뉴(${orderedMenuNames.length}): ${orderedMenuNames.join(' · ') || '없음'}\n총 ${updatedPages.length}개 화면 노드 연결`,
        en: `Navigation Pattern: ${patternText}\nMain Menu (${orderedMenuNames.length}): ${orderedMenuNames.join(' · ') || 'None'}\n${updatedPages.length} linked screen nodes`,
      })
    );

    setPlan({
      ...plan,
      navigation: {
        ...plan.navigation,
        pageStructure: branchResolved.map((r) => ({
          id: r.id,
          name: r.name,
          slug: r.slug,
          depth: r.depth,
          parentId: r.parentId,
          nodeType: r.nodeType,
          inMenu: r.inMenu,
          script: r.script,
          route: r.slug,
          purpose: r.script,
        })),
        menus: orderedMenuNames,
      },
    });
  };

  const handleStartEdit = (p: PageItem) => {
    if (isLocked) return;
    setEditingId(p.id);
    setEditName(p.name);
    setEditSlug(p.slug);
    setEditType(p.type);
    setEditParentId(p.parentId || '');
    setEditInMenu(p.inMenu);
    setEditScript(p.script);
  };

  const handleSaveEdit = (id: string) => {
    if (isLocked) return;
    const normalizedSlug = normalizeNavSlug(editSlug, undefined, 0);
    const updated = pages.map((p) => {
      if (p.id === id) {
        return {
          ...p,
          name: editName.trim() || p.name,
          slug: normalizedSlug,
          type: editType,
          parentId: editParentId && editParentId !== id ? editParentId : undefined,
          inMenu: editInMenu,
          script: editScript.trim() || p.script,
        };
      }
      return p;
    });

    setEditingId(null);
    syncChanges(updated, navPattern);
  };

  const handleDeletePage = (id: string) => {
    if (isLocked) return;
    if (pages.length <= 1) {
      setNoticeMessage(
        pick({
          ko: '최소 1개 이상의 메인 화면이 필요합니다.',
          en: 'At least 1 main screen is required.',
          ja: '少なくとも1つ以上のメイン画面が必要です。',
          id: 'Minimal harus ada 1 layar utama.',
        })
      );
      setTimeout(() => setNoticeMessage(null), 2500);
      return;
    }
    // Detach parent references pointing to deleted node
    const updated = pages
      .filter((p) => p.id !== id)
      .map((p) => (p.parentId === id ? { ...p, parentId: undefined } : p));
    syncChanges(updated, navPattern);
  };

  const handleAddPage = (
    suggested?: { name: string; slug: string; type: NavNodeKind; inMenu?: boolean; script: string },
    parentNode?: PageItem
  ) => {
    if (isLocked) return;
    const baseId = `p_${Date.now()}`;
    const childPrefix = parentNode
      ? parentNode.slug === '/'
        ? ''
        : parentNode.slug
      : '';
    const newPage: PageItem = suggested
      ? {
          id: baseId,
          name: suggested.name,
          slug: normalizeNavSlug(suggested.slug),
          type: suggested.type,
          parentId: parentNode?.id,
          inMenu: suggested.inMenu ?? suggested.type === 'page',
          script: suggested.script,
        }
      : parentNode
      ? {
          id: baseId,
          name: pick({ ko: `${parentNode.name} 하위 화면`, en: `${parentNode.name} Sub-view` }),
          slug: normalizeNavSlug(`${childPrefix}/sub-${pages.length + 1}`),
          type: 'drawer',
          parentId: parentNode.id,
          inMenu: false,
          script: pick({ ko: `${parentNode.name}에서 분기되는 상세·액션 화면`, en: `Detail sub-view branched from ${parentNode.name}` }),
        }
      : {
          id: baseId,
          name: pick({ ko: `새 화면 ${pages.length + 1}`, en: `New Screen ${pages.length + 1}`, ja: `新規画面 ${pages.length + 1}`, id: `Layar Baru ${pages.length + 1}` }),
          slug: `/screen-${pages.length + 1}`,
          type: 'page',
          inMenu: true,
          script: pick({ ko: '신규 기능 화면', en: 'New functional screen', ja: '新規機能画面', id: 'Layar fitur baru' }),
        };

    const updated = [...pages, newPage];
    syncChanges(updated, navPattern);
  };

  const handleToggleInMenu = (pageId: string) => {
    if (isLocked) return;
    const updated = pages.map((p) => (p.id === pageId ? { ...p, inMenu: !p.inMenu } : p));
    syncChanges(updated, navPattern);
  };

  const handleMoveMenuItem = (label: string, dir: -1 | 1) => {
    if (isLocked) return;
    const currentOrder = buildBranchMap.menuItems.map((m) => m.label);
    const idx = currentOrder.indexOf(label);
    if (idx === -1) return;
    const target = idx + dir;
    if (target < 0 || target >= currentOrder.length) return;
    const copy = [...currentOrder];
    const [removed] = copy.splice(idx, 1);
    copy.splice(target, 0, removed);
    syncChanges(pages, navPattern, copy);
  };

  const handlePatternChange = (pattern: 'modal_flow' | 'sidebar_flow' | 'tab_flow') => {
    if (isLocked) return;
    setNavPattern(pattern);
    syncChanges(pages, pattern);
  };

  const getTypeLabel = (type: NavNodeKind) => {
    switch (type) {
      case 'page':
        return <span className="text-[12px] font-mono font-bold text-[var(--theme-ink-secondary)]">PAGE</span>;
      case 'modal':
        return <span className="text-[12px] font-mono font-bold text-[var(--theme-ink-strong)]">MODAL</span>;
      case 'drawer':
        return <span className="text-[12px] font-mono font-bold text-[var(--theme-ink-strong)]">DRAWER</span>;
    }
  };

  // Find nodes branched under the currently selected main menu preview item
  const activeMenuPage = pages.find((p) => p.slug === activeMenuSlug) || pages[0];
  const activeMenuChildren = activeMenuPage
    ? buildBranchMap.resolved.filter((r) => r.parentId === activeMenuPage.id)
    : [];

  const renderBranchTreeNode = (node: NavigationTreeNode, level = 0): React.ReactNode => {
    const matchedPage = pages.find((p) => p.id === node.id);
    return (
      <div key={node.id} className="space-y-2">
        <div
          className={`flex flex-wrap items-center justify-between gap-2 p-3 border transition-colors ${
            level === 0
              ? 'bg-[var(--theme-canvas)] border-[var(--theme-ink-strong)]'
              : 'bg-[var(--theme-canvas)] border-[var(--theme-border-hairline)] hover:border-[var(--theme-border-strong)]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {level > 0 && <CornerDownRight size={13} className="text-[var(--theme-ink-muted)] shrink-0" />}
            <span className="px-1.5 py-0.5 border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] font-mono text-[10px] font-bold text-[var(--theme-ink-secondary)]">
              L{level + 1} · {node.nodeType.toUpperCase()}
            </span>
            <span className="text-sm font-extrabold text-[var(--theme-ink-strong)] truncate">{node.name}</span>
            <span className="px-2 py-0.5 bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] font-mono text-xs font-bold text-[var(--theme-ink-primary)]">
              {node.slug}
            </span>
            {node.inMenu && (
              <span className="px-1.5 py-0.5 bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] text-[10px] font-mono font-bold">
                MENU
              </span>
            )}
          </div>

          {!isLocked && matchedPage && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleAddPage(undefined, matchedPage)}
                className="px-2 py-1 border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] hover:border-[var(--theme-ink-strong)] text-[11px] font-bold text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] cursor-pointer inline-flex items-center gap-1"
                title={pick({ ko: '이 페이지 하위에 분기 추가', en: 'Add child branch under this page' })}
              >
                <GitBranch size={11} />
                <span>{pick({ ko: '+ 분기', en: '+ Branch' })}</span>
              </button>
              <button
                type="button"
                onClick={() => handleStartEdit(matchedPage)}
                className="p-1 border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] hover:border-[var(--theme-ink-strong)] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] cursor-pointer"
                title={pick({ ko: '노드 편집', en: 'Edit node' })}
              >
                <Edit3 size={12} />
              </button>
            </div>
          )}
        </div>

        {node.children.length > 0 && (
          <div className="ml-5 sm:ml-7 pl-4 border-l-2 border-[var(--theme-border-strong)] space-y-2">
            {node.children.map((child) => renderBranchTreeNode(child, level + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-10 text-[var(--theme-ink-primary)] font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[var(--theme-ink-strong)]">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex items-baseline gap-3.5 flex-wrap">
            <span className="text-[16px] sm:text-[18px] font-extrabold tabular-nums text-[var(--theme-ink-secondary)] tracking-[0.08em] shrink-0">
              03
            </span>
            <h2
              className={`font-extrabold text-[var(--theme-ink-strong)] tracking-[-0.02em] leading-snug ${
                largeTextMode ? 'text-[26px] sm:text-[30px]' : 'text-[22px] sm:text-[26px]'
              }`}
            >
              {pick({
                ko: '화면 구조 · 슬러그 · 내비게이션 아키텍처',
                en: 'Screen Structure, Slugs & Navigation Architecture',
                ja: '画面構成・スラッグ・ナビゲーション設計',
                id: 'Struktur Layar, Slug & Arsitektur Navigasi',
              })}
            </h2>
            <span className="text-[15px] font-bold text-[var(--theme-ink-secondary)] tabular-nums">
              {pick({
                ko: `${pages.length}개 화면 · 메뉴 ${buildBranchMap.menuItems.length}개`,
                en: `${pages.length} screens · ${buildBranchMap.menuItems.length} menus`,
              })}
            </span>
          </div>
          <p className={`text-[var(--theme-ink-secondary)] pl-9 ${largeTextMode ? 'text-[17px]' : 'text-[15px]'}`}>
            {pick({
              ko: '페이지 구성과 URL 슬러그를 부여하면 메인 메뉴 실시간 구성과 하위 페이지 노드 분기 트리가 즉시 동기화됩니다.',
              en: 'Assign screen types and URL slugs to automatically update the live main menu bar and hierarchical page branching tree.',
            })}
          </p>
        </div>

        {!isLocked && (
          <button
            type="button"
            onClick={() => handleAddPage()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-none bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] text-[var(--theme-btn-text)] text-[16px] font-bold transition-colors cursor-pointer self-start shrink-0 whitespace-nowrap"
          >
            <Plus size={16} />
            <span>{pick({ ko: '화면 추가', en: 'Add Screen', ja: '画面を追加', id: 'Tambah Layar' })}</span>
          </button>
        )}
      </div>

      {isLocked && (
        <div className="px-4 py-3 border border-[var(--theme-border-strong)] bg-[var(--theme-stage)] text-xs font-bold text-[var(--theme-ink-secondary)] flex items-center gap-2">
          <Lock size={14} />
          <span>
            {pick({
              ko: 'Chapter 6이 Spec Lock 상태입니다. 잠금을 해제하면 페이지 구성 및 슬러그를 편집할 수 있습니다.',
              en: 'Chapter 6 is locked via Spec Lock. Unlock to modify screens and routes.',
            })}
          </span>
        </div>
      )}

      {noticeMessage && (
        <div className="px-5 py-3.5 rounded-none bg-[var(--theme-danger-bg)] border border-[var(--theme-danger)] text-[var(--theme-danger)] text-[16px] font-bold">
          {noticeMessage}
        </div>
      )}

      {/* A. Interactive Page Cards List */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3
            className={`font-extrabold text-[var(--theme-ink-strong)] tracking-[-0.015em] leading-snug flex items-center gap-2.5 ${
              largeTextMode ? 'text-[20px] sm:text-[22px]' : 'text-[18px] sm:text-[20px]'
            }`}
          >
            <Layers size={18} className="shrink-0" />
            <span className="font-mono text-[var(--theme-ink-secondary)]">A.</span>
            <span>
              {pick({
                ko: '화면 · 슬러그 · 상위 분기 설정 (Information Architecture)',
                en: 'Screens, Slugs & Parent Branching (IA)',
              })}
            </span>
          </h3>
          <span className="text-[14px] text-[var(--theme-ink-muted)]">
            {pick({
              ko: '하위 경로(/parent/child) 또는 상위 분기 선택 시 트리 자동 연결',
              en: 'Nested slugs or parent selection automatically links node branches',
            })}
          </span>
        </div>

        <div className="space-y-4">
          {pages.map((p, idx) => {
            const isEditing = editingId === p.id;
            const resolvedParentName = buildBranchMap.parentNameMap.get(p.id);
            return (
              <div
                key={p.id}
                className={`p-5 sm:p-6 rounded-none border transition-colors ${
                  isEditing
                    ? 'bg-[var(--theme-canvas)] border-2 border-[var(--theme-ink-strong)]'
                    : 'bg-[var(--theme-stage)] border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)]'
                }`}
              >
                {isEditing ? (
                  // Edit Mode
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-1 space-y-1.5">
                        <span className="text-[14px] font-bold text-[var(--theme-ink-strong)] block">
                          {pick({ ko: '화면 명칭', en: 'Screen Name', ja: '画面名', id: 'Nama Layar' })}
                        </span>
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] rounded-none px-3.5 py-2.5 text-[15px] text-[var(--theme-ink-strong)] outline-none transition-colors"
                          placeholder={pick({ ko: '예: 메인 관리 대시보드', en: 'e.g., Main Admin Dashboard' })}
                        />
                      </div>
                      <div className="sm:col-span-1 space-y-1.5">
                        <span className="text-[14px] font-bold text-[var(--theme-ink-strong)] block">
                          {pick({ ko: '경로 (URL Slug)', en: 'Route (URL Slug)', ja: 'パス (URL Slug)', id: 'Rute (URL Slug)' })}
                        </span>
                        <input
                          type="text"
                          value={editSlug}
                          onChange={(e) => setEditSlug(e.target.value)}
                          className="w-full bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] rounded-none px-3.5 py-2.5 text-[15px] font-mono text-[var(--theme-ink-strong)] outline-none transition-colors"
                          placeholder="/bookings/new"
                        />
                      </div>
                      <div className="sm:col-span-1 space-y-1.5">
                        <span className="text-[14px] font-bold text-[var(--theme-ink-strong)] block">
                          {pick({ ko: '화면 유형', en: 'Screen Type', ja: '画面タイプ', id: 'Tipe Layar' })}
                        </span>
                        <select
                          value={editType}
                          onChange={(e) => setEditType(e.target.value as NavNodeKind)}
                          className="w-full bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] rounded-none px-3.5 py-2.5 text-[15px] text-[var(--theme-ink-strong)] outline-none transition-colors cursor-pointer"
                        >
                          <option value="page">{pick({ ko: '단일 페이지 (Page)', en: 'Full Page (Page)' })}</option>
                          <option value="modal">{pick({ ko: '팝업 모달 (Modal)', en: 'Popup Modal (Modal)' })}</option>
                          <option value="drawer">{pick({ ko: '사이드 서랍 (Drawer)', en: 'Side Drawer (Drawer)' })}</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <span className="text-[14px] font-bold text-[var(--theme-ink-strong)] block">
                          {pick({ ko: '상위 페이지 노드 분기', en: 'Parent Page Branch' })}
                        </span>
                        <select
                          value={editParentId}
                          onChange={(e) => setEditParentId(e.target.value)}
                          className="w-full bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] rounded-none px-3.5 py-2.5 text-[14px] text-[var(--theme-ink-strong)] outline-none cursor-pointer"
                        >
                          <option value="">
                            {pick({ ko: '최상위 (슬러그 경로 기준 자동 추론)', en: 'Top Level (or auto-infer by slug)' })}
                          </option>
                          {pages
                            .filter((cand) => cand.id !== p.id)
                            .map((cand) => (
                              <option key={cand.id} value={cand.id}>
                                {cand.name} ({cand.slug})
                              </option>
                            ))}
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <span className="text-[14px] font-bold text-[var(--theme-ink-strong)] block">
                          {pick({ ko: '메인 메뉴 노출 여부', en: 'Show in Main Menu' })}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditInMenu(!editInMenu)}
                          className={`w-full px-3.5 py-2.5 border text-sm font-bold text-left flex items-center justify-between cursor-pointer transition-colors ${
                            editInMenu
                              ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border-[var(--theme-ink-strong)]'
                              : 'bg-[var(--theme-canvas)] text-[var(--theme-ink-secondary)] border-[var(--theme-border-hairline)]'
                          }`}
                        >
                          <span>
                            {editInMenu
                              ? pick({ ko: '메인 메뉴 바에 노출됨 (ON)', en: 'Visible in Main Menu (ON)' })
                              : pick({ ko: '상세/내부 진입 전용 (OFF)', en: 'Hidden from Main Menu (OFF)' })}
                          </span>
                          <Menu size={15} />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-[14px] font-bold text-[var(--theme-ink-strong)] block">
                        {pick({ ko: '핵심 기능 및 역할 요약', en: 'Core Function & Role Summary' })}
                      </span>
                      <input
                        type="text"
                        value={editScript}
                        onChange={(e) => setEditScript(e.target.value)}
                        className="w-full bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] rounded-none px-3.5 py-2.5 text-[15px] text-[var(--theme-ink-strong)] outline-none transition-colors"
                        placeholder={pick({
                          ko: '이 화면에서 수행할 작업이나 기능 요약',
                          en: 'Tasks or actions performed on this screen',
                        })}
                      />
                    </div>

                    <div className="flex items-center justify-end gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-5 py-2 rounded-none border border-[var(--theme-border-hairline)] text-[14px] font-bold text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:border-[var(--theme-ink-strong)] cursor-pointer bg-[var(--theme-canvas)]"
                      >
                        {pick({ ko: '취소', en: 'Cancel' })}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(p.id)}
                        className="px-5 py-2 rounded-none bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] text-[14px] font-bold hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] cursor-pointer transition-colors"
                      >
                        {pick({ ko: '수정 저장', en: 'Save Changes' })}
                      </button>
                    </div>
                  </div>
                ) : (
                  // View Mode
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold tabular-nums text-[15px] text-[var(--theme-ink-secondary)]">
                          0{idx + 1}.
                        </span>
                        <span className="font-extrabold text-[17px] sm:text-[18px] text-[var(--theme-ink-strong)]">
                          {p.name}
                        </span>
                        <span className="px-2 py-0.5 bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] font-mono text-[13px] text-[var(--theme-ink-primary)] font-bold">
                          {p.slug}
                        </span>
                        {getTypeLabel(p.type)}
                        {resolvedParentName && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] text-[11px] font-bold text-[var(--theme-ink-secondary)]">
                            <CornerDownRight size={11} />
                            <span>{resolvedParentName} 하위</span>
                          </span>
                        )}
                      </div>
                      <p className="text-[15px] text-[var(--theme-ink-secondary)] leading-[1.6]">
                        {p.script}
                      </p>
                    </div>

                    {!isLocked && (
                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleToggleInMenu(p.id)}
                          className={`px-2.5 h-9 border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                            p.inMenu
                              ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border-[var(--theme-ink-strong)]'
                              : 'bg-[var(--theme-canvas)] text-[var(--theme-ink-muted)] border-[var(--theme-border-hairline)] hover:text-[var(--theme-ink-strong)]'
                          }`}
                          title={pick({ ko: '메인 메뉴 포함/제외 전환', en: 'Toggle main menu visibility' })}
                        >
                          <Menu size={12} />
                          <span>{p.inMenu ? '메뉴 ON' : '메뉴 OFF'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddPage(undefined, p)}
                          className="px-2.5 h-9 border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:border-[var(--theme-ink-strong)] text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                          title={pick({ ko: '이 화면 하위로 새 분기 노드 추가', en: 'Add child branch node' })}
                        >
                          <GitBranch size={12} />
                          <span>+분기</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartEdit(p)}
                          className="inline-flex items-center justify-center h-9 w-9 rounded-none border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:border-[var(--theme-ink-strong)] transition-colors cursor-pointer"
                          title={pick({ ko: '화면 정보 수정', en: 'Edit screen' })}
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePage(p.id)}
                          className="inline-flex items-center justify-center h-9 w-9 rounded-none border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-hover-text)] hover:bg-[var(--theme-hover-bg)] hover:border-[var(--theme-hover-bg)] transition-colors cursor-pointer"
                          title={pick({ ko: '화면 삭제', en: 'Delete screen' })}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Quick Add Suggested Pages */}
        {!isLocked && (
          <div className="pt-2 flex flex-wrap items-center gap-2.5">
            <span className="text-[15px] font-bold text-[var(--theme-ink-strong)]">
              {pick({ ko: '추천 화면:', en: 'Suggested:' })}
            </span>
            {suggestedPages.map((s, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleAddPage(s)}
                className="px-3.5 py-1.5 rounded-none bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] hover:bg-[var(--theme-active-bg)] text-[14px] text-[var(--theme-ink-primary)] hover:text-[var(--theme-active-text)] hover:border-[var(--theme-ink-strong)] transition-colors cursor-pointer flex items-center gap-1.5 font-bold"
              >
                <span>+</span>
                <span>{s.name}</span>
                <span className="font-mono text-xs opacity-70">{s.slug}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* B. Navigation Flow & Pattern Selection */}
      <div className="space-y-4 pt-6 border-t border-[var(--theme-border-hairline)]">
        <h3
          className={`font-extrabold text-[var(--theme-ink-strong)] tracking-[-0.015em] leading-snug flex items-center gap-2.5 ${
            largeTextMode ? 'text-[20px] sm:text-[22px]' : 'text-[18px] sm:text-[20px]'
          }`}
        >
          <MoveRight size={18} className="shrink-0" />
          <span className="font-mono text-[var(--theme-ink-secondary)]">B.</span>
          <span>
            {pick({
              ko: '화면 간 이동 및 인터랙션 방식',
              en: 'Screen Navigation & Interaction Pattern',
            })}
          </span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(
            [
              {
                id: 'modal_flow',
                title: pick({ ko: '모달 기반 팝업 워크플로우', en: 'Modal Popup Workflow' }),
                desc: pick({
                  ko: '상단 헤더 메뉴 + 현재 뷰 위 모달 오버레이 등록/확인',
                  en: 'Top header bar + fast modal overlays without context loss',
                }),
              },
              {
                id: 'sidebar_flow',
                title: pick({ ko: '사이드바 + 상세 드로어', en: 'Sidebar + Detail Drawer' }),
                desc: pick({
                  ko: '좌측 사이드 메뉴 ➔ 중앙 뷰 ➔ 우측 슬라이드 서랍',
                  en: 'Left sidebar menu ➔ main view ➔ right slide-over drawer',
                }),
              },
              {
                id: 'tab_flow',
                title: pick({ ko: '상단 탭 바 이동', en: 'Top Tab Navigation' }),
                desc: pick({
                  ko: '상단 탭 메뉴로 주요 페이지 상태를 빠르게 전환',
                  en: 'Switch quickly between primary pages via top tabs',
                }),
              },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={isLocked}
              onClick={() => handlePatternChange(opt.id)}
              aria-pressed={navPattern === opt.id}
              className={`p-4 rounded-none text-left transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                navPattern === opt.id
                  ? 'bg-[var(--theme-canvas)] border-2 border-[var(--theme-ink-strong)]'
                  : 'bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)]'
              }`}
            >
              <div className="space-y-1 min-w-0 flex-1">
                <div className="text-[15px] font-extrabold text-[var(--theme-ink-strong)] leading-snug">
                  {opt.title}
                </div>
                <p className="text-[13px] text-[var(--theme-ink-secondary)] leading-relaxed">{opt.desc}</p>
              </div>
              <div className="shrink-0 pt-0.5">
                {navPattern === opt.id ? (
                  <span className="w-5 h-5 rounded-none bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] flex items-center justify-center">
                    <Check size={12} strokeWidth={3} />
                  </span>
                ) : (
                  <span className="w-5 h-5 rounded-none border border-[var(--theme-border-strong)] bg-[var(--theme-canvas)] block" />
                )}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* C. Real-Time Main Menu Configuration + Page Node Branching Tree */}
      <div className="space-y-6 pt-6 border-t border-[var(--theme-border-hairline)]">
        {/* C-1. Real-Time Main Menu Preview & Order Bar */}
        <div className="p-5 bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--theme-border-hairline)] pb-3">
            <h3
              className={`font-extrabold text-[var(--theme-ink-strong)] tracking-[-0.015em] flex items-center gap-2.5 ${
                largeTextMode ? 'text-[19px]' : 'text-[17px]'
              }`}
            >
              <Menu size={17} className="shrink-0" />
              <span className="font-mono text-[var(--theme-ink-secondary)]">C-1.</span>
              <span>{pick({ ko: '메인 메뉴 실시간 구성', en: 'Live Main Menu Configuration' })}</span>
            </h3>
            <span className="font-mono text-xs text-[var(--theme-ink-secondary)]">
              navigation.menus ({buildBranchMap.menuItems.length})
            </span>
          </div>

          {buildBranchMap.menuItems.length === 0 ? (
            <p className="text-xs text-[var(--theme-ink-muted)] py-2">
              {pick({
                ko: '메인 메뉴에 노출된 화면이 없습니다. 위 화면 카드에서 [메뉴 ON]을 켜면 실시간 메뉴 바가 구성됩니다.',
                en: 'No pages are currently enabled in the main menu. Toggle Menu ON on any screen above.',
              })}
            </p>
          ) : (
            <div className="space-y-3">
              {/* Interactive Navigation Shell Preview */}
              <div
                className={`border border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] ${
                  navPattern === 'sidebar_flow' ? 'grid grid-cols-1 sm:grid-cols-12' : ''
                }`}
              >
                {navPattern === 'sidebar_flow' ? (
                  <>
                    <div className="sm:col-span-4 border-b sm:border-b-0 sm:border-r border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] p-3 space-y-1.5">
                      <div className="text-[11px] font-mono font-bold text-[var(--theme-ink-muted)] pb-1 border-b border-[var(--theme-border-hairline)]">
                        SIDEBAR MENU
                      </div>
                      {buildBranchMap.menuItems.map((m) => {
                        const isActive = m.slug === activeMenuSlug;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setActiveMenuSlug(m.slug)}
                            className={`w-full px-2.5 py-1.5 text-left text-xs font-bold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                              isActive
                                ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                                : 'text-[var(--theme-ink-primary)] hover:bg-[var(--theme-canvas)]'
                            }`}
                          >
                            <span className="truncate">{m.label}</span>
                            <span className="font-mono text-[10px] opacity-75 shrink-0">{m.slug}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="sm:col-span-8 p-4 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-extrabold text-[var(--theme-ink-strong)]">
                          {activeMenuPage?.name || '/'}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--theme-ink-secondary)]">
                          {activeMenuPage?.slug}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--theme-ink-secondary)]">
                        {activeMenuChildren.length > 0
                          ? pick({
                              ko: `연결된 하위 분기 노드 ${activeMenuChildren.length}개: ${activeMenuChildren.map((c) => `${c.name}(${c.slug})`).join(', ')}`,
                              en: `${activeMenuChildren.length} branched child views: ${activeMenuChildren.map((c) => `${c.name}(${c.slug})`).join(', ')}`,
                            })
                          : pick({
                              ko: '이 메뉴에 연결된 하위 분기 노드가 없습니다. [+ 분기]로 모달이나 드로어를 연결하세요.',
                              en: 'No child branches attached yet. Use +Branch to connect modals or sub-views.',
                            })}
                      </p>
                    </div>
                  </>
                ) : (
                  <div className="p-3 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--theme-border-hairline)] pb-2.5">
                      <span className="text-xs font-extrabold text-[var(--theme-ink-strong)] tracking-tight">
                        {plan.metadata?.projectName || 'APP'}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {buildBranchMap.menuItems.map((m) => {
                          const isActive = m.slug === activeMenuSlug;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setActiveMenuSlug(m.slug)}
                              className={`px-2.5 py-1 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                                isActive
                                  ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                                  : 'bg-[var(--theme-stage)] text-[var(--theme-ink-primary)] hover:border-[var(--theme-ink-strong)] border border-[var(--theme-border-hairline)]'
                              }`}
                            >
                              <span>{m.label}</span>
                              <span className="font-mono text-[10px] opacity-75">{m.slug}</span>
                              {m.childCount > 0 && (
                                <span className="font-mono text-[10px] opacity-80">+{m.childCount}</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="text-xs text-[var(--theme-ink-secondary)] flex flex-wrap items-center justify-between gap-2">
                      <span>
                        선택된 메뉴: <strong className="text-[var(--theme-ink-strong)]">{activeMenuPage?.name}</strong> (
                        <code className="font-mono">{activeMenuPage?.slug}</code>)
                      </span>
                      {activeMenuChildren.length > 0 && (
                        <span className="font-mono text-[11px]">
                          하위 분기: {activeMenuChildren.map((c) => `${c.name} [${c.slug}]`).join(' · ')}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Menu Order Chips */}
              {!isLocked && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold text-[var(--theme-ink-secondary)]">
                    {pick({ ko: '메뉴 순서 조정:', en: 'Menu Order:' })}
                  </span>
                  {buildBranchMap.menuItems.map((m, idx) => (
                    <div
                      key={`order_${m.id}`}
                      className="inline-flex items-center gap-1 px-2 py-1 border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-xs font-bold"
                    >
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveMenuItem(m.label, -1)}
                        className="p-0.5 text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] disabled:opacity-25 cursor-pointer"
                        title="앞으로"
                      >
                        <ArrowLeft size={11} />
                      </button>
                      <span>{m.label}</span>
                      <button
                        type="button"
                        disabled={idx === buildBranchMap.menuItems.length - 1}
                        onClick={() => handleMoveMenuItem(m.label, 1)}
                        className="p-0.5 text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] disabled:opacity-25 cursor-pointer"
                        title="뒤로"
                      >
                        <ArrowRight size={11} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* C-2. Real-Time Page Node Branching Tree */}
        <div className="p-5 sm:p-6 bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] rounded-none space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--theme-border-hairline)] pb-3">
            <h3
              className={`font-extrabold text-[var(--theme-ink-strong)] tracking-[-0.015em] leading-snug flex items-center gap-2.5 ${
                largeTextMode ? 'text-[19px]' : 'text-[17px]'
              }`}
            >
              <GitBranch size={17} className="shrink-0" />
              <span className="font-mono text-[var(--theme-ink-secondary)]">C-2.</span>
              <span>
                {pick({
                  ko: '페이지 노드 분기 실시간 트리',
                  en: 'Live Page Node Branching Tree',
                })}
              </span>
            </h3>
            <span className="font-mono text-xs text-[var(--theme-ink-secondary)]">
              {pick({
                ko: '04_SPEC.md · D3 트리 실시간 동기화',
                en: 'Synced to 04_SPEC.md & D3 Tree',
              })}
            </span>
          </div>

          <div className="space-y-3">
            {buildBranchMap.tree.map((rootNode) => renderBranchTreeNode(rootNode, 0))}
          </div>
        </div>
      </div>
    </div>
  );
};
