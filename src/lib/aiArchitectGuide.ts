import { FormInputEntity, Language, SitePlan, AppFormType } from '../types';
import { getAISettings, getActiveAILabel } from './aiConfig';
import { buildChapterAIContext } from './businessRulesSerializer';
import { buildSectionRefinementSystemInstruction } from './sectionSpecPrompts';
import { StandardPrdTemplate } from './standardTemplates';
import { generateLocalSlug } from './slugify';

export interface InterviewQuestion {
  id: string;
  category: string;
  question: string;
  whyItMatters: string;
  options: string[];
}

export interface InterviewQuestionsBundle {
  detectedDomainTitle: string;
  recommendedPlatform: AppFormType;
  platformReason: string;
  questions: InterviewQuestion[];
  modelLabel: string;
}

export interface InterviewAnswerEntry {
  questionId: string;
  category: string;
  question: string;
  selectedOption: string;
  customNote: string;
}

export interface SynthesizedBlueprintResult {
  projectName: string;
  slogan: string;
  description: string;
  platform: 'WEB' | 'APP';
  formType: AppFormType;
  targetAudience: string;
  sections: Record<string, string>;
  pageStructure: Array<{ name: string; route: string; purpose: string }>;
  businessRules: Array<{ when: string; then: string; exception: string }>;
  benchmarkUrl?: string;
  modelLabel: string;
}

export interface SectionQuickQuestion {
  id: string;
  label: string;
  placeholder: string;
}

function getLanguageInstruction(language: Language): string {
  switch (language) {
    case 'en':
      return 'Write all user-facing values in clear, natural English.';
    case 'ja':
      return 'Write all user-facing values in natural, concise Japanese.';
    case 'id':
      return 'Write all user-facing values in clear, natural Indonesian.';
    default:
      return '모든 사용자 표시 문구와 명세 내용은 이해하기 쉬운 자연스러운 한국어로 작성하세요.';
  }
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
          if (parsed.error) {
            throw new Error(parsed.error);
          }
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

async function callActiveAi({
  systemInstruction,
  userPrompt,
  stream = false,
  onProgress,
  jsonMode = false,
}: {
  systemInstruction: string;
  userPrompt: string;
  stream?: boolean;
  onProgress?: (accumulatedText: string) => void;
  jsonMode?: boolean;
}): Promise<{ text: string; modelLabel: string }> {
  const aiSettings = getAISettings();
  if (aiSettings.provider === 'webllm') {
    throw new Error(
      '현재 환경 설정에서 WebLLM이 선택되어 있습니다. 브라우저 내장 모델은 연결되지 않았으므로 [설정 → 인공지능 엔진 설정]에서 Gemini 또는 Ollama를 선택해 주세요.'
    );
  }

  const modelLabel = getActiveAILabel(aiSettings);

  if (aiSettings.provider === 'gemini') {
    const model = getPreferredGeminiModel(aiSettings.gemini.model);
    const endpoint = stream ? '/api/gemini/stream' : '/api/gemini';
    const config: Record<string, unknown> = { systemInstruction };
    if (jsonMode) {
      config.responseMimeType = 'application/json';
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        contents: userPrompt,
        config,
        apiKey: aiSettings.gemini.apiKey?.trim() || undefined,
      }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData?.error || `AI 요청이 실패했습니다 (HTTP ${res.status}).`);
    }

    const text = stream
      ? await readSseTextStream(res, onProgress)
      : ((await res.json().catch(() => ({})))?.text || '').trim();

    if (!text) {
      throw new Error('AI 응답이 비어 있습니다. 모델 설정 및 네트워크 상태를 확인 후 다시 시도해 주세요.');
    }
    return { text, modelLabel };
  }

  // Ollama provider
  const res = await fetch('/api/ollama/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      endpoint: aiSettings.ollama.endpoint,
      model: aiSettings.ollama.model,
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: userPrompt },
      ],
      stream,
      ...(jsonMode ? { format: 'json' } : {}),
    }),
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData?.error || `로컬 Ollama 요청이 실패했습니다 (HTTP ${res.status}).`);
  }

  const text = stream
    ? await readSseTextStream(res, onProgress)
    : ((await res.json().catch(() => ({})))?.text || '').trim();

  if (!text) {
    throw new Error('Ollama 응답이 비어 있습니다. 모델 실행 상태를 확인해 주세요.');
  }

  return { text, modelLabel };
}

