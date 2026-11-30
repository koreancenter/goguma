# GOGUMA Studio 전면 리팩토링 로드맵 (`roadmap.md`)

> **문서 목적**: 비개발자(도메인 전문가)가 하드코딩된 가짜 샘플의 간섭 없이 **AI 가이드 + 무(無)샘플 라이브 청사진**을 통해 개발 계획을 구조화하고, 바이브 코딩 툴(Cursor, Claude Code, Windsurf)에 오차 없이 주입할 수 있는 프로덕션 사양서 컴파일러로 전면 재설계하기 위한 단계별 실행 계획.

---

## 1. 리팩토링 핵심 방향 (AS-IS → TO-BE)

### 현재 구조(AS-IS)의 근본 한계
1. **가짜 샘플의 인지적 간섭**: `src/lib/prototypeCompiler.ts`의 `synthesizedDefaultData`가 사용자가 입력한 기능 문장을 임의의 테이블 행(`대기 / 진행중 / 완료`)으로 욱여넣고, `SpecPreviewPanel.tsx`가 미입력 시 `'고객명, 연락처, 상태, 금액, 메모'`를 강제 주입하여 모든 기획을 고정된 CRUD 어드민 틀로 왜곡함.
2. **수동 편집 중심 & AI의 수동성**: `WritingCanvas.tsx`는 사용자가 먼저 텍스트를 입력해야만 섹션별 `AI 정제`를 실행할 수 있으며, `TemplatesPage.tsx`의 `parseRawIdeaToStandardPlan` 역시 LLM이 아닌 4종 정적 템플릿 키워드 매칭임.
3. **비개발자 장벽 & 용어 불친절**: Ch2(사용자/권한)와 Ch7(아키텍처/보안)에 인터랙티브 위젯이 없고, `Tooltip.tsx`는 버튼 라벨용일 뿐 `RBAC`, `Enum`, `PK/FK`, `SLO`, `Kill-Switch` 등 기술 용어 설명 레이어가 부재함.
4. **컴파일러·상태 단절 버그**:
   * `DomainRulesSection.tsx`가 구현되어 있으나 `WritingCanvas.tsx`에서 마운트되지 않음.
   * `App.tsx`의 `handleApplyPrdTemplate`이 모든 템플릿 입력을 Chapter `1` 키로 저장함.
   * `markdownBundleCompiler.ts`의 `05_ARCH_CONSTITUTION.md`가 Ch1/Ch7 선택을 무시하고 `React 19 + Vite + 럭셔리 모노크롬`을 하드코딩함.
   * `translateColumnToProp`(번들 컴파일러), `toSemanticProp`(프리뷰 패널), `VisualSchemaBridgeWidget`의 스키마 필드명 변환 규칙이 3중으로 분산·충돌하며 미등록 한글 컬럼이 모두 `'fieldValue'`로 중복 생성됨.

### 목표 구조(TO-BE): 3단 하이브리드 아키텍처
1. **Zero Fake Sample (무샘플 청사진)**: 미입력 슬롯을 가짜 데이터로 채우지 않고, 사용자가 실제 확정한 항목만 **0ms 결정론적 청사진(Live Blueprint)**으로 즉시 시각화.
2. **Active AI Co-Architect (능동형 AI 가이드)**: 아이디어 한 줄만 입력해도 AI(`server.ts` `/api/gemini/stream` 및 Ollama 연동)가 도메인 질문을 던지고, 쉬운 선택지·용어 번역·챕터 초안·**온디맨드 도메인 전용 프로토타입**을 생성.
3. **Deterministic Anti-Drift Harness (결정론적 통제력 유지)**: 최종 `11종 사양서`, `Spec Lock`(`[IMMUTABLE CONSTRAINT]`), `00_EXECUTION_PLAYBOOK.md`, `.cursorrules`/`CLAUDE.md` 컴파일은 100% 결정론적 코드로 유지해 AI 코딩 툴 주입 전 예측 가능성 보장.

---

## 2. 단계별 리팩토링 로드맵

