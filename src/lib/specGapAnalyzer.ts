import { DomainBusinessRule, FormInputEntity, Language, SitePlan } from '../types';
import { getAISettings, getActiveAILabel } from './aiConfig';
import { getChapters } from './chapterData';
import {
  getSectionBusinessRules,
  hasMeaningfulRuleContent,
  isChapterOrSectionLocked,
} from './businessRulesSerializer';
import { extractProjectTitleFromInput, stripHtmlToPlainText } from './documentAttachmentParser';
import { resolveMultiEntitySchemas } from './schemaTranslator';

export type SpecGapSeverity = 'critical' | 'warning' | 'info';

export interface SpecGapIssue {
  id: string;
  severity: SpecGapSeverity;
  category: 'platform_stack' | 'feature_schema' | 'screen_route' | 'security' | 'placeholder' | 'relation';
  title: string;
  detail: string;
  targetChapter: number;
  targetSection?: string;
}

export interface DeterministicGapReport {
  confirmedPillars: number;
  totalPillars: number;
  criticalCount: number;
  warningCount: number;
  infoCount: number;
  issues: SpecGapIssue[];
}

export interface AiEdgeCaseFinding {
  id: string;
  severity: SpecGapSeverity;
  title: string;
  rationale: string;
  suggestedRule: {
    when: string;
    then: string;
    exception: string;
  };
  targetChapter: number;
  targetSection: string;
}

export interface AiEdgeCaseAuditResult {
  findings: AiEdgeCaseFinding[];
  modelLabel: string;
}

function localized(
  language: Language,
  map: { ko: string; en: string; ja?: string; id?: string }
): string {
  if (language === 'en') return map.en;
  if (language === 'ja') return map.ja || map.en;
  if (language === 'id') return map.id || map.en;
  return map.ko;
}

/**
 * 0ms deterministic cross-chapter spec linter.
 * Audits platform/stack alignment, feature-to-schema coverage, route integrity,
 * security compliance, relational integrity, and unresolved TBD placeholders.
 */