function extractJsonObject<T>(rawText: string): T {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const startIdx = cleaned.indexOf('{');
    const endIdx = cleaned.lastIndexOf('}');
    if (startIdx >= 0 && endIdx > startIdx) {
      const sliced = cleaned.slice(startIdx, endIdx + 1);
      return JSON.parse(sliced) as T;
    }
    throw new Error('AI가 유효한 JSON 구조를 반환하지 못했습니다. 다시 시도해 주세요.');
  }
}

const VALID_FORM_TYPES: AppFormType[] = [
  'web_responsive',
  'web_pwa',
  'mobile_hybrid',
  'mobile_native',
  'desktop_app',
  'multi_platform',
];

function normalizeFormType(raw?: string): AppFormType {
  if (raw && VALID_FORM_TYPES.includes(raw as AppFormType)) {
    return raw as AppFormType;
  }
  return 'web_responsive';
}

/**
 * Phase 2-1 Step 1: Generates 5–6 tailored, jargon-free domain discovery questions from a 1-line idea.
 */
export async function generateInterviewQuestions({
  idea,
  platformPreference,
  benchmarkUrl,
  language = 'ko',
}: {
  idea: string;
  platformPreference: AppFormType | 'auto';
  benchmarkUrl?: string;
  language?: Language;
}): Promise<InterviewQuestionsBundle> {
  const systemInstruction = [
    'You are a warm, veteran Principal Product Architect interviewing a non-technical domain expert.',
    getLanguageInstruction(language),
    'Your goal is to turn their rough app/web idea into 5 to 6 focused discovery questions so we can design an accurate software specification without fake assumptions.',
    'RULES:',
    '- Ask domain-specific questions (user roles/login, core workflow, pricing/settlement or state transitions, cancellation/exception policies, admin/operations scope, key stored records).',
    '- NEVER use intimidating coding jargon without plain explanation.',
    '- Provide 3 or 4 concrete, easy-to-pick options per question.',
    '- Output strictly valid JSON matching this schema:',
    '{',
    '  "detectedDomainTitle": "Short clear service title",',
    '  "recommendedPlatform": "web_responsive | web_pwa | mobile_hybrid | mobile_native | desktop_app | multi_platform",',
    '  "platformReason": "1 short sentence explaining why this platform fits",',
    '  "questions": [',
    '    {',
    '      "id": "q1",',
    '      "category": "Short category label",',
    '      "question": "Clear plain-language question",',
    '      "whyItMatters": "1 short sentence explaining how this decision shapes screens/rules",',
    '      "options": ["Option A", "Option B", "Option C"]',
    '    }',
    '  ]',
    '}',
  ].join('\n');

  const userPrompt = [
    `User Service Idea:\n${idea.trim()}`,
    benchmarkUrl?.trim() ? `Reference / Benchmark URL provided by user: ${benchmarkUrl.trim()}` : '',
    platformPreference === 'auto'
      ? 'Platform Preference: Let the architect recommend the best fit.'
      : `Platform Preference: ${platformPreference}`,
    'Generate 5 to 6 discovery questions now.',
  ]
    .filter(Boolean)
    .join('\n\n');

  const { text, modelLabel } = await callActiveAi({
    systemInstruction,
    userPrompt,
    stream: false,
    jsonMode: true,
  });

  const parsed = extractJsonObject<{
    detectedDomainTitle?: string;
    recommendedPlatform?: string;
    platformReason?: string;
    questions?: Array<Partial<InterviewQuestion>>;
  }>(text);

  const questions: InterviewQuestion[] = (Array.isArray(parsed.questions) ? parsed.questions : [])
    .slice(0, 7)
    .map((q, idx) => ({
      id: q.id || `q_${idx + 1}`,
      category: q.category || `0${idx + 1}`,
      question: q.question || '',
      whyItMatters: q.whyItMatters || '',
      options: Array.isArray(q.options) && q.options.length > 0 ? q.options.map(String) : ['예', '아니오'],
    }))
    .filter((q) => q.question.trim().length > 0);

  if (questions.length === 0) {
    throw new Error('AI가 인터뷰 질문을 생성하지 못했습니다. 아이디어를 조금 더 구체적으로 작성 후 다시 시도해 주세요.');
  }

  return {
    detectedDomainTitle: parsed.detectedDomainTitle?.trim() || idea.trim().slice(0, 40),
    recommendedPlatform:
      platformPreference !== 'auto'
        ? platformPreference
        : normalizeFormType(parsed.recommendedPlatform),
    platformReason: parsed.platformReason?.trim() || '',
    questions,
    modelLabel,
  };
}

