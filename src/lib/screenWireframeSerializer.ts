import {
  DesignConfig,
  LandingSectionSpec,
  LandingWireframeConfig,
  MobileWidgetKind,
  SitePlan,
  WireframeSectionRole,
  WireframeSlotKind,
} from '../types';

export interface ResolvedMobileWelcomeConfig {
  welcomeHeadline: string;
  welcomeSubtext: string;
  primaryActionLabel: string;
  widgetCount: number;
  columns: 1 | 2 | 3;
  rows: number;
  showNotifications: boolean;
  showUserProfile: boolean;
  bottomNav: boolean;
  showMenuDrawer: boolean;
  widgetNames: string[];
  widgetTypes: MobileWidgetKind[];
  bottomTabItems: { label: string; icon: string }[];
}

export interface ScreenPresetDefinition {
  id: string;
  label: string;
  description: string;
  landingConfig: LandingWireframeConfig;
  mobileConfig: ResolvedMobileWelcomeConfig;
}

export const DEFAULT_BOTTOM_TABS: { label: string; icon: string }[] = [
  { label: '홈', icon: 'home' },
  { label: '탐색', icon: 'search' },
  { label: '일정', icon: 'calendar' },
  { label: '내 정보', icon: 'user' },
];

export const SCREEN_LAYOUT_PRESETS: ScreenPresetDefinition[] = [
  {
    id: 'saas_workspace',
    label: 'SaaS · 업무 웹/앱',
    description: '가치 제안 히어로, 핵심 기능 3단, 지표 증명, 전환 CTA + 모바일 요약 대시보드',
    landingConfig: {
      heroHeadline: '복잡한 팀 워크플로우를 한 화면에서 정리하세요',
      heroSubheadline: '실시간 상태 추적, 자동 알림, 팀 권한 관리를 별도 설치 없이 바로 시작합니다.',
      primaryCtaLabel: '무료로 워크스페이스 시작',
      heroStyle: 'split',
      sections: [
        {
          id: 'sec_saas_1',
          title: '핵심 업무 자동화 기능',
          role: 'features',
          columns: 3,
          slots: ['text', 'text', 'text'],
        },
        {
          id: 'sec_saas_2',
          title: '실시간 운영 지표 & 제품 화면',
          role: 'metrics',
          columns: 2,
          slots: ['metrics', 'image'],
        },
        {
          id: 'sec_saas_3',
          title: '도입 문의 및 빠른 시작',
          role: 'cta',
          columns: 1,
          slots: ['cta'],
        },
      ],
    },
    mobileConfig: {
      welcomeHeadline: '오늘의 핵심 업무 요약',
      welcomeSubtext: '진행 중인 작업과 팀 알림을 바로 확인하세요.',
      primaryActionLabel: '새 작업 등록',
      widgetCount: 4,
      columns: 2,
      rows: 2,
      showNotifications: true,
      showUserProfile: true,
      bottomNav: true,
      showMenuDrawer: true,
      widgetNames: ['오늘 마감 작업', '승인 대기', '팀 진행률', '최근 활동 피드'],
      widgetTypes: ['kpi', 'kpi', 'chart', 'feed'],
      bottomTabItems: [
        { label: '홈', icon: 'home' },
        { label: '작업', icon: 'calendar' },
        { label: '알림', icon: 'bell' },
        { label: '설정', icon: 'settings' },
      ],
    },
  },
  {
    id: 'booking_service',
    label: '예약 · 일정 플랫폼',
    description: '즉시 예약 히어로, 서비스 카드, 시간대/후기 섹션 + 모바일 예약 현황 홈',
    landingConfig: {
      heroHeadline: '원하는 시간에 3클릭으로 바로 예약하세요',
      heroSubheadline: '실시간 잔여 슬롯 확인부터 예약 확정 알림까지 한 번에 연결됩니다.',
      primaryCtaLabel: '예약 가능 시간 보기',
      heroStyle: 'split',
      sections: [
        {
          id: 'sec_book_1',
          title: '이용 단계 안내',
          role: 'features',
          columns: 3,
          slots: ['text', 'text', 'text'],
        },
        {
          id: 'sec_book_2',
          title: '인기 프로그램 & 예약 현황',
          role: 'feed',
          columns: 2,
          slots: ['image', 'list'],
        },
        {
          id: 'sec_book_3',
          title: '지금 바로 일정 잡기',
          role: 'cta',
          columns: 1,
          slots: ['cta'],
        },
      ],
    },
    mobileConfig: {
      welcomeHeadline: '다음 예약 일정을 확인하세요',
      welcomeSubtext: '다가오는 방문과 빠른 재예약을 한눈에 볼 수 있습니다.',
      primaryActionLabel: '새 예약 잡기',
      widgetCount: 4,
      columns: 2,
      rows: 2,
      showNotifications: true,
      showUserProfile: true,
      bottomNav: true,
      showMenuDrawer: false,
      widgetNames: ['다가오는 예약', '이용권 잔여', '추천 시간대', '방문 이력'],
      widgetTypes: ['kpi', 'kpi', 'action', 'feed'],
      bottomTabItems: [
        { label: '홈', icon: 'home' },
        { label: '예약', icon: 'calendar' },
        { label: '저장', icon: 'bookmark' },
        { label: '마이', icon: 'user' },
      ],
    },
  },
  {
    id: 'commerce_store',
    label: '커머스 · 스토어프론트',
    description: '시즌 히어로 배너, 베스트 상품 4단 그리드, 브랜드 스토리 + 모바일 쇼핑 홈',
    landingConfig: {
      heroHeadline: '일상의 기준을 높이는 큐레이션 컬렉션',
      heroSubheadline: '검증된 소재와 투명한 제작 과정을 담은 신제품을 만나보세요.',
      primaryCtaLabel: '신제품 컬렉션 보기',
      heroStyle: 'editorial',
      sections: [
        {
          id: 'sec_com_1',
          title: '추천 큐레이션 상품',
          role: 'features',
          columns: 4,
          slots: ['image', 'image', 'image', 'image'],
        },
        {
          id: 'sec_com_2',
          title: '브랜드 스토리 & 품질 기준',
          role: 'metrics',
          columns: 2,
          slots: ['image', 'text'],
        },
      ],
    },
    mobileConfig: {
      welcomeHeadline: '오늘의 추천 큐레이션',
      welcomeSubtext: '관심 카테고리와 주문 배송 현황을 확인하세요.',
      primaryActionLabel: '특가 상품 둘러보기',
      widgetCount: 4,
      columns: 2,
      rows: 2,
      showNotifications: true,
      showUserProfile: false,
      bottomNav: true,
      showMenuDrawer: true,
      widgetNames: ['신상품 쇼케이스', '주문/배송 현황', '찜한 아이템', '멤버십 혜택'],
      widgetTypes: ['action', 'kpi', 'feed', 'kpi'],
      bottomTabItems: [
        { label: '스토어', icon: 'home' },
        { label: '검색', icon: 'search' },
        { label: '장바구니', icon: 'cart' },
        { label: '마이', icon: 'user' },
      ],
    },
  },
  {
    id: 'mobile_tracker',
    label: '모바일 트래커 · 커뮤니티',
    description: '중앙 집중형 소개 + 모바일 1열 피드/지표 위젯 및 하단 4탭 구조',
    landingConfig: {
      heroHeadline: '매일의 기록이 눈에 보이는 변화로 이어집니다',
      heroSubheadline: '30초 체크인과 주간 리포트로 꾸준한 루틴을 완성하세요.',
      primaryCtaLabel: '앱으로 오늘 기록 시작',
      heroStyle: 'centered',
      sections: [
        {
          id: 'sec_mob_1',
          title: '주간 달성 리포트 & 통계',
          role: 'metrics',
          columns: 2,
          slots: ['metrics', 'image'],
        },
        {
          id: 'sec_mob_2',
          title: '커뮤니티 피드 & 챌린지',
          role: 'feed',
          columns: 3,
          slots: ['list', 'list', 'list'],
        },
      ],
    },
    mobileConfig: {
      welcomeHeadline: '오늘의 목표 달성 현황',
      welcomeSubtext: '연속 기록 7일차 · 지금 바로 오늘의 체크인을 남겨보세요.',
      primaryActionLabel: '오늘 기록 추가하기',
      widgetCount: 4,
      columns: 2,
      rows: 2,
      showNotifications: true,
      showUserProfile: true,
      bottomNav: true,
      showMenuDrawer: false,
      widgetNames: ['오늘 목표 달성률', '연속 기록 일수', '주간 추이 그래프', '최근 기록 타임라인'],
      widgetTypes: ['kpi', 'kpi', 'chart', 'feed'],
      bottomTabItems: [
        { label: '투데이', icon: 'home' },
        { label: '통계', icon: 'chart' },
        { label: '피드', icon: 'search' },
        { label: '프로필', icon: 'user' },
      ],
    },
  },
];

