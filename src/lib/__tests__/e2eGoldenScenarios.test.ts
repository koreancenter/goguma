import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { FormInputEntity, SitePlan, normalizePlan } from '../../types';
import { analyzeSpecGapsDeterministic } from '../specGapAnalyzer';
import { compileMarkdownBundle, getMarkdownDocsList } from '../markdownBundleCompiler';
import { buildBlueprintZip } from '../bundleZipDownloader';
import { generatePrototypePrompt } from '../prototypeCompiler';

interface GoldenScenario {
  name: string;
  plan: SitePlan;
  formInputs: Record<string, FormInputEntity>;
  lockedChapters: number[];
  expectedEntities: string[];
  expectedEnvKeys: string[];
  forbiddenEnvKeys: string[];
  expectedPlatformTokens: string[];
}

function entry(
  projectId: string,
  chapterId: number,
  sectionKey: string,
  userRawInput: string,
  extra: Partial<FormInputEntity> = {}
): FormInputEntity {
  return {
    id: `${projectId}_${chapterId}_${sectionKey}`,
    projectId,
    chapterId,
    sectionKey,
    userRawInput,
    lastSavedAt: '2026-01-10T09:00:00.000Z',
    ...extra,
  };
}

const GOLDEN_SCENARIOS: GoldenScenario[] = [
  // 1. Booking / Scheduling (예약/일정형)
  {
    name: '1. 예약/일정형 — 동네 필라테스 스튜디오 예약 앱',
    lockedChapters: [4, 7],
    expectedEntities: ['User', 'Booking', 'Payment'],
    expectedEnvKeys: ['TOSS_SECRET_KEY', 'VITE_TOSS_CLIENT_KEY', 'RESEND_API_KEY'],
    forbiddenEnvKeys: ['VITE_TOSS_SECRET_KEY', 'VITE_GEMINI_API_KEY'],
    expectedPlatformTokens: ['Installable PWA', 'vite-plugin-pwa'],
    plan: normalizePlan({
      metadata: {
        projectName: '필라테스 온룸 예약',
        platform: 'WEB',
        appProfile: {
          formType: 'web_pwa',
          pwaSupport: 'offline_first',
          targetDevices: ['mobile', 'desktop'],
          distributionChannel: 'web_url',
        },
      },
      design: {
        themeColor: '#1E3A8A',
        accentColor: '#38BDF8',
        bodyTextColor: '#0F172A',
        aesthetic: 'Porcelain Clean',
        layout: 'sidebar',
      },
      dataModel: {
        entities: [
          {
            id: 'u_pilates',
            name: 'User',
            tableName: 'users',
            description: '수강생 및 강사 계정',
            fieldsRaw: '이름, 이메일, 전화번호, 회원권잔여횟수',
            relations: [],
          },
          {
            id: 'b_pilates',
            name: 'Booking',
            tableName: 'bookings',
            description: '그룹/개인 레슨 예약',
            fieldsRaw: '예약일시, 수업명, 인원수, 상태',
            relations: [
              { id: 'rel_bu', targetEntityId: 'u_pilates', targetEntityName: 'User', type: '1:N' },
            ],
          },
          {
            id: 'p_pilates',
            name: 'Payment',
            tableName: 'payments',
            description: '수강권 결제 내역',
            fieldsRaw: '결제금액, 결제수단, 결제상태',
            relations: [
              { id: 'rel_pb', targetEntityId: 'b_pilates', targetEntityName: 'Booking', type: '1:1' },
            ],
          },
        ],
      },
      navigation: {
        pageStructure: [
          { id: 's1', name: '시간표 및 예약 현황', route: '/', slug: '/', purpose: '실시간 레슨 잔여석 확인 및 예약 신청' },
          { id: 's2', name: '내 예약·수강권 관리', route: '/my-bookings', slug: '/my-bookings', purpose: '예약 변경, 취소 및 수강권 결제 내역 확인' },
          { id: 's3', name: '원장님 출석부', route: '/admin/attendance', slug: '/admin/attendance', purpose: '출석 체크 및 노쇼 관리' },
        ],
      },
    }),
    formInputs: {
      '1_project_name': entry('pilates', 1, 'project_name', '필라테스 온룸 예약'),
      '1_problem_background': entry('pilates', 1, 'problem_background', '카톡으로 일일이 예약 시간 조율하는 비효율과 노쇼 손실을 없애고자 합니다.'),
      '2_target_persona': entry('pilates', 2, 'target_persona', '2030 직장인 수강생과 1인 스튜디오 강사'),
      '2_user_problems': entry('pilates', 2, 'user_problems', '1. 야간 시간대 예약 변경 확인 지연\n2. 당일 취소 및 노쇼 정산 혼선'),
      '3_key_features': entry('pilates', 3, 'key_features', '1. 실시간 수업 예약 캘린더\n2. 토스페이먼츠 수강권 결제\n3. 예약 확정 및 전날 리마인드 이메일 발송'),
      '3_happy_path': entry('pilates', 3, 'happy_path', '시간표 조회 -> 슬롯 선택 -> 수강권 결제 -> 예약 확정 -> 알림 수신'),
      '4_data_columns': entry('pilates', 4, 'data_columns', '[User] 이름, 이메일, 전화번호\n[Booking] 예약일시, 수업명, 인원수\n[Payment] 결제금액, 결제상태'),
      '4_business_rules': entry('pilates', 4, 'business_rules', '', {
        isLocked: true,
        businessRules: [
          {
            id: 'br_pilates_1',
            when: '동일 시간대에 이미 예약된 레슨이 있거나 정원이 가득 찼을 때',
            then: '중복 예약을 차단하고 대기 신청 버튼만 활성화한다',
            exception: '기존 예약 취소 발생 시 대기자 1순위에게 자동 알림을 보낸다',
            isLocked: true,
          },
          {
            id: 'br_pilates_2',
            when: '수업 시작 24시간 이내에 수강생이 취소를 요청할 때',
            then: '차감된 수강권 횟수 환불을 제한하고 위약금 규정을 안내한다',
            exception: '강사 사정으로 인한 휴강 시 100% 환불 및 보너스 1회권을 지급한다',
            isLocked: true,
          },
        ],
      }),
      '5_brand_mood': entry('pilates', 5, 'brand_mood', 'Porcelain Clean — 정갈하고 차분한 웰니스 스튜디오 톤'),
      '5_ui_tone': entry('pilates', 5, 'ui_tone', '큰 숫자 잔여석 배지와 1탭 예약 확정 인터랙션'),
      '6_nav_hierarchy': entry('pilates', 6, 'nav_hierarchy', '모바일 하단 탭(시간표 / 내 예약 / 강사 관리)'),
      '7_stack_requirements': entry('pilates', 7, 'stack_requirements', 'React 19 + Vite PWA + Service Worker + IndexedDB 로컬 캐시 + PostgreSQL 동기화'),
      '7_data_sovereignty': entry('pilates', 7, 'data_sovereignty', '개인정보(연락처) 및 결제 내역 TLS 암호화, 강사/수강생 RBAC 접근 제어'),
      '8_milestone_phases': entry('pilates', 8, 'milestone_phases', '[M1] 예약 캘린더 및 중복 방지\n[M2] 수강권 결제 및 취소 규칙 적용'),
      '9_verification_checklist': entry('pilates', 9, 'verification_checklist', '1. 동시 클릭 시 중복 예약 차단 검증\n2. 오프라인 상태에서 내 예약 목록 열람 확인'),
    },
  },

  // 2. Commerce / Payment (커머스/결제형)
  {
    name: '2. 커머스/결제형 — 산지직송 제철과일 정기구독 마켓',
    lockedChapters: [4],
    expectedEntities: ['Customer', 'Order', 'Delivery'],
    expectedEnvKeys: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'VITE_STRIPE_PUBLISHABLE_KEY', 'DATABASE_URL'],
    forbiddenEnvKeys: ['VITE_STRIPE_SECRET_KEY', 'VITE_DATABASE_URL'],
    expectedPlatformTokens: ['Responsive Web Application', 'React 19 + Express + PostgreSQL + Drizzle ORM + Stripe', 'Vite'],
    plan: normalizePlan({
      metadata: {
        projectName: '프레시하베스트 정기구독',
        platform: 'WEB',
        appProfile: {
          formType: 'web_responsive',
          pwaSupport: 'none',
          targetDevices: ['desktop', 'mobile'],
          distributionChannel: 'web_url',
        },
      },
      design: {
        themeColor: '#166534',
        accentColor: '#F59E0B',
        bodyTextColor: '#0F172A',
        aesthetic: 'Porcelain Clean',
        layout: 'standard',
      },
      dataModel: {
        entities: [
          {
            id: 'c_comm',
            name: 'Customer',
            tableName: 'customers',
            description: '정기구독 회원',
            fieldsRaw: '이름, 이메일, 배송주소, 연락처',
            relations: [],
          },
          {
            id: 'o_comm',
            name: 'Order',
            tableName: 'orders',
            description: '구독 주문 및 결제',
            fieldsRaw: '주문번호, 상품명, 결제금액, 주문상태, 주문일시',
            relations: [
              { id: 'rel_oc', targetEntityId: 'c_comm', targetEntityName: 'Customer', type: '1:N' },
            ],
          },
          {
            id: 'd_comm',
            name: 'Delivery',
            tableName: 'deliveries',
            description: '산지 출고 배송 추적',
            fieldsRaw: '송장번호, 택배사, 배송상태, 도착예정일시',
            relations: [
              { id: 'rel_do', targetEntityId: 'o_comm', targetEntityName: 'Order', type: '1:1' },
            ],
          },
        ],
      },
      navigation: {
        pageStructure: [
          { id: 'c1', name: '이번 주 수확 큐레이션', route: '/', slug: '/', purpose: '제철 박스 구성 및 가격 안내' },
          { id: 'c2', name: '구독 플랜 및 결제', route: '/checkout', slug: '/checkout', purpose: '주기 선택 및 Stripe 정기결제 등록' },
          { id: 'c3', name: '주문 및 배송 조회', route: '/orders', slug: '/orders', purpose: '주문 내역 확인, 건너뛰기, 환불 요청' },
        ],
      },
    }),
    formInputs: {
      '1_project_name': entry('comm', 1, 'project_name', '프레시하베스트 정기구독'),
      '1_problem_background': entry('comm', 1, 'problem_background', '농가 직거래 제철 과일을 주간 구독으로 편리하게 받아보는 커머스 플랫폼입니다.'),
      '2_target_persona': entry('comm', 2, 'target_persona', '신선식품 정기배송을 원하는 1~4인 가구 소비자'),
      '2_user_problems': entry('comm', 2, 'user_problems', '1. 매번 재주문해야 하는 번거로움\n2. 여행 중 배송 건너뛰기 및 파손 환불 절차의 불편함'),
      '3_key_features': entry('comm', 3, 'key_features', '1. 주간/격주 구독 플랜 선택 및 Stripe 정기 결제\n2. 배송 2일 전 건너뛰기/주소 변경\n3. 산지 출고 송장 실시간 조회'),
      '3_happy_path': entry('comm', 3, 'happy_path', '상품 탐색 -> 플랜 선택 -> 배송지 입력 -> Stripe 카드 결제 -> 주문 확정'),
      '4_data_columns': entry('comm', 4, 'data_columns', '[Customer] 이름, 이메일, 배송주소\n[Order] 주문번호, 결제금액, 주문상태\n[Delivery] 송장번호, 배송상태'),
      '4_business_rules': entry('comm', 4, 'business_rules', '', {
        isLocked: true,
        businessRules: [
          {
            id: 'br_comm_1',
            when: '결제 웹훅이 중복 수신되거나 사용자가 결제 버튼을 연속 클릭할 때',
            then: 'orderNumber 기반 멱등성 키를 검증하여 중복 결제를 차단한다',
            exception: '이미 승인된 주문의 경우 기존 결제 영수증을 반환하고 환불 처리를 안내한다',
            isLocked: true,
          },
        ],
      }),
      '5_brand_mood': entry('comm', 5, 'brand_mood', 'Porcelain Clean — 신선한 딥그린 포인트와 명확한 가격 카드'),
      '5_ui_tone': entry('comm', 5, 'ui_tone', '가독성 높은 표와 직관적인 구독 건너뛰기 토글'),
      '6_nav_hierarchy': entry('comm', 6, 'nav_hierarchy', '상단 스토어 헤더 -> 큐레이션 그리드 -> 체크아웃 드로어'),
      '7_stack_requirements': entry('comm', 7, 'stack_requirements', 'React 19 + Express + PostgreSQL + Drizzle ORM + Stripe'),
      '7_data_sovereignty': entry('comm', 7, 'data_sovereignty', '결제 카드 정보 직접 저장 금지(Stripe 토큰화), 배송지 개인정보 암호화 및 RBAC'),
      '8_milestone_phases': entry('comm', 8, 'milestone_phases', '[M1] 상품/구독 플랜\n[M2] Stripe 결제 및 웹훅 검증'),
      '9_verification_checklist': entry('comm', 9, 'verification_checklist', '1. 중복 결제 요청 멱등성 차단 확인\n2. 배송 준비중 이전 단계 취소/환불 동작 확인'),
    },
  },

  // 3. Community / Content (커뮤니티/콘텐츠형)
  {
    name: '3. 커뮤니티/콘텐츠형 — 시니어 반려견 산책·케어 커뮤니티',
    lockedChapters: [4, 7],
    expectedEntities: ['Member', 'Post', 'Comment'],
    expectedEnvKeys: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'KAKAO_REST_API_KEY', 'STORAGE_BUCKET_NAME'],
    forbiddenEnvKeys: ['VITE_GOOGLE_CLIENT_SECRET', 'VITE_STORAGE_SECRET_ACCESS_KEY'],
    expectedPlatformTokens: ['Unified Web + Mobile Platform', 'Monorepo Workspace'],
    plan: normalizePlan({
      metadata: {
        projectName: '동네멍 산책로그',
        platform: 'APP',
        appProfile: {
          formType: 'multi_platform',
          pwaSupport: 'installable',
          targetDevices: ['mobile', 'desktop'],
          distributionChannel: 'both',
        },
      },
      design: {
        themeColor: '#2563EB',
        accentColor: '#38BDF8',
        bodyTextColor: '#F0F3F6',
        aesthetic: 'Sumi Black & Sapphire Blue',
        layout: 'dashboard',
      },
      dataModel: {
        entities: [
          {
            id: 'm_pet',
            name: 'Member',
            tableName: 'members',
            description: '반려인 프로필 및 역할',
            fieldsRaw: '닉네임, 이메일, 지역구, 역할권한',
            relations: [],
          },
          {
            id: 'post_pet',
            name: 'Post',
            tableName: 'posts',
            description: '산책 코스·케어 후기 게시글',
            fieldsRaw: '제목, 본문내용, 카테고리, 작성일시',
            relations: [
              { id: 'rel_pm', targetEntityId: 'm_pet', targetEntityName: 'Member', type: '1:N' },
            ],
          },
          {
            id: 'cmt_pet',
            name: 'Comment',
            tableName: 'comments',
            description: '게시글 댓글 및 신고',
            fieldsRaw: '댓글내용, 신고누적수, 작성일시',
            relations: [
              { id: 'rel_cp', targetEntityId: 'post_pet', targetEntityName: 'Post', type: '1:N' },
              { id: 'rel_cm', targetEntityId: 'm_pet', targetEntityName: 'Member', type: '1:N' },
            ],
          },
        ],
      },
      navigation: {
        pageStructure: [
          { id: 'n1', name: '동네 피드', route: '/', slug: '/', purpose: '인기 산책 코스 및 케어 질문 목록 조회' },
          { id: 'n2', name: '글쓰기 및 사진 첨부', route: '/write', slug: '/write', purpose: '산책 사진 업로드 및 게시글 작성' },
          { id: 'n3', name: '운영자 신고 관리', route: '/moderation', slug: '/moderation', purpose: '신고 누적 게시물 블라인드 및 제재 처리' },
        ],
      },
    }),
    formInputs: {
      '1_project_name': entry('pet', 1, 'project_name', '동네멍 산책로그'),
      '1_problem_background': entry('pet', 1, 'problem_background', '노령견 보호자들이 검증된 동물병원 후기와 안전한 산책 코스를 나누는 지역 커뮤니티입니다.'),
      '2_target_persona': entry('pet', 2, 'target_persona', '노령견 보호자 및 동네 커뮤니티 운영자'),
      '2_user_problems': entry('pet', 2, 'user_problems', '1. 광고성 후기와 진짜 경험담 구분 불가\n2. 악성 댓글 신고 처리 지연'),
      '3_key_features': entry('pet', 3, 'key_features', '1. 구글/카카오 소셜 로그인\n2. 사진 이미지 업로드 포함 게시글/댓글 작성\n3. 신고 3회 누적 시 자동 블라인드 및 관리자 검수'),
      '3_happy_path': entry('pet', 3, 'happy_path', '소셜 로그인 -> 지역 필터 선택 -> 후기 작성 및 이미지 업로드 -> 댓글 소통'),
      '4_data_columns': entry('pet', 4, 'data_columns', '[Member] 닉네임, 이메일, 지역구\n[Post] 제목, 본문내용, 카테고리\n[Comment] 댓글내용, 신고누적수'),
      '4_business_rules': entry('pet', 4, 'business_rules', '', {
        isLocked: true,
        businessRules: [
          {
            id: 'br_pet_1',
            when: '일반 사용자가 타인의 게시글을 수정/삭제하려 하거나 신고가 3회 이상 누적될 때',
            then: '작성자 본인 또는 ADMIN 권한만 편집을 허용하고, 3회 신고 시 즉시 자동 숨김 처리한다',
            exception: '관리자가 허위 신고로 판명하면 숨김을 해제하고 신고자 경고를 누적한다',
            isLocked: true,
          },
        ],
      }),
      '5_brand_mood': entry('pet', 5, 'brand_mood', 'Sumi Black & Sapphire Blue — 다크 에디토리얼 고대비 피드'),
      '5_ui_tone': entry('pet', 5, 'ui_tone', '선명한 이미지 카드와 1px 구분선 중심 레이아웃'),
      '6_nav_hierarchy': entry('pet', 6, 'nav_hierarchy', '모바일 하단 네비게이션 + 데스크톱 좌측 카테고리 레일'),
      '7_stack_requirements': entry('pet', 7, 'stack_requirements', '공유 TypeScript 코어 + React + PostgreSQL + S3 Object Storage'),
      '7_data_sovereignty': entry('pet', 7, 'data_sovereignty', 'OAuth 세션 쿠키 HttpOnly 보호, 작성자/관리자 RBAC 권한 검증, 이미지 업로드 MIME 화이트리스트'),
      '8_milestone_phases': entry('pet', 8, 'milestone_phases', '[M1] 소셜 로그인 및 피드\n[M2] 이미지 업로드 및 신고 자동 숨김'),
      '9_verification_checklist': entry('pet', 9, 'verification_checklist', '1. 비작성자 게시글 삭제 요청 403 차단 검증\n2. 3회 신고 누적 시 자동 블라인드 확인'),
    },
  },
];