/**
 * Phase 2-1 Step 2: Synthesizes all 9 chapters, screens (IA), and WHEN/THEN/EXCEPT business rules
 * using streaming SSE from /api/gemini/stream or /api/ollama/chat.
 */
export async function synthesizeFullBlueprintFromInterview({
  idea,
  platformPreference,
  benchmarkUrl,
  answers,
  language = 'ko',
  onStreamProgress,
}: {
  idea: string;
  platformPreference: AppFormType;
  benchmarkUrl?: string;
  answers: InterviewAnswerEntry[];
  language?: Language;
  onStreamProgress?: (charCount: number) => void;
}): Promise<SynthesizedBlueprintResult> {
  const systemInstruction = [
    'You are a Principal Software Architect compiling a complete, grounded software specification from a domain discovery interview.',
    getLanguageInstruction(language),
    'CRITICAL RULES:',
    '1. Ground every chapter strictly in the user idea and their interview answers. NEVER copy unrelated generic CRM/booking defaults if the domain is different.',
    '2. `sections` must include clear, structured text (Markdown or comma-separated tokens for `4_data_columns`) for ALL of these canonical keys:',
    '   - `1_project_name`: Service official name, one-line summary, scope',
    '   - `1_problem_background`: Current pain points, system goals, measurable outcomes',
    '   - `1_benchmark_reference`: Comparable benchmark services/URLs, UX takeaways, and differentiation strategy',
    '   - `2_target_persona`: User roles & permissions + target devices/environment',
    '   - `2_user_problems`: Core user needs & UX interaction goals',
    '   - `3_key_features`: Numbered or bulleted core functional modules',
    '   - `3_happy_path`: Arrow chain `Step 1 ➔ Step 2 ➔ Step 3 ➔ Step 4 ➔ Step 5`',
    '   - `4_data_columns`: Comma-separated domain field names ONLY (6–10 concrete Korean or English field nouns, e.g. `구독자명, 연락처, 반찬세트종류, 배송요일, 결제상태, 알레르기메모`)',
    '   - `4_business_rules`: Summary of key validation & state transition policies',
    '   - `5_brand_mood`: Domain-appropriate visual mood & color tokens',
    '   - `5_ui_tone`: Typography, spacing grid, interaction feel',
    '   - `6_pages_structure`: Summary of all screens and routes',
    '   - `6_nav_hierarchy`: Global header/sidebar/mobile nav hierarchy',
    '   - `7_stack_requirements`: Recommended stack aligned with the selected platform (do NOT contradict Web vs Mobile vs Desktop)',
    '   - `7_data_sovereignty`: Auth, RBAC, encryption, privacy & performance safeguards',
    '   - `8_milestone_phases`: M0 to M4 milestone breakdown tailored to this project',
    '   - `8_rollout_readiness`: P0/P1/P2 scope and launch readiness gates',
    '3. `pageStructure` must list 4–6 concrete screens with `name`, `route` (starting with `/`), and `purpose`.',
    '4. `businessRules` must list 3–5 concrete WHEN / THEN / EXCEPT rules directly derived from the interview answers (especially cancellation, payment, authorization, or capacity constraints).',
    '5. Output strictly valid JSON matching this schema:',
    '{',
    '  "projectName": "string",',
    '  "slogan": "string",',
    '  "description": "string",',
    '  "platform": "WEB" | "APP",',
    '  "formType": "web_responsive | web_pwa | mobile_hybrid | mobile_native | desktop_app | multi_platform",',
    '  "targetAudience": "string",',
    '  "sections": { "1_project_name": "...", ... },',
    '  "pageStructure": [ { "name": "...", "route": "/...", "purpose": "..." } ],',
    '  "businessRules": [ { "when": "...", "then": "...", "exception": "..." } ]',
    '}',
  ].join('\n');

  const formattedAnswers = answers
    .map((a, idx) => {
      const response = [a.selectedOption, a.customNote].filter(Boolean).join(' — 추가 메모: ');
      return `Q${idx + 1} [${a.category}] ${a.question}\n-> Answer: ${response || '미선택'}`;
    })
    .join('\n\n');

  const userPrompt = [
    `Original Idea:\n${idea.trim()}`,
    benchmarkUrl?.trim() ? `Reference / Benchmark URL: ${benchmarkUrl.trim()}` : '',
    `Confirmed Platform FormType: ${platformPreference}`,
    '',
    'Discovery Interview Answers:',
    formattedAnswers,
    '',
    'Compile the full structured JSON specification now.',
  ]
    .filter(Boolean)
    .join('\n');

  const { text, modelLabel } = await callActiveAi({
    systemInstruction,
    userPrompt,
    stream: true,
    jsonMode: true,
    onProgress: (acc) => onStreamProgress?.(acc.length),
  });

  const parsed = extractJsonObject<Partial<SynthesizedBlueprintResult>>(text);
  const resolvedFormType = normalizeFormType(parsed.formType || platformPreference);
  const resolvedPlatform: 'WEB' | 'APP' =
    resolvedFormType === 'mobile_hybrid' || resolvedFormType === 'mobile_native'
      ? 'APP'
      : parsed.platform === 'APP'
      ? 'APP'
      : 'WEB';

  const pages = Array.isArray(parsed.pageStructure)
    ? parsed.pageStructure
        .filter((p) => p && typeof p.name === 'string' && p.name.trim())
        .map((p) => ({
          name: p.name.trim(),
          route: p.route?.trim().startsWith('/') ? p.route.trim() : `/${generateLocalSlug(p.name) || 'page'}`,
          purpose: (p.purpose || '').trim(),
        }))
    : [];

  const rules = Array.isArray(parsed.businessRules)
    ? parsed.businessRules
        .filter((r) => r && (r.when?.trim() || r.then?.trim()))
        .map((r) => ({
          when: (r.when || '').trim(),
          then: (r.then || '').trim(),
          exception: (r.exception || '').trim(),
        }))
    : [];

  const cleanedSections: Record<string, string> = {};
  if (parsed.sections && typeof parsed.sections === 'object') {
    for (const [k, v] of Object.entries(parsed.sections)) {
      if (typeof v === 'string' && v.trim()) {
        cleanedSections[k] = v.trim();
      }
    }
  }

  return {
    projectName: parsed.projectName?.trim() || idea.trim().slice(0, 36),
    slogan: parsed.slogan?.trim() || '',
    description: parsed.description?.trim() || idea.trim(),
    platform: resolvedPlatform,
    formType: resolvedFormType,
    targetAudience: parsed.targetAudience?.trim() || cleanedSections['2_target_persona'] || '',
    sections: cleanedSections,
    pageStructure: pages,
    businessRules: rules,
    benchmarkUrl: benchmarkUrl?.trim() || undefined,
    modelLabel,
  };
}