### Phase 0: 무결성 수복 및 단절 버그 긴급 제거 (기반 안정화)
> **목표**: 현재 코드베이스에 존재하는 사양서 모순, Dead Code, 스키마 충돌 버그를 먼저 제거해 단일 진실 공급원(SSOT)을 확립한다.

* **0-1. 도메인 규칙 빌더 연결 (`WritingCanvas.tsx`, `DomainRulesSection.tsx`)**
  * `WorkspaceView.tsx`에서 이미 전달 중인 `onBusinessRulesChange` prop을 `WritingCanvas.tsx`에서 수신하여 Ch4(`4_business_rules`) 하단에 `DomainRulesSection`을 정상 마운트.
  * 규칙 추가/수정/잠금 상태가 IndexedDB(`localDb.ts`) 및 `businessRulesSerializer.ts`와 즉시 동기화되도록 검증.
* **0-2. 템플릿 & 프롬프트 키 매핑 정합성 수정**
  * `App.tsx`의 `handleApplyPrdTemplate`이 모든 키를 `chapterId = 1`로 저장하던 로직 수정 → `standardTemplates.ts`의 `formInputs` 키를 정식 `${chapterId}_${sectionKey}` 규격(`1_project_name`, `2_target_persona`, `3_key_features`, `4_data_columns`, `6_pages_structure` 등)으로 재구조화.
  * `src/lib/sectionSpecPrompts.ts`의 `'5_design_system'` 키를 실제 `chapterData.ts` Ch5 섹션 키인 `'5_brand_mood'`, `'5_ui_tone'`으로 분리 매핑하고 `'1_app_platform'` 등 누락 키 보완.
* **0-3. 스키마 컬럼 변환기 단일 유틸 통합 (`src/lib/schemaTranslator.ts` 신설)**
  * `markdownBundleCompiler.ts`의 `translateColumnToProp`(`'fieldValue'` 중복 키 버그), `SpecPreviewPanel.tsx`의 `toSemanticProp`, `VisualSchemaBridgeWidget.tsx`의 프로퍼티 생성 로직을 `schemaTranslator.ts` 하나로 통합.
  * 인식 불가능한 한글/다국어 컬럼은 중복 없는 시맨틱/인덱스 키(`customField_1`, `customField_2` 등)로 고유성 보장 + 추론된 타입(`string | number | boolean | datetime | enum`) 함께 반환.
* **0-4. 기술 스택·디자인 토큰 하드코딩 제거**
  * `markdownBundleCompiler.ts`의 `05_ARCH_CONSTITUTION.md`, `11_system-instructions.md`, `.cursorrules`, `CLAUDE.md`가 Ch1 `plan.metadata.appProfile.formType` 및 Ch7 `7_stack_requirements` 값을 동적으로 반영하도록 분기 처리(웹/PWA vs 하이브리드 모바일 vs 네이티브 Swift/Kotlin vs 데스크톱 Electron/Tauri).
  * `DesignSystemInteractiveWidget.tsx`(182, 189행)에서 서체·인풋 변경 시 `"수미 블랙 & 럭셔리 사파이어 블루 모노크롬"`을 덮어쓰는 하드코딩 제거 → 현재 활성 프리셋 명칭을 동적 반영.
* **0-5. 위젯 상태 역수화(Hydration) 및 튜토리얼 DOM 정합성 복구**
  * `FeatureMappingInteractiveWidget.tsx`, `RoadmapInteractiveWidget.tsx`가 초기 마운트 시 정적 기본값 대신 저장된 `formInputs` 및 `plan`에서 기존 항목을 파싱해 복원하도록 개선.
  * `TutorialContext.tsx`가 참조하는 `targetId` (`workspace-header`, `project-name-input`, `vision-context-section`, `dispatch-button`)를 실제 DOM 요소에 연결하거나 Phase 2의 AI 온보딩 가이드로 대체.

---

### Phase 1: 하드코딩 샘플 전면 제거 & 「무(無)샘플 라이브 청사진」 전환
> **목표**: 작업에 방해되는 가짜 CRUD 샘플과 임의 기본값을 완전히 걷어내고, 우측 패널을 0ms 실시간 기획 청사진 뷰로 재편한다.