describe('Phase 5-2 E2E Golden Scenarios — Non-developer Interview to ZIP Archive Verification', () => {
  for (const scenario of GOLDEN_SCENARIOS) {
    it(`compiles and packages ${scenario.name} cleanly with 0 critical/warning gaps and valid 18-file ZIP`, async () => {
      // Step 1: Cross-chapter consistency audit (0ms deterministic)
      const gapReport = analyzeSpecGapsDeterministic(
        scenario.plan,
        scenario.formInputs,
        scenario.lockedChapters,
        'ko'
      );
      expect(gapReport.confirmedPillars).toBe(5);
      expect(gapReport.criticalCount).toBe(0);
      expect(gapReport.warningCount).toBe(0);

      // Step 2: Compile full bundle + prototype + playbook + .env.example
      const bundle = compileMarkdownBundle(scenario.plan, scenario.formInputs, scenario.lockedChapters);
      const docsList = getMarkdownDocsList(bundle);

      // Playbook + 11 docs + .cursorrules + .env.example = 14 entries in docsList
      expect(docsList).toHaveLength(14);
      for (const doc of docsList) {
        expect(doc.content.trim().length).toBeGreaterThan(80);
        expect(doc.content).not.toContain('undefined');
        expect(doc.content).not.toContain('[object Object]');
      }

      // Check platform architecture alignment
      for (const token of scenario.expectedPlatformTokens) {
        expect(bundle.archConstitutionMd).toContain(token);
      }

      // Check multi-entity schemas & FK SQL DDL
      for (const entityName of scenario.expectedEntities) {
        expect(bundle.dataSchemaMd).toContain(`export const ${entityName}Schema = z.object(`);
      }
      expect(bundle.dataSchemaMd).toContain('REFERENCES ');

      // Check Spec Lock preservation
      expect(bundle.executionPlaybookMd).toContain('[IMMUTABLE CONSTRAINT - DO NOT ALTER OR OMIT]');
      expect(bundle.cursorrules).toContain('[IMMUTABLE CONSTRAINT - DO NOT ALTER OR OMIT]');

      // Check .env.example secret boundaries
      for (const key of scenario.expectedEnvKeys) {
        expect(bundle.envExample).toContain(`${key}=`);
      }
      for (const forbidden of scenario.forbiddenEnvKeys) {
        expect(bundle.envExample).not.toContain(forbidden);
      }

      // Check standalone prototype.html
      expect(bundle.prototypeHtml).toContain('<!DOCTYPE html>');
      expect(bundle.prototypeHtml).toContain(scenario.plan.metadata.projectName);

      // Check full implementation prompt generation
      const prompt = generatePrototypePrompt(scenario.plan, scenario.formInputs, scenario.lockedChapters);
      expect(prompt).toContain(scenario.plan.metadata.projectName);
      expect(prompt).toContain('[IMMUTABLE CONSTRAINT - DO NOT ALTER OR OMIT]');

      // Step 3: Build ZIP archive & verify lossless round-trip extraction via JSZip
      const zipResult = await buildBlueprintZip(scenario.plan, scenario.formInputs, scenario.lockedChapters);
      expect(zipResult.fileCount).toBe(18);
      expect(zipResult.filename).toMatch(/^goguma-blueprint-.+\.zip$/);

      const arrayBuffer = await zipResult.zipBlob.arrayBuffer();
      const loadedZip = await JSZip.loadAsync(arrayBuffer);

      const expectedZipPaths = [
        '00_EXECUTION_PLAYBOOK.md',
        'prototype.html',
        'README.md',
        '.cursorrules',
        '.clinerules',
        'CLAUDE.md',
        '.env.example',
        'docs/01_proposal.md',
        'docs/02_roadmap.md',
        'docs/03_DESIGN.md',
        'docs/04_SPEC.md',
        'docs/05_ARCH_CONSTITUTION.md',
        'docs/06_DATA_SCHEMA.md',
        'docs/07_SECURITY.md',
        'docs/08_TEST_CHECKLIST.md',
        'docs/09_ENV_SETUP.md',
        'docs/10_agent.md',
        'docs/11_system-instructions.md',
      ];

      for (const zipPath of expectedZipPaths) {
        const fileEntry = loadedZip.file(zipPath);
        expect(fileEntry, `Missing ZIP entry: ${zipPath}`).not.toBeNull();
        const extracted = await fileEntry!.async('string');
        expect(extracted.trim().length).toBeGreaterThan(50);
      }

      // Verify exact round-trip content parity on critical artifacts
      expect(await loadedZip.file('.env.example')!.async('string')).toBe(bundle.envExample);
      expect(await loadedZip.file('docs/06_DATA_SCHEMA.md')!.async('string')).toBe(bundle.dataSchemaMd);
      expect(await loadedZip.file('prototype.html')!.async('string')).toBe(bundle.prototypeHtml);
    });
  }
});