/**
 * Phase 2-2: Upgrades TemplatesPage freeform-notes conversion with real AI synthesis.
 */
export async function synthesizeTemplateFromNotesWithAi(
  rawNotes: string,
  language: Language = 'ko',
  onStreamProgress?: (charCount: number) => void
): Promise<StandardPrdTemplate> {
  const blueprint = await synthesizeFullBlueprintFromInterview({
    idea: rawNotes,
    platformPreference: 'web_responsive',
    answers: [
      {
        questionId: 'notes_direct',
        category: '자유 메모 분석',
        question: '사용자가 작성한 자유 기획 메모 전체를 기반으로 도메인에 맞는 역할, 기능, 데이터, 화면, 예외 규칙을 도출하세요.',
        selectedOption: rawNotes.trim(),
        customNote: '',
      },
    ],
    language,
    onStreamProgress,
  });

  const featuresList = (blueprint.sections['3_key_features'] || '')
    .split(/\n+/)
    .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter(Boolean)
    .slice(0, 6);

  const screens =
    blueprint.pageStructure.length > 0
      ? blueprint.pageStructure
      : [{ name: '메인 홈', route: '/', purpose: blueprint.description }];

  return {
    id: `ai-${generateLocalSlug(blueprint.projectName) || 'custom'}-${Date.now()}`,
    category: 'SAAS',
    badge: `AI 맞춤 설계 · ${blueprint.modelLabel}`,
    name: blueprint.projectName,
    subtitle: blueprint.slogan || blueprint.description.slice(0, 90),
    description: blueprint.description,
    targetUser: blueprint.targetAudience,
    keyFeatures: featuresList.length > 0 ? featuresList : [blueprint.description],
    screens,
    themeColor: '#0F172A',
    accentColor: '#2563EB',
    platform: blueprint.platform,
    sampleData: [],
    generatedByAi: true,
    businessRules: blueprint.businessRules,
    plan: {
      metadata: {
        projectName: blueprint.projectName,
        title: blueprint.projectName,
        slogan: blueprint.slogan,
        subtitle: blueprint.slogan || blueprint.description.slice(0, 90),
        description: blueprint.description,
        platform: blueprint.platform,
        projectMode: 'commercial',
        appProfile: {
          formType: blueprint.formType,
          pwaSupport: blueprint.formType === 'web_pwa' ? 'installable' : 'none',
          targetDevices:
            blueprint.platform === 'APP' ? ['mobile', 'tablet'] : ['desktop', 'tablet', 'mobile'],
          distributionChannel:
            blueprint.platform === 'APP'
              ? 'app_store'
              : blueprint.formType === 'desktop_app'
              ? 'desktop_binary'
              : 'web_url',
        },
        projectOverview: {
          targetUrl: '',
          purpose: blueprint.description,
          target: blueprint.targetAudience,
          kpi: '',
          reference: '',
          benchmarkUrl: blueprint.benchmarkUrl || '',
          benchmarkAnalysis: blueprint.sections['1_benchmark_reference'] || '',
          toneAndManner: blueprint.sections['5_brand_mood'] || '',
          screenList: screens.map((s) => `${s.name}(${s.route})`).join(', '),
          features: featuresList.join(', '),
          wireframe: blueprint.sections['6_nav_hierarchy'] || '',
          context: blueprint.sections['1_problem_background'] || '',
          techStack: blueprint.sections['7_stack_requirements'] || '',
          schedule: blueprint.sections['8_milestone_phases'] || '',
        },
        footerInfo: {
          companyName: '',
          address: '',
          phone: '',
          email: '',
          representative: '',
        },
      },
      navigation: {
        pageStructure: screens,
        menus: screens.slice(0, 5).map((s) => s.name),
      },
    },
    formInputs: blueprint.sections,
  };
}

