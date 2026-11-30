import { SitePlan, FormInputEntity } from '../types';
import { compileStandalonePrototypeHtml } from './prototypeCompiler';
import {
  serializeAllBusinessRulesToMarkdown,
  serializeBusinessRulesToTestAssertions,
  serializeSectionBusinessRulesToMarkdown,
  wrapImmutableConstraint,
  isChapterOrSectionLocked,
} from './businessRulesSerializer';
import { GOGUMA_CHAPTERS } from './chapterData';
import { generateExecutionPlaybook } from './executionPlaybook';
import { stripHtmlToPlainText, htmlToCleanMarkdown } from './documentAttachmentParser';
import {
  parseDataColumnsInput,
  translateColumnsToSchema,
  resolveMultiEntitySchemas,
  compileMultiEntityTypeScript,
  compileMultiEntitySqlDdl,
} from './schemaTranslator';
import { generateEnvSpec } from './envSpecGenerator';
import { formatBenchmarkMarkdownSummary } from './benchmarkAnalyzer';
import { formatScreenWireframeMarkdown } from './screenWireframeSerializer';
import { resolveMainMenuItems, resolveNavigationPages } from './navigationTreeBuilder';
import {
  parseScheduleToGroupedTasks,
  resolveRaciConfig,
  serializeRaciMatrixToMarkdown,
} from './roadmapScheduleSerializer';

export interface GogumaMarkdownBundle {
  executionPlaybookMd: string;   // 00_EXECUTION_PLAYBOOK.md
  proposalMd: string;            // docs/01_proposal.md
  roadmapMd: string;             // docs/02_roadmap.md
  designMd: string;              // docs/03_DESIGN.md
  specMd: string;                // docs/04_SPEC.md
  archConstitutionMd: string;    // docs/05_ARCH_CONSTITUTION.md
  dataSchemaMd: string;          // docs/06_DATA_SCHEMA.md
  securityMd: string;            // docs/07_SECURITY.md
  testChecklistMd: string;       // docs/08_TEST_CHECKLIST.md
  envSetupMd: string;            // docs/09_ENV_SETUP.md
  agentMd: string;               // docs/10_agent.md
  systemInstructionsMd: string;  // docs/11_system-instructions.md
  cursorrules: string;           // .cursorrules
  clinerules: string;            // .clinerules
  claudeMd: string;              // CLAUDE.md
  readmeMd: string;              // README.md
  envExample: string;            // .env.example
  prototypeHtml: string;         // prototype.html
}

export interface MarkdownDocInfo {
  id: string;
  docNumber: number;
  filename: string;
  relativePath: string;
  title: string;
  engTitle: string;
  description: string;
  content: string;
}

/**
 * Compiles a comprehensive 11-doc markdown blueprint bundle plus agent rules and prototype.
 * Pure function: deterministic, zero AI-drift, token-efficient, directly ingestible by Cursor / Claude Code.
 */