* **1-1. 가짜 샘플 데이터 및 억지 기본값 삭제**
  * `src/lib/prototypeCompiler.ts`: `synthesizedDefaultData`가 기능 문장을 가짜 레코드로 변환하는 로직, 고정 `fieldLabels`(`항목명/대상·담당/분류·일정/세부 내용`), 고정 `대기/진행중/완료` 3상태, 기본 4화면 fallback(`서비스 홈/기능·데이터 체험/입력 폼/이용 흐름`) 제거.
  * `src/components/preview/SpecPreviewPanel.tsx`: `4_data_columns` 미입력 시 `'고객명, 연락처, 상태, 금액, 메모'`를 강제 주입하던 fallback 제거.
  * `src/lib/initialPlan.ts`: `deploymentProfile`의 하드코딩된 `GOOGLE_CLOUD_RUN`, `$100/mo`, `KR-ID-2026-EXP` 제거(미확정 상태 유지).
* **1-2. 우측 `SpecPreviewPanel` 기본 탭 재구성: `blueprint` (무샘플 라이브 청사진)**
  * 기존 기본 탭(`prototype`)을 **`blueprint`(라이브 기획 청사진)**으로 교체.
  * **표시 내용 (100% 사용자 실제 입력 기반, 0ms 결정론적 렌더링)**:
    * 서비스 정의·플랫폼·타깃 역할 요약 카드
    * 확정된 기능 & 사용자 흐름(Happy Path) 체인
    * 정의된 데이터 필드 & 잠긴 규칙(`Lock`) 배지
    * 아직 비어 있는 필수 슬롯(`미정 · AI에게 추천받기` 클릭 시 좌측 해당 섹션/AI 가이드로 점프)
* **1-3. `prototype` 탭을 「온디맨드 AI 도메인 시뮬레이션」으로 전환**
  * 상시 범용 CRUD HTML 컴파일을 중단하고, 사용자가 원할 때 **`[현재 기획안으로 도메인 프로토타입 생성]`** 버튼을 실행하면 AI가 Ch1~Ch6 입력을 바탕으로 **해당 도메인 전용 화면·상태값·실제 맥락 예시**를 단일 HTML로 합성해 샌드박스 iframe에 표시.
  * 생성된 프로토타입은 프로젝트 상태(`CompiledArtifactEntity.prototypeHtml` 등)에 캐싱되어 불필요한 재호출 방지 및 `prototype.html` ZIP 내보내기 유지.

---

### Phase 2: 능동형 AI 아키텍트 가이드 엔진 구축 (Active AI Co-Architect)
> **목표**: “글을 써야만 AI가 정리해 주는 편집기”에서 “AI가 질문하고 구조화를 이끌어 주는 플래너”로 전환한다.

* **2-1. AI 아이디어 인터뷰 위저드 구현 (`src/lib/aiArchitectGuide.ts`, `AiInterviewModal.tsx`)**
  * `server.ts`에 이미 구현된 `/api/gemini/stream` (SSE 스트리밍)과 Ollama `/api/ollama/chat`을 활용해 **대화형/단계형 아키텍트 위저드** 구축.
  * 사용자가 아이디어 한 줄(예: *“동네 반찬가게 정기구독 예약 웹앱”*)만 입력하면 AI가 도메인 특화 핵심 질문 5~7개(가입 방식, 결제/정산 흐름, 취소·환불 예외, 운영자 관리 범위 등)를 쉬운 선택지(예/아니오/직접입력)로 제시.
  * 완료 시 9개 챕터(`formInputs`), 초기 화면 구조(`plan.navigation.pageStructure`), 핵심 `DomainBusinessRule`까지 JSON 스키마 기반으로 일괄 생성.
* **2-2. `TemplatesPage.tsx` “자유 메모 변환” AI 고도화**
  * `parseRawIdeaToStandardPlan`이 정적 4종 템플릿 매칭에 그치지 않고, AI 활성 시 사용자 메모를 분석해 맞춤형 9챕터 초안을 생성하도록 연결(오프라인/API 키 미설정 시에만 기존 4종 정적 매칭 fallback 유지).