export function analyzeSpecGapsDeterministic(
  plan: SitePlan,
  formInputs?: Record<string, FormInputEntity>,
  lockedChapters: number[] = [],
  language: Language = 'ko'
): DeterministicGapReport {
  const issues: SpecGapIssue[] = [];

  const projectName =
    extractProjectTitleFromInput(formInputs?.['1_project_name']?.userRawInput || '') ||
    extractProjectTitleFromInput(plan.metadata?.projectName || '');
  const purpose =
    stripHtmlToPlainText(formInputs?.['1_problem_background']?.userRawInput || '') ||
    stripHtmlToPlainText(plan.metadata?.projectOverview?.purpose || '');
  const targetPersona =
    stripHtmlToPlainText(formInputs?.['2_target_persona']?.userRawInput || '') ||
    stripHtmlToPlainText(plan.metadata?.projectOverview?.target || '');
  const keyFeaturesText = stripHtmlToPlainText(formInputs?.['3_key_features']?.userRawInput || '');
  const happyPathText = stripHtmlToPlainText(formInputs?.['3_happy_path']?.userRawInput || '');
  const stackText = stripHtmlToPlainText(formInputs?.['7_stack_requirements']?.userRawInput || '');
  const securityText = stripHtmlToPlainText(formInputs?.['7_data_sovereignty']?.userRawInput || '');

  const pages = plan.navigation?.pageStructure || [];
  const entities = resolveMultiEntitySchemas(
    plan,
    formInputs?.['4_data_columns']?.userRawInput || '',
    {
      reservedCamelKeys: ['id', 'createdAt', 'updatedAt'],
      reservedSnakeKeys: ['id', 'created_at', 'updated_at'],
    }
  );
  const totalFieldCount = entities.reduce((acc, e) => acc + e.fields.length, 0);

  // Collect all structured business rules across chapters
  const allRules: DomainBusinessRule[] = [];
  if (formInputs) {
    for (const entry of Object.values(formInputs)) {
      if (!entry) continue;
      for (const r of getSectionBusinessRules(entry)) {
        if (hasMeaningfulRuleContent(r)) allRules.push(r);
      }
    }
  }
  const ch4RuleProse = stripHtmlToPlainText(formInputs?.['4_business_rules']?.userRawInput || '');
  const combinedRulesCorpus = `${ch4RuleProse}\n${allRules
    .map((r) => `${r.when} ${r.then} ${r.exception}`)
    .join('\n')}`.toLowerCase();

  const corePillars = [
    Boolean(projectName && purpose),
    Boolean(targetPersona),
    Boolean(keyFeaturesText),
    Boolean(totalFieldCount > 0),
    Boolean(pages.length > 0),
  ];
  const confirmedPillars = corePillars.filter(Boolean).length;

  // 1. Platform (Ch.1) <-> Tech Stack (Ch.7) Consistency
  const formType =
    plan.metadata?.appProfile?.formType ||
    (plan.metadata?.platform === 'APP' ? 'mobile_hybrid' : 'web_responsive');
  const pwaSupport = plan.metadata?.appProfile?.pwaSupport || 'none';
  const stackLower = stackText.toLowerCase();

  if (
    formType === 'mobile_native' &&
    (stackLower.includes('indexeddb') || stackLower.includes('react dom') || stackLower.includes('vite'))
  ) {
    issues.push({
      id: 'gap-platform-native-web-conflict',
      severity: 'critical',
      category: 'platform_stack',
      title: localized(language, {
        ko: '네이티브 모바일(Ch.1)과 브라우저 전용 스택(Ch.7) 충돌',
        en: 'Native Mobile (Ch.1) conflicts with Browser Stack (Ch.7)',
      }),
      detail: localized(language, {
        ko: 'Ch.1에서 네이티브 앱(Swift/Kotlin)을 선택했으나 Ch.7 스택에 IndexedDB/Vite 등 웹 전용 런타임이 포함되어 있습니다.',
        en: 'Ch.1 selects Native Mobile, while Ch.7 references browser-only IndexedDB or Vite tooling.',
      }),
      targetChapter: 7,
      targetSection: 'stack_requirements',
    });
  }

  if (
    (formType === 'web_pwa' || pwaSupport === 'offline_first') &&
    stackText &&
    !stackLower.includes('indexeddb') &&
    !stackLower.includes('service worker') &&
    !stackLower.includes('local') &&
    !stackLower.includes('오프라인') &&
    !stackLower.includes('로컬')
  ) {
    issues.push({
      id: 'gap-pwa-offline-stack-missing',
      severity: 'warning',
      category: 'platform_stack',
      title: localized(language, {
        ko: 'PWA 오프라인 전략 대비 Ch.7 로컬 저장소 명세 누락',
        en: 'Offline-first PWA enabled without local storage strategy in Ch.7',
      }),
      detail: localized(language, {
        ko: '오프라인 PWA가 활성화되어 있으나 Ch.7 기술 스택에 Service Worker/IndexedDB 동기화 전략이 명시되지 않았습니다.',
        en: 'PWA offline support is enabled in Ch.1, yet Ch.7 lacks Service Worker or IndexedDB sync details.',
      }),
      targetChapter: 7,
      targetSection: 'stack_requirements',
    });
  }

  // 2. Features (Ch.3) <-> Data Schema & Business Rules (Ch.4)
  const featureCorpus = `${keyFeaturesText}\n${happyPathText}`.toLowerCase();
  const schemaFieldCorpus = entities
    .flatMap((e) => e.fields.map((f) => `${f.label} ${f.camelCase}`))
    .join(' ')
    .toLowerCase();
  const schemaCorpus = entities
    .map((e) => `${e.name} ${e.fields.map((f) => `${f.label} ${f.camelCase}`).join(' ')}`)
    .join(' ')
    .toLowerCase();

  if (keyFeaturesText && totalFieldCount === 0) {
    issues.push({
      id: 'gap-features-without-schema',
      severity: 'critical',
      category: 'feature_schema',
      title: localized(language, {
        ko: 'Ch.3 핵심 기능은 정의됐으나 Ch.4 데이터 항목이 비어 있음',
        en: 'Core features defined (Ch.3) without any Ch.4 data fields',
      }),
      detail: localized(language, {
        ko: 'AI 코딩 에이전트가 DB 테이블과 Zod 검증 스키마를 만들 수 있도록 Ch.4에서 최소 1개 엔터티와 필드를 정의해 주세요.',
        en: 'Define at least one entity and its fields in Ch.4 so agents can generate SQL tables and Zod schemas.',
      }),
      targetChapter: 4,
      targetSection: 'data_columns',
    });
  }

  const hasPaymentFeature =
    featureCorpus.includes('결제') ||
    featureCorpus.includes('구독') ||
    featureCorpus.includes('정산') ||
    featureCorpus.includes('payment') ||
    featureCorpus.includes('billing') ||
    featureCorpus.includes('stripe') ||
    featureCorpus.includes('toss');

  if (hasPaymentFeature) {
    const hasAmountInSchema =
      schemaFieldCorpus.includes('금액') ||
      schemaFieldCorpus.includes('가격') ||
      schemaFieldCorpus.includes('요금') ||
      schemaFieldCorpus.includes('amount') ||
      schemaFieldCorpus.includes('price') ||
      schemaFieldCorpus.includes('fee');
    if (totalFieldCount > 0 && !hasAmountInSchema) {
      issues.push({
        id: 'gap-payment-missing-schema-field',
        severity: 'warning',
        category: 'feature_schema',
        title: localized(language, {
          ko: '결제/정산 기능 대비 Ch.4 결제 금액·상태 필드 누락',
          en: 'Payment feature lacks amount/billing fields in Ch.4 schema',
        }),
        detail: localized(language, {
          ko: 'Ch.3에 결제 관련 기능이 있으나 Ch.4 스키마에 결제금액(priceAmount) 또는 결제상태 필드가 감지되지 않았습니다.',
          en: 'Ch.3 mentions payments, but Ch.4 has no amount or billing status field.',
        }),
        targetChapter: 4,
        targetSection: 'data_columns',
      });
    }

    const hasRefundRule =
      combinedRulesCorpus.includes('환불') ||
      combinedRulesCorpus.includes('취소') ||
      combinedRulesCorpus.includes('웹훅') ||
      combinedRulesCorpus.includes('중복') ||
      combinedRulesCorpus.includes('refund') ||
      combinedRulesCorpus.includes('cancel') ||
      combinedRulesCorpus.includes('webhook');
    if (!hasRefundRule) {
      issues.push({
        id: 'gap-payment-missing-refund-rule',
        severity: 'warning',
        category: 'feature_schema',
        title: localized(language, {
          ko: '결제 기능은 있으나 환불·실패 예외 규칙(WHEN/THEN)이 없음',
          en: 'Payment flow has no refund or failure exception rule (Ch.4)',
        }),
        detail: localized(language, {
          ko: '결제 실패, 중복 승인(멱등성), 부분/전액 환불 기한 조건을 Ch.4 비즈니스 규칙에 추가하면 구현 오류가 크게 줄어듭니다.',
          en: 'Add WHEN/THEN rules in Ch.4 covering payment failures, duplicate charges, and refund deadlines.',
        }),
        targetChapter: 4,
        targetSection: 'business_rules',
      });
    }
  }

  const hasBookingFeature =
    featureCorpus.includes('예약') ||
    featureCorpus.includes('일정') ||
    featureCorpus.includes('booking') ||
    featureCorpus.includes('reservation') ||
    featureCorpus.includes('schedule');

  if (hasBookingFeature) {
    const hasDateInSchema =
      schemaFieldCorpus.includes('일시') ||
      schemaFieldCorpus.includes('날짜') ||
      schemaFieldCorpus.includes('시간') ||
      schemaFieldCorpus.includes('date') ||
      schemaFieldCorpus.includes('time') ||
      schemaFieldCorpus.includes('slot');
    if (totalFieldCount > 0 && !hasDateInSchema) {
      issues.push({
        id: 'gap-booking-missing-date-field',
        severity: 'warning',
        category: 'feature_schema',
        title: localized(language, {
          ko: '예약/일정 기능 대비 Ch.4 일시 필드 누락',
          en: 'Booking feature lacks date/time field in Ch.4 schema',
        }),
        detail: localized(language, {
          ko: 'Ch.3에 예약·일정 기능이 포함되어 있으나 Ch.4 스키마에 예약일시(DateTime) 필드가 없습니다.',
          en: 'Ch.3 includes booking or scheduling, but Ch.4 has no DateTime column.',
        }),
        targetChapter: 4,
        targetSection: 'data_columns',
      });
    }

    const hasBookingConflictRule =
      combinedRulesCorpus.includes('중복') ||
      combinedRulesCorpus.includes('취소') ||
      combinedRulesCorpus.includes('마감') ||
      combinedRulesCorpus.includes('겹') ||
      combinedRulesCorpus.includes('overlap') ||
      combinedRulesCorpus.includes('cancel');
    if (!hasBookingConflictRule) {
      issues.push({
        id: 'gap-booking-missing-exception-rule',
        severity: 'warning',
        category: 'feature_schema',
        title: localized(language, {
          ko: '예약 기능은 있으나 중복 예약 차단·취소 예외 규칙 누락',
          en: 'Booking flow lacks double-booking or cancellation rules (Ch.4)',
        }),
        detail: localized(language, {
          ko: '동일 시간대 중복 예약 차단 및 당일 취소 페널티 조건을 Ch.4 WHEN/THEN 규칙에 명시해 주세요.',
          en: 'Specify double-booking prevention and cancellation cutoff rules in Ch.4.',
        }),
        targetChapter: 4,
        targetSection: 'business_rules',
      });
    }
  }

  // Multi-entity relation check
  if (entities.length > 1) {
    const totalRelations = entities.reduce((acc, e) => acc + e.relations.length, 0);
    if (totalRelations === 0) {
      issues.push({
        id: 'gap-multientity-no-relations',
        severity: 'info',
        category: 'relation',
        title: localized(language, {
          ko: `${entities.length}개 엔터티 간 연결 관계(1:N / 1:1) 미설정`,
          en: `${entities.length} entities defined without foreign-key relations`,
        }),
        detail: localized(language, {
          ko: 'Ch.4 엔터티 빌더에서 엔터티 간 관계(예: Booking → User 1:N)를 연결하면 SQL Foreign Key와 하위 API 라우트가 자동 생성됩니다.',
          en: 'Link entity relations (e.g. Booking → User 1:N) in Ch.4 to auto-generate SQL Foreign Keys and nested APIs.',
        }),
        targetChapter: 4,
        targetSection: 'data_columns',
      });
    }
  }

  // 3. Screen Architecture & Routes (Ch.6)
  if (pages.length === 0) {
    issues.push({
      id: 'gap-screens-empty',
      severity: 'critical',
      category: 'screen_route',
      title: localized(language, {
        ko: 'Ch.6 화면 구조(IA) 및 URL 경로가 비어 있음',
        en: 'Screen Architecture & routes are empty (Ch.6)',
      }),
      detail: localized(language, {
        ko: '최소 1개 이상의 핵심 화면과 URL 경로(/dashboard 등)를 Ch.6에서 추가해야 AI가 라우팅을 정확히 구현합니다.',
        en: 'Add at least one screen and route path in Ch.6 so agents build accurate app routing.',
      }),
      targetChapter: 6,
      targetSection: 'pages_structure',
    });
  } else {
    const routeCounts = new Map<string, number>();
    let missingPurposeCount = 0;
    let invalidRouteCount = 0;
    let hasRootRoute = false;

    for (const page of pages) {
      const route = (page.route || page.slug || '').trim();
      if (!route || !route.startsWith('/')) {
        invalidRouteCount++;
      } else {
        if (route === '/') hasRootRoute = true;
        routeCounts.set(route, (routeCounts.get(route) || 0) + 1);
      }
      const purposeStr = stripHtmlToPlainText(page.purpose || page.script || '');
      if (!purposeStr) missingPurposeCount++;
    }

    const duplicateRoutes = Array.from(routeCounts.entries())
      .filter(([, count]) => count > 1)
      .map(([r]) => r);

    if (invalidRouteCount > 0 || duplicateRoutes.length > 0) {
      issues.push({
        id: 'gap-routes-invalid-or-dup',
        severity: 'warning',
        category: 'screen_route',
        title: localized(language, {
          ko: 'Ch.6 화면 경로(Route) 형식 오류 또는 중복 경로 감지',
          en: 'Invalid or duplicate screen routes detected in Ch.6',
        }),
        detail: localized(language, {
          ko:
            duplicateRoutes.length > 0
              ? `중복 경로: ${duplicateRoutes.join(', ')} (모든 화면은 고유한 /경로를 가져야 합니다)`
              : `슬래시(/)로 시작하지 않거나 비어 있는 경로가 ${invalidRouteCount}건 있습니다.`,
          en:
            duplicateRoutes.length > 0
              ? `Duplicate routes: ${duplicateRoutes.join(', ')}`
              : `${invalidRouteCount} screen(s) have missing or non-slash routes.`,
        }),
        targetChapter: 6,
        targetSection: 'pages_structure',
      });
    }

    if (missingPurposeCount > 0) {
      issues.push({
        id: 'gap-screens-missing-purpose',
        severity: 'info',
        category: 'screen_route',
        title: localized(language, {
          ko: `화면 목적(역할) 설명이 비어 있는 페이지 ${missingPurposeCount}건`,
          en: `${missingPurposeCount} screen(s) missing purpose description (Ch.6)`,
        }),
        detail: localized(language, {
          ko: '각 화면에서 사용자가 수행하는 핵심 액션을 한 줄로 적어두면 AI가 빈 화면 없이 컴포넌트를 채워줍니다.',
          en: 'Add a short purpose description to each screen so AI agents scaffold concrete UI modules.',
        }),
        targetChapter: 6,
        targetSection: 'pages_structure',
      });
    }

    if (pages.length > 1 && !hasRootRoute) {
      issues.push({
        id: 'gap-missing-root-route',
        severity: 'info',
        category: 'screen_route',
        title: localized(language, {
          ko: '루트 진입 경로(/)가 정의되지 않음',
          en: 'No root entry route (/) defined in Ch.6',
        }),
        detail: localized(language, {
          ko: '다중 화면 앱에서 첫 진입 경로(/)를 지정하지 않으면 초기 접속 시 리다이렉트 또는 404 혼선이 생길 수 있습니다.',
          en: 'Define a "/" entry screen so multi-page routing resolves cleanly on first load.',
        }),
        targetChapter: 6,
        targetSection: 'pages_structure',
      });
    }
  }

  // 4. Security & Compliance (Ch.7)
  const sensitiveCorpus = `${purpose}\n${keyFeaturesText}\n${schemaCorpus}`.toLowerCase();
  const handlesSensitiveData =
    sensitiveCorpus.includes('결제') ||
    sensitiveCorpus.includes('카드') ||
    sensitiveCorpus.includes('주민') ||
    sensitiveCorpus.includes('의료') ||
    sensitiveCorpus.includes('환자') ||
    sensitiveCorpus.includes('개인정보') ||
    sensitiveCorpus.includes('비밀번호') ||
    sensitiveCorpus.includes('payment') ||
    sensitiveCorpus.includes('password');

  if (handlesSensitiveData && !securityText) {
    issues.push({
      id: 'gap-sensitive-data-no-security-spec',
      severity: 'critical',
      category: 'security',
      title: localized(language, {
        ko: '민감/결제 데이터 취급 대비 Ch.7 보안 원칙 미작성',
        en: 'Sensitive or payment data lacks Ch.7 security specification',
      }),
      detail: localized(language, {
        ko: '개인정보·결제·인증 데이터가 포함되어 있으나 Ch.7 [데이터 주권 및 보안 원칙]이 비어 있습니다. Ch.7 위젯에서 민감 데이터 항목을 체크해 주세요.',
        en: 'PII, auth, or payment data detected while Ch.7 Data Sovereignty & Security is empty.',
      }),
      targetChapter: 7,
      targetSection: 'data_sovereignty',
    });
  }

  // 5. Unresolved TBD / Placeholder Markers across Chapters 1..8
  const chapters = getChapters(language);
  const tbdRegex = /\b(?:tbd|todo)\b|\[미정\]|\?\?\?|작성\s*필요|추후\s*결정/i;
  if (formInputs) {
    for (const ch of chapters) {
      if (ch.id >= 9) continue;
      for (const sec of ch.sections) {
        const key = `${ch.id}_${sec.key}`;
        const plain = stripHtmlToPlainText(formInputs[key]?.userRawInput || '');
        if (!plain) continue;
        if (tbdRegex.test(plain)) {
          issues.push({
            id: `gap-tbd-${key}`,
            severity: 'warning',
            category: 'placeholder',
            title: localized(language, {
              ko: `Ch.0${ch.id} [${sec.title}] 내 미해결(TBD) 항목 존재`,
              en: `Unresolved TBD/TODO marker in Ch.0${ch.id} [${sec.title}]`,
            }),
            detail: localized(language, {
              ko: '사양서 추출 전 미정(TBD/TODO/???)으로 남겨둔 문장을 구체적인 값으로 확정해 주세요.',
              en: 'Resolve TBD/TODO placeholders into concrete requirements before handing off to an AI agent.',
            }),
            targetChapter: ch.id,
            targetSection: sec.key,
          });
        }
      }
    }
  }

  // Respect locked status lightly by sorting critical first
  const severityOrder: Record<SpecGapSeverity, number> = { critical: 0, warning: 1, info: 2 };
  issues.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  const criticalCount = issues.filter((i) => i.severity === 'critical').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;

  return {
    confirmedPillars,
    totalPillars: corePillars.length,
    criticalCount,
    warningCount,
    infoCount,
    issues,
  };
}