export function clampColumns(val: number): 1 | 2 | 3 | 4 {
  if (val <= 1) return 1;
  if (val === 2) return 2;
  if (val === 3) return 3;
  return 4;
}

export function resizeSlots(existing: WireframeSlotKind[], columns: 1 | 2 | 3 | 4): WireframeSlotKind[] {
  const out: WireframeSlotKind[] = [];
  for (let i = 0; i < columns; i++) {
    out.push(existing[i] || 'text');
  }
  return out;
}

export function resolveLandingWireframeConfig(
  design?: DesignConfig,
  projectName?: string
): LandingWireframeConfig {
  const existing = design?.landingConfig;
  if (existing && (existing.heroHeadline || existing.sections.length > 0)) {
    return {
      heroHeadline: existing.heroHeadline || `${projectName || '우리 서비스'}의 핵심 경험을 한곳에서`,
      heroSubheadline: existing.heroSubheadline || '사용자가 첫 화면에서 가치와 주요 동선을 즉시 이해하도록 구성합니다.',
      primaryCtaLabel: existing.primaryCtaLabel || '지금 시작하기',
      heroStyle: existing.heroStyle || 'split',
      sections: existing.sections.map((sec, idx) => {
        const cols = clampColumns(sec.columns);
        return {
          ...sec,
          id: sec.id || `sec_${idx + 1}`,
          title: sec.title || `섹션 ${idx + 1}`,
          role: sec.role || 'features',
          columns: cols,
          slots: resizeSlots(sec.slots || [], cols),
        };
      }),
    };
  }

  // Hydrate from legacy sectionTitles / sectionColumns / sectionContentTypes if present
  const titles = Array.isArray(design?.sectionTitles) ? design.sectionTitles : [];
  const columns = Array.isArray(design?.sectionColumns) ? design.sectionColumns : [];
  const contentTypes = Array.isArray(design?.sectionContentTypes) ? design.sectionContentTypes : [];

  const hydratedSections: LandingSectionSpec[] = titles.map((title, idx) => {
    const colCount = clampColumns(Number(columns[idx]) || 2);
    const rawRow = Array.isArray(contentTypes[idx]) ? contentTypes[idx] : [];
    const slots: WireframeSlotKind[] = Array.from({ length: colCount }, (_, slotIdx) =>
      rawRow[slotIdx] === 'image' ? 'image' : 'text'
    );
    const lower = title.toLowerCase();
    const role: WireframeSectionRole =
      lower.includes('지표') || lower.includes('통계') || lower.includes('현황')
        ? 'metrics'
        : lower.includes('문의') || lower.includes('시작') || lower.includes('cta')
        ? 'cta'
        : lower.includes('피드') || lower.includes('목록') || lower.includes('상품')
        ? 'feed'
        : 'features';

    return {
      id: `legacy_sec_${idx + 1}`,
      title: title || `섹션 ${idx + 1}`,
      role,
      columns: colCount,
      slots,
    };
  });

  return {
    heroHeadline: projectName
      ? `${projectName} — 첫 화면에서 가치를 바로 전달하세요`
      : '첫 화면에서 핵심 가치와 다음 행동을 명확히 제시하세요',
    heroSubheadline: '사용자 목적에 맞는 화면 섹션과 컬럼 구성을 아래에서 직접 설계할 수 있습니다.',
    primaryCtaLabel: '서비스 시작하기',
    heroStyle: 'split',
    sections: hydratedSections,
  };
}

