import { Language } from '../types';

export interface SectionPromptInput {
  chapterId: number;
  sectionKey: string;
  sectionTitle: string;
  language?: Language;
}

const SECTION_SPEC_TEMPLATES_KO: Record<string, string> = {
  '1_project_name': [
    '이 섹션은 전체 소프트웨어 기획서의 최상위 서비스 정의 계약입니다. 다음 5개 기술 항목으로 명확하게 구조화하세요:',
    '## 1. 공식 서비스 명칭 및 식별자',
    '- 서비스 공식 명칭, 영문 슬러그/식별자, 한 줄 정의',
    '## 2. 핵심 목적 및 해결 가치',
    '- 해결하려는 핵심 업무 문제와 사용자가 얻는 구체적 결과',
    '## 3. 도메인 네임 및 접근 진입점',
    '- 대표 도메인/URL 구조(미입력 시 `미정 (도메인 확정 필요)` 표기) 및 배포 채널(03 플랫폼 규격 반영)',
    '## 4. 서비스 형태 및 대상 사용자 범위',
    '- 웹/PWA/모바일/데스크톱 규격(03 선택값 반영)과 주 사용 역할(Role)',
    '## 5. 핵심 기능 요약 및 시스템 경계 (Scope)',
    '- 포함 범위(In-Scope) 핵심 기능 목록과 초기 제외 범위(Out-of-Scope)',
  ].join('\n'),

  '1_problem_background': [
    '다음 기술 명세 구조로 정리하세요:',
    '## 1. 현황 문제 정의 (As-Is)',
    '- 기존 수작업/레거시 방식의 병목, 데이터 누락, 오류 발생 지점',
    '## 2. 기술적 해결 목표 (To-Be)',
    '- 시스템 도입 후 자동화/단축되는 핵심 워크플로우와 아키텍처 개선 포인트',
    '## 3. 정량적 성공 지표 (KPI & 수용 기준)',
    '- 측정 가능한 목표 지표와 검증 방법(미제시 시 합리적 측정 지표 항목만 제안하고 임의 수치는 `목표치 확정 필요`로 표기)',
  ].join('\n'),

  '1_app_platform': [
    '애플리케이션 배포 형태 및 타깃 플랫폼 규약을 정리하세요:',
    '## 1. 애플리케이션 형태 및 지원 디바이스',
    '- 웹(Responsive Web) / 설치형·오프라인 PWA / 모바일(Hybrid·Native) / 데스크톱 구분 및 지원 뷰포트',
    '## 2. 배포 채널 및 오프라인/동기화 요구사항',
    '- 웹 도메인·앱스토어·사내 배포 등 배포 대상과 네트워크 단절 시 캐싱·로컬 저장 정책',
  ].join('\n'),

  '1_benchmark_reference': [
    '벤치마킹 대상 서비스 및 비교 웹/앱 분석 결과를 실행 가능한 기획 차별화 전략으로 구조화하세요:',
    '## 1. 핵심 벤치마크 대상 및 포지셔닝',
    '- 참고 URL/서비스명, 핵심 가치 및 강점 요약',
    '## 2. 도입할 UX·기능 인사이트',
    '- 우리 서비스에 채택할 핵심 기능과 유저 플로우(Ch.3/Ch.6 연계)',
    '## 3. 기존 서비스의 한계 및 우리만의 차별화 전략',
    '- 벤치마크 서비스의 불편 지점을 어떻게 해결해 경쟁 우위를 확보할지 명확히 명시',
  ].join('\n'),

  '2_target_persona': [
    '다음 기술 명세 구조로 정리하세요:',
    '## 1. 사용자 역할(Role) 및 권한 경계 (RBAC)',
    '- 마크다운 표(`| 역할 | 주요 과업 | 접근 가능 기능/데이터 | 제한 권한 |`)로 각 사용자군 정의',
    '## 2. 지원 런타임 및 디바이스 환경',
    '- 03 플랫폼 규격과 연동하여 브라우저/OS/뷰포트(데스크톱·태블릿·모바일)/네트워크(온라인·오프라인) 지원 기준 명시',
    '## 3. 접근성 및 사용 환경 제약',
    '- 키보드 내비게이션, 가독성, 현장 입력 환경 등 필수 UX 제약',
  ].join('\n'),

  '2_user_problems': [
    '다음 기술 명세 구조로 정리하세요:',
    '## 1. 사용자 불편 사항 및 기술적 원인',
    '- 각 페인 포인트의 발생 시점과 원인 분석',
    '## 2. 시스템 충족 요구사항 (Functional & UX Requirements)',
    '- 해결을 위해 구현해야 할 구체적 UI/인터랙션/검증 동작과 완료 수용 기준(Acceptance Criteria)',
  ].join('\n'),

  '3_key_features': [
    '개발자와 AI 코딩 도구가 바로 구현할 수 있도록 기능별 계약을 명세하세요:',
    '## 1. 핵심 기능 모듈 명세',
    '- 마크다운 표(`| 기능 ID | 기능명 | 실행 주체 | 입력·유효성 검증 | 처리 로직·상태 변화 | 예외·권한 제어 |`) 또는 기능별 상세 블록으로 작성',
    '## 2. 기능 간 연동 및 상태 전이 규칙',
    '- 데이터 생성/수정/상태 변경/삭제 시 연관 화면(대시보드·목록·통계 등)에 미치는 영향',
  ].join('\n'),

  '3_happy_path': [
    'End-to-End 실행 시퀀스 기준으로 정리하세요:',
    '## 1. 핵심 사용자 여정 (Happy Path Sequence)',
    '- 번호 매기기 순서로 `화면/경로 → 사용자 액션 → 시스템/데이터 처리 → 화면 피드백` 명시',
    '## 2. 예외·실패 분기 및 복구 경로 (Edge & Error Flows)',
    '- 빈 상태(Empty), 입력 검증 실패, 권한 부족, 네트워크/저장 실패 시 사용자 안내 및 복구 동작',
  ].join('\n'),

  '4_data_columns': [
    'DB/타입 스키마를 바로 생성할 수 있는 수준으로 정리하세요:',
    '## 1. 핵심 엔터티 및 필드 스키마',
    '- 마크다운 표(`| 한글 필드명 | 영문 식별자(camelCase) | 데이터 타입 | 필수 여부 | 제약조건·기본값 | 비고 |`) 형식으로 명세',
    '## 2. 상태 값(Enum) 및 관계·인덱스 설계',
    '- 허용 상태 값 목록, 고유 식별자(PK/FK), 검색·필터링 성능을 위한 주요 인덱스 필드',
  ].join('\n'),

  '4_business_rules': [
    '결정론적 규칙 계약 형태로 정리하세요:',
    '## 1. 핵심 도메인 무결성 및 검증 규칙',
    '- 각 규칙을 `WHEN(조건) → THEN(시스템 동작/차단) → EXCEPT WHEN(예외 허용 및 권한)` 구조로 명확히 정리',
    '## 2. 오류 코드/안내 메시지 및 감사 로그 정책',
    '- 규칙 위반 시 사용자에게 노출할 인라인 안내 문구와 변경 이력 기록 기준',
  ].join('\n'),

  '5_brand_mood': [
    '구현 가능한 비주얼 테마 및 컬러 토큰 명세로 정리하세요:',
    '## 1. 브랜드 무드 및 핵심 비주얼 원칙',
    '- 서비스 도메인에 맞는 시각적 톤, 대비 수준, 다크/라이트 모드 기준',
    '## 2. 컬러 토큰 규격',
    '- 배경(Canvas/Surface), 본문 텍스트(Primary/Muted), 주요 강조(Primary/Accent), 경계선(1px Hairline), 상태 컬러(Success/Warning/Error) HEX 코드',
  ].join('\n'),

  '5_ui_tone': [
    '구현 가능한 타이포그래피·간격·컴포넌트 규격으로 정리하세요:',
    '## 1. 타이포그래피 및 여백 그리드',
    '- 제목/본문/수치(`tabular-nums`) 계층, 8px 그리드 간격 규칙, 모서리 반경(Radius)',
    '## 2. 인터랙티브 컴포넌트 상태 스타일',
    '- 버튼·입력폼·카드·테이블의 상태별 스타일(Default/Hover/Focus/Disabled) 및 전환 마이크로 인터랙션',
  ].join('\n'),

  '6_pages_structure': [
    '라우팅과 화면 상태를 바로 구현할 수 있도록 정리하세요:',
    '## 1. 화면 라우트 및 컴포넌트 구성 명세',
    '- 마크다운 표(`| 화면명 | 라우트 경로 | 접근 권한 | 핵심 UI 구성요소 | 필수 상태(기본/빈상태/오류) |`) 형식으로 작성',
    '## 2. 화면 간 전환 및 파라미터 흐름',
    '- 목록→상세 드로어/페이지 이동, 필터 쿼리 연동, 등록 후 리다이렉트 동작',
  ].join('\n'),

  '6_nav_hierarchy': [
    '내비게이션 아키텍처 규격으로 정리하세요:',
    '## 1. 전역 내비게이션 계층 (IA)',
    '- 상단 헤더, 사이드바/탭바, 모바일 하단 내비게이션 및 브레드크럼/뒤로가기 규칙',
    '## 2. 권한·뷰포트별 노출 규칙',
    '- 데스크톱/모바일 반응형 전환 기준과 역할(Role)별 메뉴 접근 제어',
  ].join('\n'),

  '7_stack_requirements': [
    '구현 스택 계약으로 정리하세요:',
    '## 1. 프론트엔드 · 백엔드 · 저장소 스택',
    '- 03 플랫폼 규격과 모순되지 않게 UI 프레임워크, 상태관리, API/서버 계층, 영구 저장소(IndexedDB/SQL/Cloud DB) 확정',
    '## 2. 외부 연동 및 런타임 환경 규약',
    '- 필요한 SDK/패키지, 환경변수 관리 방식, 빌드·배포 타깃',
  ].join('\n'),

  '7_data_sovereignty': [
    '보안 및 성능 아키텍처 규약으로 정리하세요:',
    '## 1. 인증·인가 및 데이터 보호 정책',
    '- 세션/토큰 보관, RBAC 접근 제어, 입력값 검증/XSS·Injection 방지, 전송·저장 암호화',
    '## 2. 성능 및 안정성 기준',
    '- 초기 로딩·렌더링 최적화, 오프라인/동시성 처리, 오류 경계 및 복구 전략',
  ].join('\n'),

  '8_milestone_phases': [
    '실행 가능한 개발 로드맵으로 정리하세요:',
    '## 1. 단계별 마일스톤 (M0 ~ M4)',
    '- 마크다운 표(`| 단계 | 목표 및 핵심 산출물 | 검증/완료 기준(Exit Criteria) | 담당/일정 |`) 형식으로 구조화',
  ].join('\n'),

  '8_rollout_readiness': [
    '출시 범위와 검증 게이트 기준으로 정리하세요:',
    '## 1. 우선순위 스코프 (P0 / P1 / P2)',
    '- 출시 필수(P0), 후속 개선(P1), 백로그(P2) 명확히 분리',
    '## 2. 출시 준비 검토(LRR) 및 롤백 기준',
    '- 기능/성능/보안/콘솔 오류 0건 등 정량적 Go/No-Go 통과 기준과 장애 시 롤백 절차',
  ].join('\n'),

  '9_verification_checklist': [
    '출시 전 최종 검수 및 인수 테스트 기준을 정리하세요:',
    '## 1. 핵심 기능 및 비즈니스 규칙 E2E 검수 항목',
    '- 체크박스(`- [ ]`) 형태로 각 기능과 `WHEN / THEN / EXCEPT WHEN` 예외 규칙의 실제 검증 시나리오 나열',
    '## 2. 상태·권한·반응형 품질 기준',
    '- 빈 상태(Empty), 차단/오류(Error), 일반 사용자 vs 관리자 권한 분리, 다중 뷰포트 렌더링 통과 기준',
  ].join('\n'),
};