export function compileMarkdownBundle(
  plan: SitePlan,
  formInputs?: Record<string, FormInputEntity>,
  lockedChapters?: number[],
  cachedPrototypeHtml?: string
): GogumaMarkdownBundle {
  const isChapLocked = (chapterId: number): boolean => {
    if (lockedChapters?.includes(chapterId)) return true;
    const ch = GOGUMA_CHAPTERS.find(c => c.id === chapterId);
    if (!ch || !formInputs) return false;
    return ch.sections.some(s => Boolean(formInputs[`${chapterId}_${s.key}`]?.isLocked));
  };

  // Helper to extract raw input cleanly (HTML -> Markdown) with fallbacks and wrap locked sections
  const getRaw = (key: string, fallback: string = ''): string => {
    const val = htmlToCleanMarkdown(formInputs?.[key]?.userRawInput || '');
    const text = val || fallback;
    const [chStr, ...rest] = key.split('_');
    const chId = Number(chStr);
    const secKey = rest.join('_');
    if (text && !Number.isNaN(chId) && isChapterOrSectionLocked(chId, secKey, formInputs, lockedChapters)) {
      return wrapImmutableConstraint(text);
    }
    return text;
  };

  const projectName =
    stripHtmlToPlainText(plan.metadata?.projectName || '') ||
    stripHtmlToPlainText(formInputs?.['1_project_name']?.userRawInput || '') ||
    '모던 웹 서비스 기획서';
  const platform = plan.metadata?.platform === 'APP' ? 'APP' : 'WEB';
  const appProfile = plan.metadata?.appProfile;
  const appFormLabelMap: Record<string, string> = {
    web_responsive: 'Responsive Web Application (Web / SaaS)',
    web_pwa: 'Installable PWA (Progressive Web App)',
    mobile_hybrid: 'Cross-Platform Mobile App (iOS & Android)',
    mobile_native: 'Native Mobile App (Swift / Kotlin)',
    desktop_app: 'Desktop Application (macOS / Windows)',
    multi_platform: 'Unified Web + Mobile Platform',
  };
  const pwaLabelMap: Record<string, string> = {
    none: '미적용 (Standard Web / Store App)',
    installable: '기본 설치형 PWA (Web Manifest + Home Screen)',
    offline_first: '완전 오프라인 PWA (Service Worker + IndexedDB Sync)',
  };
  const resolvedAppForm = appProfile?.formType ? appFormLabelMap[appProfile.formType] || `${platform} Application` : `${platform} Application`;
  const resolvedPwa = appProfile?.pwaSupport ? pwaLabelMap[appProfile.pwaSupport] : '미적용';
  const resolvedTargets = appProfile?.targetDevices?.length ? appProfile.targetDevices.join(', ') : 'desktop, mobile';
  const themeColor = plan.design?.themeColor || '#2563EB';
  const accentColor = plan.design?.accentColor || '#38BDF8';
  const bodyTextColor = plan.design?.bodyTextColor || '#F0F3F6';
  const designAesthetic = plan.design?.aesthetic || 'Sumi Black & Sapphire Blue';
  const isPorcelainLight =
    designAesthetic.toLowerCase().includes('porcelain') ||
    bodyTextColor.toLowerCase() === '#0f172a' ||
    bodyTextColor.toLowerCase() === '#111111';
  const canvasHex = isPorcelainLight ? '#F8FAFC' : designAesthetic.toLowerCase().includes('obsidian') ? '#07080B' : designAesthetic.toLowerCase().includes('midnight') ? '#0E1217' : '#0B0C10';
  const surfaceHex = isPorcelainLight ? '#FFFFFF' : '#111318';
  const borderToken = isPorcelainLight ? '#E2E8F0' : 'rgba(255, 255, 255, 0.08)';
  const mutedTextHex = isPorcelainLight ? '#64748B' : '#94A3B8';

  // Ch 1 Inputs
  const projectNameRaw = getRaw('1_project_name', `${projectName} - 프로덕션 웹 애플리케이션 아키텍처 기획서`);
  const problemBackground = getRaw('1_problem_background', stripHtmlToPlainText(plan.metadata?.projectOverview?.purpose || '') || '고성능 반응형 웹 서비스 구축을 위한 요구사항을 명확히 정의하고, 엔지니어링 팀의 생산성을 극대화합니다.');
  const appPlatformSummary = getRaw(
    '1_app_platform',
    `- **애플리케이션 형태**: ${resolvedAppForm}\n- **핵심 플랫폼 축**: ${platform}\n- **PWA 지원 여부**: ${resolvedPwa}\n- **지원 타깃 기기**: ${resolvedTargets}`
  );
  const benchmarkFallbackMd =
    formatBenchmarkMarkdownSummary(plan.metadata?.projectOverview?.benchmarkData) ||
    stripHtmlToPlainText(plan.metadata?.projectOverview?.benchmarkAnalysis || '') ||
    (plan.metadata?.projectOverview?.benchmarkUrl
      ? `- **참고 벤치마크 URL**: ${plan.metadata.projectOverview.benchmarkUrl}`
      : '');
  const benchmarkReference = getRaw('1_benchmark_reference', benchmarkFallbackMd);

  // Ch 2 Inputs
  const targetPersona = getRaw('2_target_persona', stripHtmlToPlainText(plan.metadata?.projectOverview?.target || '') || '데스크톱 및 모바일 웹 환경에서 웹 서비스를 이용하는 실무 사용자와 관리자');
  const userProblems = getRaw('2_user_problems', '1. 복잡한 인터페이스로 인한 조작 비효율\n2. 느린 반응 속도 및 데이터 로딩 병목\n3. 체계적인 권한 제어 및 실시간 상태 동기화 부재');

  // Ch 3 Inputs
  const keyFeatures = getRaw('3_key_features', '1. SSO 및 토큰 기반 사용자 인증 / 권한 제어\n2. 실시간 대시보드 지표 모니터링 및 상태 시각화\n3. 대용량 데이터 그리드, 다중 조건 필터링 및 검색');
  const happyPath = getRaw('3_happy_path', '접속 ➔ 인증 로그인 ➔ 메인 대시보드 진입 ➔ 데이터 작업 수행 ➔ 실시간 상태 반영 및 결과 확인');

  // Ch 4 Inputs (Multi-Entity & Single-Entity Backward Compatibility)
  const rawCh4ColumnsText = formInputs?.['4_data_columns']?.userRawInput || '';
  const rawCols = parseDataColumnsInput(rawCh4ColumnsText);
  const dataColumns = rawCols.length > 0 ? rawCols : ['id', 'title', 'status', 'ownerId', 'createdAt'];
  const translatedFields = translateColumnsToSchema(dataColumns, {
    reservedCamelKeys: ['id', 'createdAt', 'updatedAt', 'status', 'metadata'],
    reservedSnakeKeys: ['id', 'created_at', 'updated_at', 'status', 'metadata'],
  });
  const resolvedEntities = resolveMultiEntitySchemas(plan, rawCh4ColumnsText, {
    reservedCamelKeys: ['id', 'createdAt', 'updatedAt', 'status', 'metadata'],
    reservedSnakeKeys: ['id', 'created_at', 'updated_at', 'status', 'metadata'],
  });
  const ch4StructuredRules = serializeSectionBusinessRulesToMarkdown(4, 'business_rules', formInputs, lockedChapters);
  const businessRulesProse = getRaw('4_business_rules', '');
  const businessRules = [
    businessRulesProse || (!ch4StructuredRules
      ? '1. 필수 식별 항목(ID, Title)은 공백 없이 필수 입력\n2. 상태 전이는 사전 정의된 파이프라인 순서에 따라 변경\n3. 권한에 따른 데이터 읽기/쓰기 접근 제어(RBAC) 적용'
      : ''),
    ch4StructuredRules ? `### Domain Rules & Constraints\n${ch4StructuredRules}` : '',
  ].filter(Boolean).join('\n\n');

  const allDomainRulesMd = serializeAllBusinessRulesToMarkdown(formInputs, lockedChapters);
  const domainRuleAssertionsMd = serializeBusinessRulesToTestAssertions(formInputs, lockedChapters);

  // Ch 5 Inputs
  const brandMood = getRaw('5_brand_mood', `${designAesthetic}: Canvas(${canvasHex}) + Primary(${themeColor}) + Accent(${accentColor})`);
  const uiTone = getRaw('5_ui_tone', '시스템 산세리프 및 모노스페이스 타이포그래피, 8px 그리드 시스템, 0ms 인터랙션 피드백');

  // Ch 6 Inputs
  const pagesList = (plan.navigation?.pageStructure && plan.navigation.pageStructure.length > 0)
    ? plan.navigation.pageStructure
    : [
        { id: 'p1', name: '워크스페이스 대시보드', slug: '/dashboard', script: '실시간 핵심 KPI 및 최근 시스템 현황' },
        { id: 'p2', name: '프로젝트 및 데이터 관리', slug: '/projects', script: '데이터 그리드 및 필터링 검색' },
        { id: 'p3', name: '설정 및 권한 제어', slug: '/settings', script: '계정 설정, 팀 권한 및 API 통합' },
      ];
  const resolvedNavPages = resolveNavigationPages(pagesList, plan.navigation?.menus || []);
  const liveMenus = resolveMainMenuItems(pagesList, plan.navigation?.menus || []);
  const parentLookup = new Map(resolvedNavPages.map((r) => [r.id, r]));
  const pagesSummaryRaw = [
    liveMenus.length > 0 ? `- **메인 메뉴(Main Menu)**: ${liveMenus.map((m) => `${m.label}(\`${m.slug}\`)`).join(' · ')}` : '',
    ...resolvedNavPages.map((p, i) => {
      const parentName = p.parentId && parentLookup.has(p.parentId) ? ` ↳ ${parentLookup.get(p.parentId)!.name}` : '';
      return `${i + 1}. **[${p.nodeType.toUpperCase()}] ${p.name}** (\`${p.slug}\`${parentName}): ${p.script || '주요 기능 화면'}`;
    }),
  ]
    .filter(Boolean)
    .join('\n');
  const pagesSummary = isChapLocked(6) ? wrapImmutableConstraint(pagesSummaryRaw) : pagesSummaryRaw;
  const navHierarchy = getRaw('6_nav_hierarchy', '글로벌 상단 바 ➔ 좌측 사이드바 내비게이션 ➔ 메인 컨텐츠 영역 ➔ 모달/드로어 상세 뷰');
  const wireframeSpecRaw = formatScreenWireframeMarkdown(plan);
  const wireframeSpec =
    wireframeSpecRaw && isChapLocked(6) ? wrapImmutableConstraint(wireframeSpecRaw) : wireframeSpecRaw;

  // Ch 7 Inputs & Dynamic Architecture Constitution Profile
  const customStackPlain = stripHtmlToPlainText(formInputs?.['7_stack_requirements']?.userRawInput || '');
  const formType = appProfile?.formType || (platform === 'APP' ? 'mobile_hybrid' : 'web_responsive');
  const pwaSupport = appProfile?.pwaSupport || 'none';
  const archProfile = resolveArchitectureProfile({
    formType,
    pwaSupport,
    resolvedAppForm,
    resolvedTargets,
    customStackPlain,
  });

  const stackRequirements = getRaw('7_stack_requirements', `${archProfile.uiStack}, ${archProfile.buildTool}, ${archProfile.stateArch}`);
  const dataSovereignty = getRaw('7_data_sovereignty', '전송 구간 TLS 암호화, 안전한 세션 토큰 보관, 불필요한 서드파티 텔레메트리 스크립트 차단');

  // Ch 8 Inputs (Big-Tech Product & Engineering Roadmap + Workstream Schedule + RACI)
  const milestonePhases = getRaw(
    '8_milestone_phases',
    `[M0: Discovery & RFC Lock] PRD·Tech RFC 승인, API/DB 스키마 동결, 디자인 토큰 확정 [1월 - 2월] {PM/Architect}
[M1: Core MVP / Alpha] 인증(SSO/RBAC), 핵심 P0 플로우, CI/CD·텔레메트리 구축 (사내 도그푸딩) [3월 - 5월] {FE/BE Lead}
[M2: Feature Complete / Closed Beta] 엣지 케이스, E2E·부하 테스트, OWASP·WCAG AA 감사, Crash-Free >= 99.5% [6월 - 7월] {QA/SecOps}
[M3: GA Launch & Canary Rollout] Feature Flag 점진 배포(1%→10%→50%→100%), 온콜 SLO 및 자동 롤백 가동 [8월 - 9월] {SRE/Release}
[M4: Post-Launch & P1/P2 Growth] 북극성 KPI A/B 실험, Core Web Vitals 최적화, P1/P2 기능 확장 [10월 - 12월] {Growth/Eng}`
  );
  const rawRolloutMarkdown = htmlToCleanMarkdown(formInputs?.['8_rollout_readiness']?.userRawInput || '');
  const rolloutReadiness = getRaw(
    '8_rollout_readiness',
    `## Scope Tiering (Now / Next / Later)
- P0 (Must-Ship Blocker): 핵심 인증/권한, 메인 CRUD 워크플로우, 무중단 데이터 동기화, 기본 에러 복구
- P1 (Fast-Follow): 고급 필터·내보내기, 실시간 알림 최적화, 다국어 확장
- P2 (Backlog): AI 자동 추천, 엔터프라이즈 웹훅 마켓플레이스

## Launch Readiness Review (Go / No-Go Exit Criteria)
- 성능 SLA: P95 API 응답 < 200ms, 웹 LCP < 1.8s, 앱 Crash-Free Rate >= 99.8%
- 품질·보안: P0/Sev-1 결함 0건, OWASP 보안 점검 및 RBAC 권한 우회 테스트 통과
- 카나리 롤백 트리거: 5xx 오류율 > 0.5% 또는 P99 지연 > 1,000ms 시 60초 내 Feature Flag Kill-Switch 작동`
  );

  const rawScheduleStr = (plan.metadata?.projectOverview?.schedule || '').trim();
  const groupedWorkstreams = parseScheduleToGroupedTasks(rawScheduleStr);
  const workstreamScheduleLines = Object.entries(groupedWorkstreams).flatMap(([area, tasks]) =>
    tasks.map(
      (t) => `- **${area}**: ${t.name} (\`${t.startMonth + 1}월 – ${t.endMonth + 1}월\`, 담당: ${t.owner})`
    )
  );
  const workstreamScheduleRaw =
    workstreamScheduleLines.length > 0 ? workstreamScheduleLines.join('\n') : '';
  const workstreamScheduleMd =
    workstreamScheduleRaw && isChapLocked(8)
      ? wrapImmutableConstraint(workstreamScheduleRaw)
      : workstreamScheduleRaw;

  const hasRaciInRollout = /##\s*RACI/i.test(rawRolloutMarkdown);
  const resolvedRaci = resolveRaciConfig(plan, formInputs?.['8_rollout_readiness']?.userRawInput || '');
  const serializedRaciRaw = !hasRaciInRollout ? serializeRaciMatrixToMarkdown(resolvedRaci) : '';
  const raciSectionMd =
    serializedRaciRaw && isChapLocked(8) ? wrapImmutableConstraint(serializedRaciRaw) : serializedRaciRaw;

  // Ch 9 Inputs (with fallback to legacy 8_verification_checklist key)
  const legacyVerificationRaw = htmlToCleanMarkdown(formInputs?.['8_verification_checklist']?.userRawInput || '');
  const verificationChecklist = getRaw(
    '9_verification_checklist',
    legacyVerificationRaw ||
      '1. 주요 기능 조작 및 실시간 데이터 갱신 정상 작동 확인\n2. 반응형 뷰포트(Desktop / Tablet / Mobile Web) 호환성 검증\n3. 브라우저 콘솔 에러 제로 및 Lighthouse 코어 웹 바이탈 최적화'
  );

  const now = new Date().toISOString();

  // --------------------------------------------------------------------------
  // 1. docs/01_proposal.md
  // --------------------------------------------------------------------------
  const proposalMd = `# ${projectName} - 웹 서비스 기획서 (01_proposal.md)

> **프로젝트 명칭**: ${projectName}  
> **타깃 플랫폼**: ${resolvedAppForm} (${platform})  
> **PWA 지원 여부**: ${resolvedPwa}  
> **아키텍처**: Modern Full-Stack Architecture  
> **작성 일시**: ${now}  

---

## 1. 프로젝트 배경 및 목적 (Scope & Background)
- **명칭 및 서비스 정의**: ${projectNameRaw}
- **개발 배경 및 해결 과제**:
${problemBackground}

### 애플리케이션 형태 및 배포 규격 (Platform & PWA)
${appPlatformSummary}

---

## 2. 타깃 사용자 및 런타임 환경 (Target Audience & Runtime)
- **주 사용자 환경**:
${targetPersona}

- **해결하고자 하는 사용자 결핍 (Key Pain Points)**:
${userProblems}

---

## 3. 핵심 가치 제안 (Value Proposition)
1. **정밀한 기술 규약**: 엔지니어링 팀과 AI 에이전트가 즉각 구현할 수 있는 명확한 화면 정의 및 데이터 스키마 제공.
2. **고성능 웹 아키텍처**: 불필요한 번들 오버헤드를 배제하고 즉각적인 반응성을 보장하는 모던 웹 구조.
3. **확장성 및 유지보수성**: 모듈형 컴포넌트 설계와 일관된 디자인 시스템 토큰 준수.${
    benchmarkReference
      ? `