export function resolveMobileWelcomeConfig(
  design?: DesignConfig,
  projectName?: string
): ResolvedMobileWelcomeConfig {
  const mc = design?.mobileConfig;
  const colsNum = Number(mc?.columns) || 2;
  const columns: 1 | 2 | 3 = colsNum <= 1 ? 1 : colsNum >= 3 ? 3 : 2;
  const widgetCount = Math.max(1, Math.min(8, Number(mc?.widgetCount) || 4));

  const rawNames = Array.isArray(mc?.widgetNames) ? mc.widgetNames : [];
  const widgetNames = Array.from({ length: widgetCount }, (_, idx) => {
    const candidate = (rawNames[idx] || '').trim();
    return candidate && !/^Widget \d+$/i.test(candidate) ? candidate : `핵심 위젯 ${idx + 1}`;
  });

  const rawTypes = Array.isArray(mc?.widgetTypes) ? mc.widgetTypes : [];
  const defaultTypeCycle: MobileWidgetKind[] = ['kpi', 'kpi', 'action', 'feed', 'chart', 'kpi', 'action', 'feed'];
  const widgetTypes = Array.from({ length: widgetCount }, (_, idx) => rawTypes[idx] || defaultTypeCycle[idx % defaultTypeCycle.length]);

  const bottomTabItems =
    Array.isArray(mc?.bottomTabItems) && mc.bottomTabItems.length > 0
      ? mc.bottomTabItems.slice(0, 5)
      : DEFAULT_BOTTOM_TABS;

  return {
    welcomeHeadline: mc?.welcomeHeadline || (projectName ? `${projectName} 홈` : '환영합니다! 오늘의 현황'),
    welcomeSubtext: mc?.welcomeSubtext || '주요 작업과 최근 업데이트를 한눈에 확인하세요.',
    primaryActionLabel: mc?.primaryActionLabel || '빠른 시작하기',
    widgetCount,
    columns,
    rows: Math.max(1, Math.ceil(widgetCount / columns)),
    showNotifications: mc?.showNotifications !== false,
    showUserProfile: mc?.showUserProfile !== false,
    bottomNav: mc?.bottomNav !== false,
    showMenuDrawer: mc?.showMenuDrawer !== false,
    widgetNames,
    widgetTypes,
    bottomTabItems,
  };
}