* **2-3. 빈 섹션에서의 능동형 초안 제안 (`WritingCanvas.tsx`)**
  * 현재 `WritingCanvas.tsx:118`에서 입력값이 없으면 에러 메시지를 띄우는 동작을 개선 → 비어있는 섹션에서는 타 챕터 맥락(`buildChapterAIContext`)을 참조해 **`[AI 초안 제안받기]`** 또는 **3문항 퀵 가이드**를 제공.

---

### Phase 3: 비개발자 용어 번역 & Ch2·Ch7 의사결정 트리 위젯
> **목표**: 코딩 지식이 없는 도메인 전문가가 기술 용어에 압도되지 않고 합리적인 기술 결정을 내릴 수 있게 한다.

* **3-1. 전역 인라인 기술 용어 사전 (`src/lib/techGlossary.ts` + `TermBadge.tsx`)**
  * `chapterData.ts`, 위젯, `SpecPreviewPanel`에 등장하는 주요 용어(`RBAC`, `Enum`, `PK/FK`, `Zod`, `PWA`, `Local-First`, `REST API`, `TLS`, `XSS`, `CI/CD`, `Canary`, `SLO`, `Kill-Switch` 등)에 인라인 `?` 팝오버 부착.
  * 각 용어 설명은 **① 비유 기반 1줄 뜻, ② 내 서비스에서의 역할, ③ 선택 시 비용/복잡도 트레이드오프** 3단으로 구성.
* **3-2. Ch2 전용 위젯 신설 (`TargetRbacInteractiveWidget.tsx`)**
  * 역할(예: `일반 회원`, `가게 사장님`, `최고 관리자`)을 칩 형태로 추가하고, 기능별 접근 권한(조회/생성/수정/삭제/예외승인)을 체크박스로 설정하면 `2_target_persona` 마크다운 RBAC 표와 시뮬레이션 권한 규칙이 자동 생성.
* **3-3. Ch7 전용 “질문형 스택·보안 의사결정 트리” 신설 (`ArchitectureDecisionWidget.tsx`)**
  * 기술 스택 이름을 직접 적는 대신 비개발자가 답할 수 있는 4가지 질문 카드로 구성:
    1. *사용자 로그인과 다른 기기 간 데이터 동기화가 필요한가요?* → 로컬 저장(IndexedDB) vs 클라우드 인증+DB(Supabase/Firebase/PostgreSQL) 추천
    2. *초기 트래픽 및 운영 예산 규모는?* → 서버리스 무료/저비용 구성 vs 전용 서버 구성 추천
    3. *결제·주민번호·의료 등 민감 데이터가 포함되나요?* → 자동 보안 체크리스트(`7_data_sovereignty` & `07_SECURITY.md`) 활성화
    4. *외부 연동이 필요한가요?* → 결제(PG), 소셜 로그인, 알림톡/이메일, 지도 등 필요 SDK 목록 자동 기입
* **3-4. Ch8 로드맵 뷰 이중화 (`RoadmapInteractiveWidget.tsx`)**
  * 비개발자용 **「심플 출시 단계 뷰 (MVP → 테스트 → 정식 오픈)」**와 개발자용 **「빅테크 표준 뷰 (M0–M4, P0–P2, LRR)」** 전환 토글 제공.

---

### Phase 4: 다중 엔터티 스키마 확장 & 교차 챕터 갭 체커(Spec Linter)
> **목표**: 실제 풀스택 구현에 필요한 기술 명세 깊이를 보강하고, 사양서 추출 전 모순과 누락을 자동 검증한다.

* **4-1. 다중 엔터티 & 관계 모델링 (`VisualSchemaBridgeWidget.tsx`, `markdownBundleCompiler.ts`)**
  * 단일 `MainResourceEntity` 한계를 넘어 복수 엔터티(예: `User`, `Booking`, `Payment`) 추가 및 1:N 연결 관계 설정 지원.
  * `06_DATA_SCHEMA.md` 및 `SpecPreviewPanel` `DevHub`의 TypeScript/Zod, SQL DDL, API 라우트가 다중 엔터티를 반영해 생성되도록 확장.