---

## 4. 벤치마크 & 비교 서비스 차별화 전략 (Benchmark & Differentiation)
${benchmarkReference}`
      : ''
  }
`;

  // --------------------------------------------------------------------------
  // 2. docs/02_roadmap.md
  // --------------------------------------------------------------------------
  const roadmapMd = `# ${projectName} - 빅테크 표준 개발 로드맵 및 출시 게이트 (02_roadmap.md)

> **목적**: M0–M4 단계별 마일스톤, P0–P2 스코프 우선순위, Launch Readiness Review(Go/No-Go) 게이트 및 사용자 핵심 여정(Happy Path)을 통합 관리하는 엔지니어링 로드맵

---

## 1. 제품 및 엔지니어링 마일스톤 (M0–M4 Phased Timeline)
${milestonePhases}${
    workstreamScheduleMd
      ? `

### 영역별 개발 일정표 (Workstream Gantt Summary)
${workstreamScheduleMd}`
      : ''
  }

---

## 2. 스코프 우선순위 & 출시 준비 점검 게이트 (Scope & Launch Readiness Review)
${rolloutReadiness}${
    raciSectionMd
      ? `

${raciSectionMd}`
      : ''
  }

---

## 3. 사용자 성공 여정 (End-to-End User Flow)
사용자가 시스템에 접속하여 최종 목적을 달성할 때까지의 표준 인터랙션 플로우:
\`\`\`text
${happyPath}
\`\`\`

---

## 4. 엔지니어링 태스크 분해 (Engineering Workstreams)

### 📌 Milestone 1: 프로토타입 및 코어 UI 레이아웃
- **목표**: \`prototype.html\` 및 코어 레이아웃 기반의 시각적 컴포넌트 렌더링.
- **주요 작업**:
  - 디자인 토큰(${themeColor} / ${accentColor}) 및 고대비 타이포그래피 적용
  - 글로벌 네비게이션 및 반응형 그리드 뷰포트 구성
  - 핵심 화면 와이어프레임 1:1 렌더링

### 📌 Milestone 2: 상태 관리 및 비즈니스 로직 연동
- **목표**: 프론트엔드 상태 파이프라인 및 데이터 CRUD 연동.
- **주요 작업**:
  - 데이터 모델(${dataColumns.join(', ')}) 상태 인터페이스 구축
  - 신규 데이터 생성 모달 및 상태 전이 인터랙션 구현
  - 비동기 데이터 패칭 및 에러 핸들링

### 📌 Milestone 3: QA, 보안 감사, 카나리 롤아웃 및 배포
- **목표**: 실시간 인라인 필터링, LRR Go/No-Go 게이트 검증 및 프로덕션 카나리 배포.
- **주요 작업**:
  - 디바운스 검색 및 다중 조건 정렬 필터 최적화
  - RBAC 권한 분리 및 클라이언트 세션 무결성 검증
  - Feature Flag 카나리 롤아웃(1%→10%→50%→100%) 및 Lighthouse 코어 웹 바이탈 검증
`;

  // --------------------------------------------------------------------------
  // 3. docs/03_DESIGN.md
  // --------------------------------------------------------------------------
  const designMd = `# ${projectName} - 디자인 시스템 및 UI 가이드라인 (03_DESIGN.md)

> **디자인 원칙**: ${designAesthetic}, 고대비 타이포그래피, 8px 그리드 시스템, 1px 헤어라인 및 불필요한 장식 배제.

---

## 1. 컬러 팔레트 (Color Tokens - ${isPorcelainLight ? 'Porcelain Light Mode' : 'Quiet Luxury Dark Mode'})
- **캔버스 배경 (Canvas Background)**: \`${canvasHex}\`
- **서브 패널 및 카드 배경 (Surface / Card)**: \`${surfaceHex}\`
- **브랜드 주조색 (Primary Color)**: \`${themeColor}\`
- **보조 악센트 (Accent Color)**: \`${accentColor}\`
- **경계선 토큰 (Borders & Dividers)**: \`${borderToken}\`
- **주 텍스트 (Primary Text)**: \`${bodyTextColor}\`
- **보조 텍스트 (Muted Text)**: \`${mutedTextHex}\`

## 2. 타이포그래피 (Typography System)
- **헤딩 (Headings)**: \`DM Sans & SUIT Variable Bold/SemiBold\`, \`tracking-tight\`
- **본문 (Body Text)**: \`font-sans text-sm sm:text-base leading-relaxed\`
- **코드 및 기술 데이터 (Technical Data)**: \`JetBrains Mono / monospace\`, \`text-xs sm:text-sm\`
- **입력창 규격**: 불필요한 장식 테두리 대신 절제된 단색 보더(\`${borderToken}\`)와 즉각적인 포커스 피드백(\`${themeColor}\`)

## 3. 터치 및 인터랙션 규격 (Interaction Metrics)
- **레이아웃 모드**: \`${plan.design?.layout || 'standard'}\`
- **주요 액션 버튼**: \`h-10 px-5 text-sm font-semibold rounded-[2px]\` (\`${themeColor}\`)
- **모달 및 드로어**: \`backdrop-blur-md bg-[${surfaceHex}]/95 border border-[${borderToken}]\`
- **전환 애니메이션**: 과도한 바운스 효과 배제, 150ms 쾌속 페이드/슬라이드

## 4. 브랜드 무드 및 UI 톤앤매너 (Chapter 05 Spec)
- **브랜드 분위기**:
${brandMood}
- **UI 톤앤매너**:
${uiTone}

## 5. 안티-슬롭(Anti-Slop) 원칙
- 알록달록한 다색상 네온 그라데이션 금지
- 둥근 알약형(Pill) 버튼 남발 금지 (샤프한 직각/미세 라운드 2px 고수)
- 본질과 무관한 만화풍 일러스트 및 유치한 아이콘 장식 금지${
    wireframeSpec
      ? `