export function syncLandingToLegacyFields(landing: LandingWireframeConfig): Pick<
  DesignConfig,
  'sectionTitles' | 'sectionColumns' | 'sectionContentTypes' | 'landingConfig'
> {
  return {
    sectionTitles: landing.sections.map((s) => s.title),
    sectionColumns: landing.sections.map((s) => s.columns),
    sectionContentTypes: landing.sections.map((s) =>
      s.slots.map((slot) => (slot === 'image' ? 'image' : 'text'))
    ),
    landingConfig: landing,
  };
}

export function hasCustomScreenDesign(design?: DesignConfig): boolean {
  if (!design) return false;
  if (design.landingConfig && (design.landingConfig.sections.length > 0 || Boolean(design.landingConfig.heroHeadline))) {
    return true;
  }
  if (Array.isArray(design.sectionTitles) && design.sectionTitles.length > 0) {
    return true;
  }
  if (
    design.mobileConfig &&
    (Boolean(design.mobileConfig.welcomeHeadline) ||
      (Array.isArray(design.mobileConfig.bottomTabItems) && design.mobileConfig.bottomTabItems.length > 0) ||
      (Array.isArray(design.mobileConfig.widgetNames) &&
        design.mobileConfig.widgetNames.some((n) => Boolean(n && !/^Widget \d+$/i.test(n)))))
  ) {
    return true;
  }
  return false;
}