function getPreferredGeminiModel(configuredModel?: string): string {
  if (!configuredModel || configuredModel === 'gemini-3.8-flash') {
    return 'gemini-4-hydrogen';
  }
  return configuredModel;
}

async function readSseTextStream(
  response: Response,
  onChunk?: (accumulated: string) => void
): Promise<string> {
  if (!response.body) {
    const fallbackData = await response.json().catch(() => ({}));
    return (fallbackData?.text || '').trim();
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let accumulated = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const events = buffer.split('\n\n');
    buffer = events.pop() || '';

    for (const evt of events) {
      const lines = evt.split('\n');
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload);
          if (parsed.error) throw new Error(parsed.error);
          if (typeof parsed.text === 'string') {
            accumulated += parsed.text;
            onChunk?.(accumulated);
          }
        } catch (err: any) {
          if (err?.message && !err.message.includes('JSON')) {
            throw err;
          }
        }
      }
    }
  }
  return accumulated.trim();
}

function extractJsonObject(raw: string): any {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('AI 응답을 JSON으로 해석하지 못했습니다. 다시 시도해 주세요.');
  }
}

/**
 * Optional On-Demand AI Domain Edge-Case Auditor.
 * Uses user's configured Gemini (/api/gemini/stream) or Ollama (/api/ollama/chat).
 * Never returns fabricated mock findings on failure.
 */