---

## 6. 첫 화면(랜딩 · 모바일 웰컴) 와이어프레임 설계
${wireframeSpec}`
      : ''
  }
`;

  // --------------------------------------------------------------------------
  // 4. docs/04_SPEC.md
  // --------------------------------------------------------------------------
  const specMd = `# ${projectName} - 시스템 기능 사양서 (04_SPEC.md)

> **시스템 아키텍처**: ${archProfile.systemArchSummary}

---

## 1. 정보구조 및 화면 목록 (Information Architecture)
${pagesSummary}

- **내비게이션 계층 및 라우트 구조**:
${navHierarchy}${wireframeSpec ? `\n\n${wireframeSpec}` : ''}

---

## 2. 필수 핵심 기능 명세 (Functional Requirements)
${keyFeatures}

---

## 3. 성능 및 반응성 SLA (Performance SLA)
1. **화면 전환 지연**: 50ms 미만 (즉각적인 내비게이션 응답)
2. **입력 반응 지연**: 16ms (60fps 유지)
3. **초기 로딩 속도**: 초기 진입 후 0.8초 이내 핵심 콘텐츠 표시
4. **지원 타깃 환경**: ${resolvedAppForm} (${resolvedTargets}) 기준 뷰포트 및 기기 호환

---

## 4. 프로토타입 시각 기준 (Prototype-as-Spec Protocol)
- 프로젝트 루트 디렉터리의 \`prototype.html\`은 화면 구조와 인터랙션의 시각적 기준점입니다.
- 개발팀과 AI 에이전트는 \`prototype.html\`에 정의된 화면 컴포넌트 계층, 화면 전환 구조를 ${archProfile.targetPlatformCode} 코드로 1:1 충실히 변환하여 구현합니다.${allDomainRulesMd ? `

---