/**
 * Phase 2-3: Per-section 3-question quick guide for empty sections in WritingCanvas.
 */
export function getSectionQuickGuideQuestions(
  chapterId: number,
  sectionKey: string,
  language: Language = 'ko'
): SectionQuickQuestion[] {
  const fullKey = `${chapterId}_${sectionKey}`;

  if (language !== 'ko') {
    const mapEn: Record<string, SectionQuickQuestion[]> = {
      '1_project_name': [
        { id: 'q1', label: 'Working name of this service', placeholder: 'e.g., Neighborhood Meal Subscription' },
        { id: 'q2', label: 'One-sentence problem it solves', placeholder: 'e.g., Weekly menu curation and contactless delivery scheduling' },
        { id: 'q3', label: 'Primary users & scope', placeholder: 'e.g., Local customers & shop owner admin' },
      ],
      '1_benchmark_reference': [
        { id: 'q1', label: '1. Existing service or URL you admire (optional)', placeholder: 'e.g., https://linear.app or Calendly' },
        { id: 'q2', label: '2. Which UX or workflow do you want to adopt?', placeholder: 'e.g., 1-click booking calendar without login friction' },
        { id: 'q3', label: '3. How will your app be simpler or better?', placeholder: 'e.g., Korean local studio pass tracking + Kakao reminders' },
      ],
      '2_target_persona': [
        { id: 'q1', label: 'Main user roles (who logs in?)', placeholder: 'e.g., Customer, Store Manager, Admin' },
        { id: 'q2', label: 'Primary devices & environment', placeholder: 'e.g., Mobile browser on the go, Desktop for admin' },
        { id: 'q3', label: 'What each role must NOT be allowed to access', placeholder: 'e.g., Customers only see their own orders' },
      ],
      '3_key_features': [
        { id: 'q1', label: 'Top 3 things a user does first', placeholder: 'e.g., Browse weekly menu, subscribe, pause delivery' },
        { id: 'q2', label: 'What the operator/admin manages', placeholder: 'e.g., Confirm orders, update menu inventory' },
        { id: 'q3', label: 'Notifications or automation needed', placeholder: 'e.g., Delivery reminder 1 day before' },
      ],
      '4_data_columns': [
        { id: 'q1', label: 'Main item/record being saved', placeholder: 'e.g., Subscription Order' },
        { id: 'q2', label: '5–6 columns needed (like an Excel sheet)', placeholder: 'e.g., Customer Name, Phone, Plan, Delivery Day, Status, Notes' },
        { id: 'q3', label: 'Status values that change over time', placeholder: 'e.g., Active, Paused, Cancelled' },
      ],
    };
    return (
      mapEn[fullKey] || [
        { id: 'q1', label: 'Core goal or policy for this section', placeholder: 'Describe briefly in plain words' },
        { id: 'q2', label: 'Who is affected and when does it trigger?', placeholder: 'User action or system event' },
        { id: 'q3', label: 'Important exceptions or limits to enforce', placeholder: 'What must be blocked or verified' },
      ]
    );
  }

  const mapKo: Record<string, SectionQuickQuestion[]> = {
    '1_project_name': [
      { id: 'q1', label: '1. 만들고 싶은 서비스 이름(가칭도 가능)', placeholder: '예: 동네 반찬가게 정기구독 웹앱' },
      { id: 'q2', label: '2. 한 줄로 요약하면 무엇을 해주는 앱인가요?', placeholder: '예: 매주 수·금 반찬 식단을 고르고 배송/픽업을 예약하는 서비스' },
      { id: 'q3', label: '3. 누가 주로 쓰고 어떤 범위까지 다루나요?', placeholder: '예: 동네 단골 고객과 반찬가게 사장님(관리자)' },
    ],
    '1_problem_background': [
      { id: 'q1', label: '1. 지금 사람들이 겪는 가장 큰 불편(수작업)은?', placeholder: '예: 카카오톡 주문이 섞이고 변경·취소 내역 누락 발생' },
      { id: 'q2', label: '2. 이 앱을 도입하면 무엇이 가장 좋아지나요?', placeholder: '예: 고객이 직접 날짜/메뉴를 변경하고 장부가 자동 집계됨' },
      { id: 'q3', label: '3. 성공했다고 판단할 기준이 있다면?', placeholder: '예: 전화/카톡 문의 70% 감소, 재구독률 상승' },
    ],
    '1_benchmark_reference': [
      { id: 'q1', label: '1. 가장 참고하고 싶은 기존 사이트나 앱은?', placeholder: '예: 캐치테이블, 클래스101, https://calendly.com 등' },
      { id: 'q2', label: '2. 그 서비스에서 꼭 가져오고 싶은 강점은?', placeholder: '예: 직관적인 시간대 선택 캘린더와 알림 흐름' },
      { id: 'q3', label: '3. 반대로 불편해서 우리 앱에서 개선할 점은?', placeholder: '예: 복잡한 수수료·가입 단계를 없애고 3번 탭으로 완료' },
    ],
    '2_target_persona': [
      { id: 'q1', label: '1. 서비스에 들어오는 사용자 역할은 누구누구인가요?', placeholder: '예: 일반 고객, 매장 사장님, 배달 기사' },
      { id: 'q2', label: '2. 주로 어떤 기기에서 쓰나요?', placeholder: '예: 고객은 스마트폰 웹, 사장님은 매장 태블릿/PC' },
      { id: 'q3', label: '3. 역할별로 꼭 제한해야 할 권한이 있다면?', placeholder: '예: 고객은 본인 주문만 조회, 전체 매출은 사장님만 열람' },
    ],
    '2_user_problems': [
      { id: 'q1', label: '1. 사용자가 현재 가장 귀찮아하거나 포기하는 순간은?', placeholder: '예: 매번 메뉴 이미지를 보고 댓글로 주문해야 해서 번거로움' },
      { id: 'q2', label: '2. 화면에서 바로 해결해 주어야 할 행동은?', placeholder: '예: 3번 터치 이내로 다음 주 식단 건너뛰기/변경 완료' },
      { id: 'q3', label: '3. 꼭 지켜야 할 사용성 조건이 있다면?', placeholder: '예: 50대 이상도 읽기 쉬운 큰 글씨와 명확한 확인 버튼' },
    ],
    '3_key_features': [
      { id: 'q1', label: '1. 일반 사용자가 쓰는 핵심 기능 2~3가지', placeholder: '예: 주간 식단 확인, 정기구독 신청, 배송 건너뛰기' },
      { id: 'q2', label: '2. 운영자(관리자)가 쓰는 핵심 기능 1~2가지', placeholder: '예: 당일 조리·배송 수량 집계, 품절 처리, 정산 내역 확인' },
      { id: 'q3', label: '3. 자동 알림이나 꼭 필요한 편의 기능', placeholder: '예: 배송 전날 오후 알림톡 발송' },
    ],
    '3_happy_path': [
      { id: 'q1', label: '1. 사용자가 처음 들어와 가장 먼저 보는 화면은?', placeholder: '예: 이번 주 반찬 식단 홈 화면' },
      { id: 'q2', label: '2. 중간에 어떤 선택과 입력을 하나요?', placeholder: '예: 구독 플랜 선택 → 배송지·연락처 입력 → 결제' },
      { id: 'q3', label: '3. 완료 후 사용자는 무엇을 확인하고 끝나나요?', placeholder: '예: 다음 배송 예정일 안내 카드와 변경 버튼 표시' },
    ],
    '4_data_columns': [
      { id: 'q1', label: '1. 엑셀 장부로 관리한다면 한 줄이 무엇을 뜻하나요?', placeholder: '예: 고객별 구독 주문 1건' },
      { id: 'q2', label: '2. 꼭 들어가야 할 칸(열) 이름 5~7개를 적어주세요', placeholder: '예: 구독자명, 연락처, 반찬세트, 배송요일, 결제금액, 구독상태, 요청메모' },
      { id: 'q3', label: '3. 시간이 지나면서 바뀌는 상태값이 있다면?', placeholder: '예: 구독중 / 일시정지 / 해지완료' },
    ],
    '4_business_rules': [
      { id: 'q1', label: '1. 절대 막아야 하거나 제한해야 하는 조건은?', placeholder: '예: 배송 전날 오후 5시 이후에는 메뉴 변경·취소 불가' },
      { id: 'q2', label: '2. 조건에 걸리면 화면에 어떻게 안내할까요?', placeholder: '예: 변경 마감 안내 문구 노출 및 버튼 비활성화' },
      { id: 'q3', label: '3. 예외로 허용할 권한이 있다면?', placeholder: '예: 매장 관리자는 마감 후에도 수동 취소·환불 가능' },
    ],
  };

  return (
    mapKo[fullKey] || [
      { id: 'q1', label: '1. 이 영역에서 꼭 정해져야 할 핵심 내용은 무엇인가요?', placeholder: '쉬운 말로 1~2줄 적어주세요' },
      { id: 'q2', label: '2. 누구에게, 어떤 상황에서 적용되나요?', placeholder: '예: 일반 사용자, 운영자, 특정 조건 시' },
      { id: 'q3', label: '3. 피해야 할 문제나 반드시 지킬 기준이 있다면?', placeholder: '예외 상황이나 우선순위를 적어주세요' },
    ]
  );
}