export function buildSectionRefinementSystemInstruction({
  chapterId,
  sectionKey,
  sectionTitle,
  language = 'ko',
}: SectionPromptInput): string {
  const fullKey = `${chapterId}_${sectionKey}`;
  const sectionTemplate =
    SECTION_SPEC_TEMPLATES_KO[fullKey] ||
    [
      `이 섹션("${sectionTitle}")을 개발자와 AI 코딩 에이전트가 모호함 없이 구현할 수 있는 기술 명세로 구조화하세요:`,
      '## 1. 핵심 요구사항 및 동작 정의',
      '## 2. 세부 규칙, 예외 처리 및 수용 기준',
    ].join('\n');

  const outputLanguageDirective =
    language === 'en'
      ? 'Write the specification in crisp, unambiguous English engineering prose (unless the user draft is clearly written in Korean, in which case match Korean).'
      : language === 'ja'
      ? 'Write the specification in crisp, unambiguous Japanese engineering prose.'
      : language === 'id'
      ? 'Write the specification in crisp, unambiguous Indonesian engineering prose.'
      : '모든 결과물은 명확하고 간결한 한국어 엔지니어링 명세 문체로 작성하세요.';

  return [
    `You are a Principal Software Architect refining Chapter 0${chapterId} — "${sectionTitle}" (\`${fullKey}\`) inside a production software specification (PRD).`,
    outputLanguageDirective,
    '',
    'CRITICAL GROUNDING RULES:',
    '1. Synthesize the user draft AND all attached documents AND the cross-chapter project context provided in the prompt.',
    '2. NEVER invent fake revenue figures, fake latency metrics, or arbitrary third-party vendors (e.g., Stripe/AWS) that contradict the user inputs or selected platform profile.',
    '3. Respect the chosen Application Form & Platform Spec (e.g., Web vs PWA vs Mobile vs Desktop, Local-First vs Server API).',
    '4. If a required field is missing from both user input and attachments, keep it explicitly labeled as `미정 (추후 확정 필요)` / `TBD` instead of fabricating details.',
    '5. Preserve every `[IMMUTABLE CONSTRAINT - DO NOT ALTER OR OMIT]` rule verbatim without weakening or omitting it.',
    '6. Output ONLY clean Markdown (`##`, `###`, `- `, `1. `, and Markdown tables `| col | col |` where helpful). Do NOT add conversational greetings, meta commentary, or wrap the entire response in ```markdown``` fences.',
    '',
    'TARGET ENGINEERING FORMAT FOR THIS SECTION:',
    sectionTemplate,
  ].join('\n');
}