## 5. 도메인 비즈니스 규칙 및 제약 사항 (Domain Rules & Constraints)
${allDomainRulesMd}` : ''}
`;

  // --------------------------------------------------------------------------
  // 5. docs/05_ARCH_CONSTITUTION.md
  // --------------------------------------------------------------------------
  const archConstitutionMd = `# ${projectName} - 시스템 아키텍처 헌법 (05_ARCH_CONSTITUTION.md)

> **원칙**: ${resolvedAppForm} 기반 프로덕션 코드베이스를 위한 불변의 기술 원칙

---

## 1. 기술 스택 규약 (Immutable Tech Stack)
- **애플리케이션 형태**: ${resolvedAppForm} (${platform})${customStackPlain ? `\n- **사용자 확정 스택 (Chapter 07)**: ${customStackPlain.replace(/\n+/g, ' · ')}` : ''}
- **UI 프레임워크**: ${archProfile.uiStack}
- **빌드 · 패키징 도구**: ${archProfile.buildTool}
- **아이콘 시스템**: ${archProfile.iconSystem}
- **상태 관리**: ${archProfile.stateArch}

---

## 2. 엄격한 엔지니어링 제약 조건 (Engineering Constraints)
1. **불필요한 무거운 의존성 추가 금지**:
   - 승인되지 않은 무거운 전역 상태 라이브러리 남발 금지 (${archProfile.stateArch} 우선).
   - ${archProfile.httpRule}.
2. **엄격한 타입 안전성**:
   - \`any\` 타입 사용 금지, 모든 엔터티와 API 응답에 대해 엄격한 인터페이스/스키마 정의.
3. **디자인 무결성**:
   - \`03_DESIGN.md\`의 **${designAesthetic}** 테마(\`${canvasHex}\` / \`${themeColor}\` / \`${accentColor}\`)와 고대비 규약을 준수할 것.
`;

  // --------------------------------------------------------------------------
  // 6. docs/06_DATA_SCHEMA.md
  // --------------------------------------------------------------------------
  const envSpec = generateEnvSpec(plan, formInputs);
  const hasMultiEntityModel = resolvedEntities.length > 0;
  const entityRelationLines = resolvedEntities.flatMap((ent) =>
    ent.relations.map(
      (rel) =>
        `- **${ent.name}** (\`${ent.tableName}\`) ➔ **${rel.targetEntityName}** (\`${rel.targetTableName}\`) · \`${rel.type}\` · FK: \`${rel.foreignKeySnake}\``
    )
  );
  const multiEntityOverviewMd = hasMultiEntityModel
    ? resolvedEntities
        .map(
          (ent, idx) =>
            `### ${idx + 1}. \`${ent.name}\` (테이블: \`${ent.tableName}\`)${ent.description ? ` — ${ent.description}` : ''}
- **컬럼**: ${ent.fields.length > 0 ? ent.fields.map((f) => `${f.label}(\`${f.camelCase}\`)`).join(', ') : '(미정의)'}${
              ent.relations.length > 0
                ? `\n- **연결 관계**: ${ent.relations.map((r) => `${r.type} → ${r.targetEntityName}(\`${r.foreignKeySnake}\`)`).join(', ')}`
                : ''
            }`
        )
        .join('\n\n')
    : `\`\`\`text
${dataColumns.join(', ')}
\`\`\``;

  const isLocalFirstArch =
    formType === 'desktop_app' ||
    pwaSupport === 'offline_first' ||
    customStackPlain.toLowerCase().includes('indexeddb');

  const multiTsCode = hasMultiEntityModel
    ? compileMultiEntityTypeScript(resolvedEntities, {
        projectName,
        formType,
        pwaSupport,
        stackSummary: archProfile.uiStack,
        securitySummary: dataSovereignty.split('\n')[0] || 'RBAC + TLS',
        isLocalFirst: isLocalFirstArch,
      })
    : `export type EntityStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED' | 'SUSPENDED';

export interface MainResourceEntity {
  id: string;               // 고유 식별자 (UUIDv4)
  createdAt: string;        // 생성 일시 (ISO 8601)
  updatedAt: string;        // 수정 일시 (ISO 8601)
  status: EntityStatus;     // 상태
  
  // 도메인 리소스 필드
${translatedFields.map(f => `  ${f.camelCase}${f.isRequired ? '' : '?'}: ${f.tsType}; // ${f.label} (${f.snakeCase})`).join('\n')}
  
  metadata?: Record<string, unknown>; // 확장 메타데이터
}`;

  const multiSqlCode = hasMultiEntityModel
    ? compileMultiEntitySqlDdl(resolvedEntities, {
        projectName,
        formType,
        stackSummary: archProfile.uiStack,
        securitySummary: dataSovereignty.split('\n')[0] || 'RBAC + TLS',
        isLocalFirst: isLocalFirstArch,
      })
    : '';

  const dataSchemaMd = `# ${projectName} - 데이터 모델 및 API 스키마 (06_DATA_SCHEMA.md)

> **목적**: 서비스 엔터티 모델, 엔터티 간 관계(${resolvedEntities.length || 1}개 모델), TypeScript/Zod 및 SQL DDL 규약

---

## 1. 데이터 엔터티 및 관계 정의
${multiEntityOverviewMd}${
    entityRelationLines.length > 0
      ? `\n\n### 엔터티 간 외래키(FK) 관계 요약\n${entityRelationLines.join('\n')}`
      : ''
  }

---

## 2. TypeScript / Zod 인터페이스 정의
\`\`\`typescript
${multiTsCode.trim()}
\`\`\`${
    multiSqlCode
      ? `

---

## 3. SQL DDL 및 관계형 제약 조건
\`\`\`sql
${multiSqlCode.trim()}
\`\`\``
      : ''
  }

---

## ${multiSqlCode ? '4' : '3'}. 비즈니스 로직 및 유효성 검증 규칙
${businessRules}${allDomainRulesMd && !ch4StructuredRules ? `

### 전 챕터 도메인 제약 사항 (Cross-Chapter Constraints)
${allDomainRulesMd}` : ''}
`;

  // --------------------------------------------------------------------------
  // 7. docs/07_SECURITY.md
  // --------------------------------------------------------------------------
  const securityMd = `# ${projectName} - 웹 보안 및 규정 준수 (07_SECURITY.md)

> **원칙**: 엔터프라이즈 데이터 보호 및 전송/저장 보안 규약 준수

---

## 1. 보안 핵심 원칙
1. **Zero Trust & 통신 암호화**: 모든 네트워크 통신은 TLS 1.3 이상 암호화 채널을 사용합니다.
2. **세션 및 토큰 보안**: 인증 토큰은 보안 스토리지에 보관하며 XSS 및 CSRF 취약점을 방지합니다.
3. **입력값 위생화**: 모든 사용자 입력에 대해 엄격한 살균(Sanitization) 및 스키마 검증을 적용합니다.

---

## 2. 보안 가드레일 (Security Guardrails)
1. **XSS 방지**: \`dangerouslySetInnerHTML\`의 무분별한 사용을 엄격히 금지합니다.
2. **의존성 무결성**: 정기적인 취약점 스캔을 통해 안전한 패키지만 유지합니다.

## 3. 데이터 주권 및 기술 스택 요구사항 (Chapter 07 Spec)
- **아키텍처 & 기술 스택**:
${stackRequirements}
- **데이터 주권 & 보안**:
${dataSovereignty}
`;

  // --------------------------------------------------------------------------
  // 8. docs/08_TEST_CHECKLIST.md
  // --------------------------------------------------------------------------
  const testChecklistMd = `# ${projectName} - 개발 검수 및 인수 테스트 기준 (08_TEST_CHECKLIST.md)

> **목적**: 개발 완료 후 시스템의 정상 동작을 검증하기 위한 QA 인수 기준

---

## ✅ 필수 검수 체크리스트
${verificationChecklist}

---

## 🧪 기능별 세부 검증 시나리오
1. **인증 및 세션 검증**:
   - 로그인 / 로그아웃 플로우 및 보호된 라우트 접근 제어 검증.
2. **데이터 CRUD 검증**:
   - 신규 데이터 생성, 조회, 수정, 삭제 시 0ms 즉각 UI 반영 검증.
3. **검색 및 필터링 속도**:
   - 키워드 입력 시 16ms 이내 빠른 인라인 필터링 검증.
4. **반응형 뷰포트 레이아웃**:
   - 모바일, 태블릿, 데스크톱 화면에서 레이아웃 깨짐 현상 제로 확인.${domainRuleAssertionsMd ? `