/**
 * Phase 2-3: Drafts a structured specification for an EMPTY section using cross-chapter context
 * and optional 3-question quick answers.
 */
export async function generateSectionDraftWithAi({
  chapterId,
  sectionKey,
  sectionTitle,
  quickAnswers,
  formInputs,
  plan,
  lockedChapters = [],
  language = 'ko',
}: {
  chapterId: number;
  sectionKey: string;
  sectionTitle: string;
  quickAnswers?: Array<{ label: string; answer: string }>;
  formInputs: Record<string, FormInputEntity>;
  plan: SitePlan;
  lockedChapters?: number[];
  language?: Language;
}): Promise<{ text: string; modelLabel: string }> {
  const chapterContext = buildChapterAIContext(
    chapterId,
    sectionKey,
    formInputs,
    plan.metadata?.projectName,
    lockedChapters,
    plan
  );

  const systemInstruction = buildSectionRefinementSystemInstruction({
    chapterId,
    sectionKey,
    sectionTitle,
    language,
  });

  const formattedQuickAnswers = (quickAnswers || [])
    .filter((qa) => qa.answer.trim().length > 0)
    .map((qa) => `- ${qa.label}: ${qa.answer.trim()}`)
    .join('\n');

  const userPrompt = [
    `The user has left Chapter 0${chapterId} section "${sectionTitle}" (\`${chapterId}_${sectionKey}\`) empty and asked for a concrete starter draft.`,
    'Draft an implementation-ready specification for this section strictly grounded in the Cross-Chapter Context and Quick Guide answers below.',
    formattedQuickAnswers
      ? `\nUSER QUICK GUIDE ANSWERS FOR THIS SECTION:\n${formattedQuickAnswers}\n`
      : '',
    chapterContext,
    '',
    chapterId === 4 && sectionKey === 'data_columns'
      ? 'Also include a concise comma-separated field summary line at the very top so the schema translator picks up every field immediately.'
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  return callActiveAi({
    systemInstruction,
    userPrompt,
    stream: false,
    jsonMode: false,
  });
}