* **4-2. 환경변수(`.env.example`) 및 외부 연동 명세 자동 산출**
  * Ch3/Ch7에서 선택된 인증·DB·결제·AI·알림 기능에 따라 `09_ENV_SETUP.md`에 실제 필요한 환경변수 키, 발급 경로, 보안 주의사항(클라이언트 노출 금지 키 vs `VITE_` 공개 키 구분)을 구체적으로 명시.
* **4-3. 교차 챕터 일관성 감사기 (`src/lib/specGapAnalyzer.ts`)**
  * Ch9 `PromptExtractionHub` 진입 시 및 `blueprint` 청사진 상단에 **Spec Readiness 점수 & 갭 리포트** 표시:
    * **규칙 기반(0ms) 검사**: 플랫폼(Ch1) ↔ 스택(Ch7) 충돌 여부, 기능(Ch3) 대비 데이터 필드(Ch4) 누락, 화면(Ch6) 고아 라우트 검사, 미해결 `TBD` 항목 집계.
    * **AI 기반(선택) 엣지 케이스 감사**: *“예약 기능은 있는데 취소/환불 예외 규칙(`WHEN/THEN`)이 없습니다”* 같은 도메인 논리 구멍을 탐지하고 원클릭 보완 제안.

---

### Phase 5: 테스트 인프라 구축 및 바이브 코딩 E2E 검증
> **목표**: 리팩토링된 컴파일러가 어떤 도메인 입력에서도 깨지지 않는 스펙과 프롬프트를 생성하는지 자동 검증한다.

* **5-1. 결정론적 컴파일러 단위 테스트 도입 (Vitest)**
  * `schemaTranslator.ts`: 한글/영문/특수문자 혼합 컬럼 입력 시 중복 키 `0건` 보장 테스트.
  * `markdownBundleCompiler.ts` + `businessRulesSerializer.ts`: 모든 6종 플랫폼(`web_responsive`~`multi_platform`)별 `05_ARCH_CONSTITUTION.md` 정합성 테스트 및 `Spec Lock` 태그 손실 `0건` 테스트.
  * `specGapAnalyzer.ts`: 의도적 모순/누락 픽스처에 대한 탐지 정확도 검증.
* **5-2. 바이브 코딩 E2E 골든 시나리오 검증**
  * 비개발자 페르소나 기준으로 3개 이종 도메인(① 예약/일정형, ② 커머스/결제형, ③ 커뮤니티/콘텐츠형)을 AI 인터뷰부터 ZIP 추출까지 완주 테스트.
  * 추출된 ZIP(`00_EXECUTION_PLAYBOOK.md`, `docs/*`, `.cursorrules`, `prototype.html`)을 실제 AI 코딩 에이전트(Cursor / Claude Code)에 주입해 Phase 1~3 구현 시 컴파일 오류 및 스펙 이탈 여부를 검수.

---

## 3. 실행 우선순위 매트릭스

| 순위 | Phase | 핵심 기대 효과 | 선행 조건 |
| :---: | :--- | :--- | :--- |
| **1** | **Phase 0** (버그·단절 수복) | 규칙 빌더 복구, 스키마 중복 키 제거, 플랫폼/디자인 하드코딩 모순 해결 | 없음 |
| **2** | **Phase 1** (무샘플 청사진 전환) | 가짜 CRUD 샘플의 인지적 방해 제거, 신뢰도 높은 0ms 청사진 제공 | Phase 0-3 |
| **3** | **Phase 2** (AI 인터뷰 가이드) | 비개발자의 백지 공포 해소, 아이디어 → 9챕터 구조화 속도 혁신 | Phase 0-2 |
| **4** | **Phase 3** (용어 사전 + Ch2/Ch7 위젯) | 코딩 지식 없는 사용자의 자력 기술 의사결정 가능 | Phase 0-4 |
| **5** | **Phase 4** (다중 스키마 + 갭 체커) | 풀스택 구현 품질 향상 및 AI 주입 전 논리 누락 사전 차단 | Phase 0, 1 |
| **6** | **Phase 5** (테스트 & E2E 검증) | 리팩토링 회귀 방지 및 실제 바이브 코딩 성공률 보증 | Phase 0~4 |