---

## 🔒 도메인 규칙 인수 검증 (Domain Rules Verification)
${domainRuleAssertionsMd}` : ''}
`;

  // --------------------------------------------------------------------------
  // 9. docs/09_ENV_SETUP.md
  // --------------------------------------------------------------------------
  const envSetupMd = `# ${projectName} - 개발 환경 세팅 & 배포 가이드 (09_ENV_SETUP.md)

> **목적**: 프로젝트 클론 후 로컬 개발 서버 구동, 외부 연동 환경변수(.env) 구성 및 배포 가이드

---

## 1. 빠른 프로토타입 실행
- 폴더 내 \`prototype.html\`을 브라우저에서 직접 열어 인터랙션을 확인합니다.

---

## 2. 로컬 개발 환경 구동
\`\`\`bash
# 1. 의존성 설치
npm install

# 2. 환경변수 파일 복사 및 실제 키 입력 (.env는 절대 Git 커밋 금지)
cp .env.example .env

# 3. 로컬 개발 서버 구동 (포트 3000)
npm run dev

# 4. 프로덕션 빌드 검증
npm run build
\`\`\`

---

${envSpec.envSetupMarkdownSection}
`;

  // --------------------------------------------------------------------------
  // 10. docs/10_agent.md
  // --------------------------------------------------------------------------
  const agentMd = `# ${projectName} - AI 개발 에이전트 지침 (10_agent.md)

> **정의**: Cursor, Claude Code 등 AI 코딩 에이전트의 역할과 개발 수칙 규정

---

## 1. 에이전트의 핵심 임무
1. **사양서 기반 구현**: \`docs/\` 폴더의 사양서 11종을 기준으로 정확한 컴포넌트와 비즈니스 로직을 구현한다.
2. **아키텍처 불변성 준수**: \`05_ARCH_CONSTITUTION.md\`의 **${resolvedAppForm}** 기술 스택(${archProfile.targetPlatformCode}) 원칙을 엄격히 준수한다.
3. **디자인 시스템 가디언**: \`03_DESIGN.md\`의 **${designAesthetic}** 톤앤매너와 고대비 규약을 절대 해치지 않는다.

---

## 2. 작업 수칙
- 코드를 수정하기 전 반드시 \`docs/04_SPEC.md\`와 \`docs/06_DATA_SCHEMA.md\`를 검토할 것.
- 컴포넌트 작성 시 엄격한 TypeScript 타입을 부여하고 콘솔 에러가 없도록 관리할 것.${allDomainRulesMd ? `

---

## 3. 도메인 불변 규칙 (Domain Rules & Constraints)
${allDomainRulesMd}` : ''}
`;

  // --------------------------------------------------------------------------
  // 11. docs/11_system-instructions.md
  // --------------------------------------------------------------------------
  const systemInstructionsMd = `# [SYSTEM INSTRUCTION] - ${projectName} 개발 프롬프트 (11_system-instructions.md)

당신은 '${projectName}' (${resolvedAppForm}) 서비스를 구현하는 수석 소프트웨어 엔지니어입니다.

## 📌 절대 준수 규칙 (CRITICAL)
1. **문서 기반 개발 (Spec-Driven)**: 
   - \`docs/01_proposal.md\`부터 \`docs/10_agent.md\`까지의 사양서 11종을 기준으로 개발을 진행하십시오.
2. **기술 스택 통제**:
   - ${customStackPlain ? `${customStackPlain.replace(/\n+/g, ' · ')} (${archProfile.uiStack})` : archProfile.uiStack} 규약을 따르며, 승인되지 않은 외부 라이브러리를 임의 설치하지 마십시오.
3. **디자인 규약 준수**:
   - \`docs/03_DESIGN.md\`에 정의된 ${designAesthetic} (Canvas \`${canvasHex}\`, Primary \`${themeColor}\`, Accent \`${accentColor}\`, Text \`${bodyTextColor}\`) 테마와 고대비 UI를 적용하십시오.
4. **타입 안전성**:
   - 엄격한 타입 및 스키마 인터페이스를 유지하고 \`any\` 타입을 배제하십시오.${allDomainRulesMd ? `

## 🔒 Domain Rules & Constraints (Mandatory Invariants)
${allDomainRulesMd}` : ''}

지금 \`docs/04_SPEC.md\`와 \`docs/06_DATA_SCHEMA.md\`를 검토하고, 핵심 컴포넌트 구현을 시작하십시오.
`;

  // --------------------------------------------------------------------------
  // 12. .cursorrules, .clinerules, CLAUDE.md & README.md
  // --------------------------------------------------------------------------
  const cursorrules = `# Cursor Rules for ${projectName}
# ${resolvedAppForm} Architecture & Specifications (${designAesthetic})

- Ground Truth: Use prototype.html as the primary visual, navigational, and structural reference.
- Specification First: Always read the docs/ folder before modifying code (specifically 03_DESIGN.md, 04_SPEC.md, 05_ARCH_CONSTITUTION.md, 06_DATA_SCHEMA.md).
- Target Stack: ${customStackPlain ? customStackPlain.replace(/\n+/g, ' / ') : archProfile.uiStack}.
- Strict Design System: Follow the ${designAesthetic} palette (Canvas ${canvasHex}, Surface ${surfaceHex}, Border ${borderToken}, Ink ${bodyTextColor}, Primary ${themeColor}, Accent ${accentColor}).
- Zero Dependency Slop: Do NOT install heavy unapproved third-party libraries (Redux, Axios, etc.). Use ${archProfile.agentNoSlopStack}.
- Strict Type Safety: Maintain clean, modular, and strictly typed code with zero any types.${allDomainRulesMd ? `

## Domain Rules & Constraints
${allDomainRulesMd}` : ''}
`;

  const clinerules = cursorrules;

  const claudeMd = `# CLAUDE.md - ${projectName} Engineering Instructions

## Core Principles
1. **Spec-Driven Development**: All architectural contracts and UI specs reside in \`docs/\`.
   - \`docs/04_SPEC.md\` (Screen IA and interaction definitions)
   - \`docs/05_ARCH_CONSTITUTION.md\` (Engineering stack and constraints)
   - \`docs/06_DATA_SCHEMA.md\` (Data models and validation rules)
2. **Visual SSOT**: \`prototype.html\` is the interactive reference. Reverse engineer its components 1:1.
3. **Design System**: ${designAesthetic} (Canvas ${canvasHex}, Surface ${surfaceHex}, Ink ${bodyTextColor}, Primary ${themeColor}, Accent ${accentColor}).
4. **Clean Code**: TypeScript strict mode, functional components, zero console errors.${allDomainRulesMd ? `