export async function runAiEdgeCaseAudit(params: {
  plan: SitePlan;
  formInputs?: Record<string, FormInputEntity>;
  lockedChapters?: number[];
  language: Language;
  onStreamProgress?: (partialText: string) => void;
}): Promise<AiEdgeCaseAuditResult> {
  const { plan, formInputs, lockedChapters = [], language, onStreamProgress } = params;
  const aiSettings = getAISettings();

  if (aiSettings.provider === 'webllm') {
    throw new Error(
      localized(language, {
        ko: '현재 환경 설정에서 WebLLM이 선택되어 있습니다. 환경 설정(/settings?tab=engine)에서 Gemini 또는 Ollama를 선택해 주세요.',
        en: 'WebLLM is selected in Preferences. Switch to Gemini or Ollama in Settings (/settings?tab=engine).',
      })
    );
  }

  const projectName =
    extractProjectTitleFromInput(formInputs?.['1_project_name']?.userRawInput || '') ||
    plan.metadata?.projectName ||
    'Untitled Project';
  const features = stripHtmlToPlainText(formInputs?.['3_key_features']?.userRawInput || '');
  const happyPath = stripHtmlToPlainText(formInputs?.['3_happy_path']?.userRawInput || '');
  const entities = resolveMultiEntitySchemas(
    plan,
    formInputs?.['4_data_columns']?.userRawInput || ''
  );
  const existingRules = getSectionBusinessRules(formInputs?.['4_business_rules']).filter(
    hasMeaningfulRuleContent
  );
  const stack = stripHtmlToPlainText(formInputs?.['7_stack_requirements']?.userRawInput || '');
  const security = stripHtmlToPlainText(formInputs?.['7_data_sovereignty']?.userRawInput || '');
  const screens = (plan.navigation?.pageStructure || [])
    .map((p) => `${p.name} (${p.route || p.slug || '/'})`)
    .join(', ');

  const specDigest = [
    `Project: ${projectName}`,
    `Platform: ${plan.metadata?.appProfile?.formType || plan.metadata?.platform || 'web_responsive'}`,
    `Features (Ch3):\n${features || '(empty)'}`,
    `Happy Path (Ch3):\n${happyPath || '(empty)'}`,
    `Entities & Fields (Ch4):\n${
      entities.length > 0
        ? entities
            .map(
              (e) =>
                `- ${e.name} (${e.tableName}): ${e.fields.map((f) => f.label).join(', ')} | relations: ${
                  e.relations.map((r) => `${r.type} -> ${r.targetEntityName}`).join(', ') || 'none'
                }`
            )
            .join('\n')
        : '(empty)'
    }`,
    `Existing Business Rules (Ch4):\n${
      existingRules.length > 0
        ? existingRules.map((r, i) => `${i + 1}. WHEN ${r.when} THEN ${r.then} EXCEPT ${r.exception}`).join('\n')
        : '(none)'
    }`,
    `Screens (Ch6): ${screens || '(none)'}`,
    `Stack (Ch7): ${stack || '(unspecified)'}`,
    `Security (Ch7): ${security || '(unspecified)'}`,
    `Ch4 Locked: ${isChapterOrSectionLocked(4, 'business_rules', formInputs, lockedChapters) ? 'YES' : 'NO'}`,
  ].join('\n\n');

  const systemInstruction = `You are a Principal Domain Architect auditing a software PRD for missing domain edge cases, failure modes, race conditions, and authorization/refund/cancellation loopholes.
Analyze the specification digest and propose 3 to 5 HIGH-VALUE missing domain business rules that are NOT already listed in Existing Business Rules.
${
  language === 'ko'
    ? '모든 title, rationale, when, then, exception 문장은 비개발자도 즉시 이해할 수 있는 자연스러운 한국어로 작성하세요.'
    : `Write all strings cleanly in ${language}.`
}
Respond ONLY with strict JSON (no markdown commentary outside JSON):
{
  "findings": [
    {
      "id": "edge_1",
      "severity": "critical" | "warning",
      "title": "Short missing edge-case summary",
      "rationale": "1-2 sentences explaining why omitting this rule breaks production UX or data integrity.",
      "suggestedRule": {
        "when": "Concrete trigger condition",
        "then": "Exact system action / state change",
        "exception": "Fallback / error message / rollback behavior"
      }
    }
  ]
}`;

  const userPrompt = `Audit the following specification and return missing WHEN/THEN/EXCEPT edge-case rules in JSON:\n\n${specDigest}`;

  let rawResponse = '';

  if (aiSettings.provider === 'gemini') {
    const res = await fetch('/api/gemini/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: getPreferredGeminiModel(aiSettings.gemini.model),
        contents: userPrompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          temperature: 0.3,
        },
        apiKey: aiSettings.gemini.apiKey?.trim() || undefined,
      }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(
        errData?.error ||
          localized(language, {
            ko: 'Gemini AI 감사 요청에 실패했습니다. 환경 설정(/settings?tab=engine)의 API 키를 확인해 주세요.',
            en: 'Gemini AI audit request failed. Check your API key in Settings.',
          })
      );
    }
    rawResponse = await readSseTextStream(res, onStreamProgress);
  } else {
    const res = await fetch('/api/ollama/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpoint: aiSettings.ollama.endpoint,
        model: aiSettings.ollama.model || 'qwen2.5-coder',
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: userPrompt },
        ],
        stream: false,
        format: 'json',
      }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(
        errData?.error ||
          localized(language, {
            ko: '로컬 Ollama 서버 응답에 실패했습니다. 환경 설정(/settings?tab=engine)을 확인해 주세요.',
            en: 'Local Ollama request failed. Check Settings.',
          })
      );
    }
    const data = await res.json();
    rawResponse = (data?.text || data?.message?.content || data?.response || '').trim();
    onStreamProgress?.(rawResponse);
  }

  const parsed = extractJsonObject(rawResponse);
  const rawFindings = Array.isArray(parsed?.findings) ? parsed.findings : [];

  const findings: AiEdgeCaseFinding[] = rawFindings
    .slice(0, 6)
    .map((item: any, idx: number) => ({
      id: typeof item?.id === 'string' && item.id ? item.id : `ai_edge_${idx + 1}`,
      severity: item?.severity === 'critical' ? 'critical' : 'warning',
      title: String(item?.title || `Edge Case #${idx + 1}`).trim(),
      rationale: String(item?.rationale || '').trim(),
      suggestedRule: {
        when: String(item?.suggestedRule?.when || '').trim(),
        then: String(item?.suggestedRule?.then || '').trim(),
        exception: String(item?.suggestedRule?.exception || '').trim(),
      },
      targetChapter: 4,
      targetSection: 'business_rules',
    }))
    .filter((f: AiEdgeCaseFinding) => Boolean(f.suggestedRule.when && f.suggestedRule.then));

  return {
    findings,
    modelLabel: getActiveAILabel(aiSettings),
  };
}