export function formatScreenWireframeSummaryLine(plan: SitePlan): string {
  const landing = resolveLandingWireframeConfig(plan.design, plan.metadata?.projectName);
  const mobile = resolveMobileWelcomeConfig(plan.design, plan.metadata?.projectName);

  const webPart =
    landing.sections.length > 0
      ? `웹 랜딩(${landing.heroStyle} 히어로 + ${landing.sections.map((s) => `${s.title}[${s.columns}단]`).join(', ')})`
      : `웹 히어로("${landing.heroHeadline}")`;

  const mobilePart = `모바일 웰컴(${mobile.columns}열·위젯 ${mobile.widgetCount}개${
    mobile.bottomNav ? ` + 하단 탭 ${mobile.bottomTabItems.map((t) => t.label).join('/')}` : ''
  })`;

  return `${webPart} / ${mobilePart}`;
}

export function formatScreenWireframeMarkdown(plan: SitePlan): string {
  if (!hasCustomScreenDesign(plan.design)) return '';
  const landing = resolveLandingWireframeConfig(plan.design, plan.metadata?.projectName);
  const mobile = resolveMobileWelcomeConfig(plan.design, plan.metadata?.projectName);

  const slotLabelMap: Record<WireframeSlotKind, string> = {
    text: '텍스트 카드',
    image: '이미지/미디어',
    metrics: '지표/KPI',
    list: '목록/피드',
    cta: '전환 CTA',
  };

  const lines: string[] = [];

  lines.push('### 웹 랜딩 · 첫 화면 와이어프레임 (Landing Page Wireframe)');
  lines.push(`- **히어로 레이아웃**: \`${landing.heroStyle}\``);
  lines.push(`- **메인 헤드라인**: ${landing.heroHeadline}`);
  if (landing.heroSubheadline) {
    lines.push(`- **보조 설명**: ${landing.heroSubheadline}`);
  }
  lines.push(`- **대표 행동 버튼 (Primary CTA)**: \`${landing.primaryCtaLabel}\``);

  if (landing.sections.length > 0) {
    lines.push('- **섹션 그리드 구성**:');
    landing.sections.forEach((sec, idx) => {
      const slotDesc = sec.slots.map((s) => slotLabelMap[s] || s).join(' | ');
      lines.push(`  ${idx + 1}. **${sec.title}** (${sec.columns}단 그리드 · 역할: \`${sec.role}\` · 슬롯: ${slotDesc})`);
    });
  }

  lines.push('');
  lines.push('### 모바일 웰컴 · 홈 화면 설계 (Mobile Welcome Screen)');
  lines.push(`- **웰컴 인사 문구**: ${mobile.welcomeHeadline} — ${mobile.welcomeSubtext}`);
  lines.push(`- **엄지 영역 주요 버튼 (Thumb CTA)**: \`${mobile.primaryActionLabel}\``);
  lines.push(
    `- **상단 앱바 구성**: 메뉴 서랍(${mobile.showMenuDrawer ? '표시' : '숨김'}) · 알림(${
      mobile.showNotifications ? '표시' : '숨김'
    }) · 프로필(${mobile.showUserProfile ? '표시' : '숨김'})`
  );
  lines.push(
    `- **위젯 그리드 (${mobile.columns}열 × ${mobile.widgetCount}개)**: ${mobile.widgetNames
      .slice(0, mobile.widgetCount)
      .map((name, i) => `${name}[${mobile.widgetTypes[i] || 'kpi'}]`)
      .join(', ')}`
  );
  lines.push(
    `- **하단 탭 네비게이션**: ${
      mobile.bottomNav
        ? mobile.bottomTabItems.map((t) => `${t.label}(${t.icon})`).join(' · ')
        : '미사용'
    }`
  );

  return lines.join('\n').trim();
}