## Domain Rules & Constraints
${allDomainRulesMd}` : ''}
`;

  const readmeMd = `# ${projectName} - 개발 기획서 및 11종 기술 사양서 패키지

본 패키지는 웹/앱 개발 기획 스튜디오(GOGUMA)에서 생성된 완성형 기술 사양서 및 독립 실행형 프로토타입 번들입니다.

## 📦 패키지 구성
- \`00_EXECUTION_PLAYBOOK.md\`: 단계별 바이브 코딩 실행 플레이북 및 도메인 전문가 QA 체크리스트
- \`prototype.html\`: 별도 서버나 설치 없이 브라우저에서 즉시 열리는 단일 파일 인터랙티브 프로토타입
- \`.env.example\`: 감지된 외부 연동(DB/인증/결제/AI/알림) 기준 환경변수 템플릿
- \`.cursorrules\`: Cursor AI 에이전트를 위한 아키텍처 및 구현 지침
- \`CLAUDE.md\`: Claude Code CLI 에이전트를 위한 프로젝트 가이드라인
- \`docs/\`: 11종 표준 기술 사양서 마크다운 문서
  - \`01_proposal.md\`: 서비스 개요 및 가치 제안
  - \`02_roadmap.md\`: 개발 마일스톤 및 유저 플로우
  - \`03_DESIGN.md\`: 디자인 시스템 및 UI 토큰
  - \`04_SPEC.md\`: 전체 화면 정의 및 상세 기능 명세 (IA)
  - \`05_ARCH_CONSTITUTION.md\`: 아키텍처 불변 헌법 및 기술 스택
  - \`06_DATA_SCHEMA.md\`: 데이터 모델 및 TypeScript 엔터티 스키마
  - \`07_SECURITY.md\`: 보안 정책 및 로컬 퍼스트 규정
  - \`08_TEST_CHECKLIST.md\`: 기능 및 반응형 검수 체크리스트
  - \`09_ENV_SETUP.md\`: 개발 환경 셋업 및 환경변수(\`.env\`) 가이드
  - \`10_agent.md\`: AI 코딩 에이전트 작업 지침
  - \`11_system-instructions.md\`: 시스템 프롬프트

## 🚀 빠른 시작 (Quick Start)
1. \`00_EXECUTION_PLAYBOOK.md\`를 열어 Phase 1 ~ Phase 4 실행 가이드를 확인합니다.
2. \`prototype.html\`을 더블 클릭하여 브라우저에서 인터랙티브 동작 화면을 확인합니다.
3. \`cp .env.example .env\` 후 \`docs/09_ENV_SETUP.md\` 안내에 따라 필요한 키를 입력합니다.
4. Cursor 또는 Claude Code에서 본 폴더를 열고 \`00_EXECUTION_PLAYBOOK.md\`의 Phase 1 프롬프트를 입력해 개발을 시작합니다.
`;

  // --------------------------------------------------------------------------
  // 13. prototype.html & 00_EXECUTION_PLAYBOOK.md
  // --------------------------------------------------------------------------
  const prototypeHtml = compileStandalonePrototypeHtml(plan, {
    formInputs,
    cachedPrototypeHtml,
  });
  const executionPlaybookMd = generateExecutionPlaybook({
    plan,
    formInputs,
    lockedChapters,
    projectName,
  });

  return {
    executionPlaybookMd,
    proposalMd,
    roadmapMd,
    designMd,
    specMd,
    archConstitutionMd,
    dataSchemaMd,
    securityMd,
    testChecklistMd,
    envSetupMd,
    agentMd,
    systemInstructionsMd,
    cursorrules,
    clinerules,
    claudeMd,
    readmeMd,
    envExample: envSpec.envExampleText,
    prototypeHtml,
  };
}

/**
 * Returns the Execution Playbook plus all 11 docs with metadata for UI tabs, viewers, and exports.
 */
export function getMarkdownDocsList(bundle: GogumaMarkdownBundle): MarkdownDocInfo[] {
  return [
    {
      id: '00_EXECUTION_PLAYBOOK',
      docNumber: 0,
      filename: '00_EXECUTION_PLAYBOOK.md',
      relativePath: '00_EXECUTION_PLAYBOOK.md',
      title: '실행 플레이북',
      engTitle: 'Execution Playbook',
      description: '단계별 바이브 코딩 실행 프롬프트 및 도메인 검증 체크리스트',
      content: bundle.executionPlaybookMd,
    },
    {
      id: '01_proposal',
      docNumber: 1,
      filename: '01_proposal.md',
      relativePath: 'docs/01_proposal.md',
      title: '서비스 기획서',
      engTitle: 'Overview & Proposal',
      description: '웹 서비스 정의, 목적 및 해결 과제 명세',
      content: bundle.proposalMd,
    },
    {
      id: '02_roadmap',
      docNumber: 2,
      filename: '02_roadmap.md',
      relativePath: 'docs/02_roadmap.md',
      title: '개발 로드맵',
      engTitle: 'Roadmap & Flow',
      description: '엔드투엔드 사용자 여정 및 점진적 마일스톤',
      content: bundle.roadmapMd,
    },
    {
      id: '03_DESIGN',
      docNumber: 3,
      filename: '03_DESIGN.md',
      relativePath: 'docs/03_DESIGN.md',
      title: '디자인 시스템 규약',
      engTitle: 'Design System & Tokens',
      description: '모노크롬 테마 토큰, 타이포그래피, 레이아웃 규격',
      content: bundle.designMd,
    },
    {
      id: '04_SPEC',
      docNumber: 4,
      filename: '04_SPEC.md',
      relativePath: 'docs/04_SPEC.md',
      title: '전체 기능 사양서',
      engTitle: 'System Specifications',
      description: '화면 구조(IA), 페이지 목록 및 상세 기능 명세',
      content: bundle.specMd,
    },
    {
      id: '05_ARCH_CONSTITUTION',
      docNumber: 5,
      filename: '05_ARCH_CONSTITUTION.md',
      relativePath: 'docs/05_ARCH_CONSTITUTION.md',
      title: '아키텍처 불변 헌법',
      engTitle: 'Architecture Constitution',
      description: '기술 스택 불변 규칙 및 엔지니어링 제약 조건',
      content: bundle.archConstitutionMd,
    },
    {
      id: '06_DATA_SCHEMA',
      docNumber: 6,
      filename: '06_DATA_SCHEMA.md',
      relativePath: 'docs/06_DATA_SCHEMA.md',
      title: '데이터 모델 및 API 스키마',
      engTitle: 'Data Model & Schema',
      description: '데이터베이스 엔터티 명세 및 TypeScript 인터페이스',
      content: bundle.dataSchemaMd,
    },
    {
      id: '07_SECURITY',
      docNumber: 7,
      filename: '07_SECURITY.md',
      relativePath: 'docs/07_SECURITY.md',
      title: '웹 보안 및 규정 준수',
      engTitle: 'Security & Compliance',
      description: '데이터 보안, TLS 통신 및 무결성 정책',
      content: bundle.securityMd,
    },
    {
      id: '08_TEST_CHECKLIST',
      docNumber: 8,
      filename: '08_TEST_CHECKLIST.md',
      relativePath: 'docs/08_TEST_CHECKLIST.md',
      title: '개발 검수 체크리스트',
      engTitle: 'QA Acceptance Checklist',
      description: '기능 및 반응형 렌더링 인수 테스트 기준',
      content: bundle.testChecklistMd,
    },
    {
      id: '09_ENV_SETUP',
      docNumber: 9,
      filename: '09_ENV_SETUP.md',
      relativePath: 'docs/09_ENV_SETUP.md',
      title: '개발 환경 설정 가이드',
      engTitle: 'Environment Setup',
      description: '로컬 개발 서버 구동 및 배포 가이드',
      content: bundle.envSetupMd,
    },
    {
      id: '10_agent',
      docNumber: 10,
      filename: '10_agent.md',
      relativePath: 'docs/10_agent.md',
      title: 'AI 개발 에이전트 지침',
      engTitle: 'Agent Guidelines',
      description: 'AI 코딩 에이전트 작업 수칙 및 책임 규정',
      content: bundle.agentMd,
    },
    {
      id: '11_system-instructions',
      docNumber: 11,
      filename: '11_system-instructions.md',
      relativePath: 'docs/11_system-instructions.md',
      title: '시스템 프롬프트',
      engTitle: 'System Instructions',
      description: 'Cursor 및 Claude Code 시작 시스템 프롬프트',
      content: bundle.systemInstructionsMd,
    },
    {
      id: 'cursorrules',
      docNumber: 12,
      filename: '.cursorrules',
      relativePath: '.cursorrules',
      title: 'Cursor 에이전트 지침',
      engTitle: 'Cursor Rules',
      description: 'Cursor AI 에이전트 불변 행동 규칙 및 라이브러리 통제',
      content: bundle.cursorrules,
    },
    {
      id: 'env_example',
      docNumber: 13,
      filename: '.env.example',
      relativePath: '.env.example',
      title: '환경변수 템플릿 (.env.example)',
      engTitle: 'Environment Variables Template',
      description: '서버 전용 시크릿과 VITE_ 공개 변수가 구분된 실행 환경변수 템플릿',
      content: bundle.envExample,
    },
  ];
}

interface ArchitectureProfileInput {
  formType: string;
  pwaSupport: string;
  resolvedAppForm: string;
  resolvedTargets: string;
  customStackPlain: string;
}

function resolveArchitectureProfile({
  formType,
  pwaSupport,
  resolvedAppForm,
  resolvedTargets,
  customStackPlain,
}: ArchitectureProfileInput) {
  const customFirstLine = customStackPlain.split('\n')[0]?.trim() || '';

  switch (formType) {
    case 'mobile_native':
      return {
        systemArchSummary: `네이티브 모바일 애플리케이션 (${resolvedTargets})`,
        uiStack: customFirstLine || 'Swift / SwiftUI (iOS) · Kotlin / Jetpack Compose (Android)',
        buildTool: 'Xcode / Gradle (Fastlane CI/CD)',
        iconSystem: 'SF Symbols (iOS) & Material Symbols (Android)',
        stateArch: '단방향 상태 아키텍처 (SwiftUI @Observable / Android ViewModel + StateFlow)',
        httpRule: '네이티브 URLSession / Ktor 클라이언트 우선 사용 (불필요한 무거운 서드파티 래퍼 설치 지양)',
        targetPlatformCode: '네이티브 모바일 (Swift / Kotlin)',
        agentNoSlopStack: 'native platform SDKs, typed state stores, and system icons',
      };
    case 'mobile_hybrid':
      return {
        systemArchSummary: `크로스플랫폼 모바일 앱 (iOS & Android · ${pwaSupport === 'offline_first' ? '오프라인 우선 로컬 스토리지' : '네이티브 브릿지'})`,
        uiStack: customFirstLine || 'React Native (Expo) + TypeScript 또는 Capacitor + React',
        buildTool: 'Expo EAS / Vite + Capacitor',
        iconSystem: 'Lucide React Native / Lucide Icons',
        stateArch: '모듈형 훅/컨텍스트 + 로컬 영속 스토리지 (MMKV / IndexedDB)',
        httpRule: '네이티브 Fetch API 기반 타입 안전 클라이언트 (불필요한 무거운 HTTP 래퍼 설치 지양)',
        targetPlatformCode: '크로스플랫폼 모바일 (TypeScript)',
        agentNoSlopStack: 'native fetch, modular TypeScript hooks, and cross-platform primitives',
      };
    case 'desktop_app':
      return {
        systemArchSummary: `크로스플랫폼 데스크톱 애플리케이션 (${resolvedTargets} · 로컬 퍼스트)`,
        uiStack: customFirstLine || 'React 19 + TypeScript + Tailwind CSS (Tauri / Electron 셸)',
        buildTool: 'Vite + Tauri / Electron Builder',
        iconSystem: 'Lucide React',
        stateArch: '로컬 파일/SQLite 영속 상태 + 모듈형 React 컨텍스트',
        httpRule: '네이티브 Fetch 및 데스크톱 IPC 커맨드 우선 사용',
        targetPlatformCode: 'Desktop Shell (Tauri/Electron) + TypeScript',
        agentNoSlopStack: 'native fetch/IPC, React hooks, and Lucide icons',
      };
    case 'web_pwa':
      return {
        systemArchSummary: `프로그레시브 웹 앱 (${pwaSupport === 'offline_first' ? 'Offline-First Service Worker + IndexedDB' : 'Web Manifest + Responsive SPA'})`,
        uiStack: customFirstLine || 'React 19 + TypeScript + Tailwind CSS + Web App Manifest / Service Worker',
        buildTool: 'Vite (vite-plugin-pwa)',
        iconSystem: 'Lucide React',
        stateArch: '리액트 훅 + 로컬 영속 스토어(IndexedDB)',
        httpRule: '네이티브 Fetch API 및 Cache Storage / Background Sync API 우선 사용',
        targetPlatformCode: 'PWA + React + TypeScript',
        agentNoSlopStack: 'native fetch, Service Worker cache strategies, React hooks, and Lucide icons',
      };
    case 'multi_platform':
      return {
        systemArchSummary: `웹 + 모바일 멀티 플랫폼 통합 아키텍처 (${resolvedTargets})`,
        uiStack: customFirstLine || '공유 TypeScript 코어 + React 웹 / 모바일 클라이언트',
        buildTool: 'Vite / Monorepo Workspace',
        iconSystem: 'Lucide Icons',
        stateArch: '공유 도메인 모델/규칙 계층 + 플랫폼별 얇은 UI 어댑터',
        httpRule: '네이티브 Fetch API 기반 공유 API 클라이언트 우선 사용',
        targetPlatformCode: '공유 TypeScript 코어 기반 멀티 플랫폼',
        agentNoSlopStack: 'shared TypeScript domain modules, native fetch, and Lucide icons',
      };
    case 'web_responsive':
    default:
      return {
        systemArchSummary: `모던 웹 애플리케이션 (${resolvedAppForm})`,
        uiStack: customFirstLine || 'React 19 + TypeScript + Tailwind CSS',
        buildTool: 'Vite',
        iconSystem: 'Lucide React',
        stateArch: '리액트 내장 훅 및 모듈형 컨텍스트 기반 구조',
        httpRule: '네이티브 Fetch API를 사용하며 불필요한 HTTP 래퍼 설치 지양',
        targetPlatformCode: 'React + TypeScript + Tailwind CSS',
        agentNoSlopStack: 'native fetch, React 19 hooks, and Lucide icons',
      };
  }
}
