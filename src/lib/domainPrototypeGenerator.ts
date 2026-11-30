import { SitePlan, FormInputEntity, Language } from '../types';
import { getAISettings, getActiveAILabel } from './aiConfig';
import { GOGUMA_CHAPTERS } from './chapterData';
import {
  getSectionBusinessRules,
  hasMeaningfulRuleContent,
  serializeAllBusinessRulesToMarkdown,
} from './businessRulesSerializer';
import {
  stripHtmlToPlainText,
  htmlToCleanMarkdown,
  extractProjectTitleFromInput,
} from './documentAttachmentParser';
import { parseDataColumnsInput, translateColumnsToSchema } from './schemaTranslator';
import { resolvePrototypeTheme } from './prototypeCompiler';
import { formatScreenWireframeMarkdown } from './screenWireframeSerializer';

export interface DomainPrototypeResult {
  html: string;
  specSignature: string;
  modelLabel: string;
  generatedAt: string;
}

export interface BlueprintReadinessCheck {
  ready: boolean;
  filledSignals: string[];
  missingHints: string[];
}

function hashString(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/**
 * Computes a deterministic signature of Ch.1–Ch.6 planning inputs
 * so the UI can detect when the user updates their spec after generating a prototype.
 */
export function computePrototypeSpecSignature(
  plan: SitePlan,
  formInputs?: Record<string, FormInputEntity>
): string {
  const ch1To6Inputs: Record<string, { text: string; rules: Array<{ when: string; then: string; exception: string; isLocked?: boolean }> }> = {};
  for (const ch of GOGUMA_CHAPTERS) {
    if (ch.id > 6) continue;
    for (const sec of ch.sections) {
      const key = `${ch.id}_${sec.key}`;
      const entry = formInputs?.[key];
      const text = stripHtmlToPlainText(entry?.userRawInput || '');
      const rules = getSectionBusinessRules(entry)
        .filter(hasMeaningfulRuleContent)
        .map((r) => ({
          when: stripHtmlToPlainText(r.when),
          then: stripHtmlToPlainText(r.then),
          exception: stripHtmlToPlainText(r.exception),
          isLocked: Boolean(r.isLocked),
        }));
      if (text || rules.length > 0) {
        ch1To6Inputs[key] = { text, rules };
      }
    }
  }

  return hashString(
    JSON.stringify({
      projectName: plan.metadata?.projectName || '',
      platform: plan.metadata?.platform || 'WEB',
      appProfile: plan.metadata?.appProfile || null,
      design: {
        themeColor: plan.design?.themeColor || '',
        accentColor: plan.design?.accentColor || '',
        bodyTextColor: plan.design?.bodyTextColor || '',
        aesthetic: plan.design?.aesthetic || '',
        layout: plan.design?.layout || '',
        sectionTitles: plan.design?.sectionTitles || [],
        sectionColumns: plan.design?.sectionColumns || [],
        landingConfig: plan.design?.landingConfig || null,
        mobileConfig: plan.design?.mobileConfig || null,
      },
      pages: (plan.navigation?.pageStructure || []).map((p) => ({
        name: p.name,
        route: p.route || p.slug || '',
        purpose: stripHtmlToPlainText(p.purpose || p.script || ''),
      })),
      ch1To6Inputs,
    })
  );
}

/**
 * Checks if the user has provided at least minimal domain context before invoking AI simulation.
 */
export function checkPrototypeReadiness(
  plan: SitePlan,
  formInputs?: Record<string, FormInputEntity>
): BlueprintReadinessCheck {
  const filledSignals: string[] = [];
  const missingHints: string[] = [];

  const title =
    extractProjectTitleFromInput(formInputs?.['1_project_name']?.userRawInput || '') ||
    extractProjectTitleFromInput(plan.metadata?.projectName || '');
  const purpose = stripHtmlToPlainText(formInputs?.['1_problem_background']?.userRawInput || '');
  const target = stripHtmlToPlainText(formInputs?.['2_target_persona']?.userRawInput || '');
  const features = stripHtmlToPlainText(formInputs?.['3_key_features']?.userRawInput || '');
  const columns = parseDataColumnsInput(formInputs?.['4_data_columns']?.userRawInput || '');
  const pages = plan.navigation?.pageStructure || [];

  if (title) filledSignals.push('서비스 명칭');
  else missingHints.push('01. 서비스 명칭');

  if (purpose) filledSignals.push('기획 목적');
  else missingHints.push('01. 개발 배경·목적');

  if (target) filledSignals.push('타깃 사용자');
  else missingHints.push('02. 타깃 사용자');

  if (features) filledSignals.push('핵심 기능');
  else missingHints.push('03. 핵심 기능');

  if (columns.length > 0) filledSignals.push(`데이터 필드 ${columns.length}개`);
  else missingHints.push('04. 데이터 항목');

  if (pages.length > 0) filledSignals.push(`화면 ${pages.length}개`);
  else missingHints.push('06. 화면 구조');

  const hasCoreIdea = Boolean(title || purpose || features || pages.length > 0 || columns.length > 0);
  return {
    ready: hasCoreIdea,
    filledSignals,
    missingHints,
  };
}

function extractHtmlDocument(rawOutput: string): string {
  const trimmed = (rawOutput || '').trim();
  const fencedMatch = trimmed.match(/```(?:html)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

  const docTypeIdx = candidate.search(/<!doctype\s+html/i);
  const htmlStartIdx = docTypeIdx !== -1 ? docTypeIdx : candidate.search(/<html[\s>]/i);
  const htmlEndIdx = candidate.lastIndexOf('</html>');

  let extracted = candidate;
  if (htmlStartIdx !== -1) {
    extracted =
      htmlEndIdx !== -1 && htmlEndIdx > htmlStartIdx
        ? candidate.slice(htmlStartIdx, htmlEndIdx + '</html>'.length)
        : candidate.slice(htmlStartIdx);
  }

  return extracted.trim();
}

/**
 * Generates an on-demand, domain-tailored single-file interactive HTML prototype via the configured AI provider.
 * Uses server-side proxy endpoints (/api/gemini or /api/ollama/chat) — never exposes API keys to the browser.
 */
export async function generateDomainPrototypeWithAi(params: {
  plan: SitePlan;
  formInputs?: Record<string, FormInputEntity>;
  lockedChapters?: number[];
  language?: Language;
}): Promise<DomainPrototypeResult> {
  const { plan, formInputs, lockedChapters = [], language = 'ko' } = params;
  const aiSettings = getAISettings();

  if (aiSettings.provider === 'webllm') {
    throw new Error(
      language === 'en'
        ? 'WebLLM is not connected in this browser. Please select Gemini or Ollama in Settings.'
        : '현재 환경 설정에서 WebLLM이 선택되어 있습니다. 환경 설정에서 Gemini 또는 Ollama를 선택해 주세요.'
    );
  }

  const projectName =
    extractProjectTitleFromInput(formInputs?.['1_project_name']?.userRawInput || '') ||
    extractProjectTitleFromInput(plan.metadata?.projectName || '') ||
    'Domain Application';
  const appProfile = plan.metadata?.appProfile;
  const themeTokens = resolvePrototypeTheme(plan.design);

  const problemBg = htmlToCleanMarkdown(formInputs?.['1_problem_background']?.userRawInput || '');
  const targetPersona = htmlToCleanMarkdown(formInputs?.['2_target_persona']?.userRawInput || '');
  const userProblems = htmlToCleanMarkdown(formInputs?.['2_user_problems']?.userRawInput || '');
  const keyFeatures = htmlToCleanMarkdown(formInputs?.['3_key_features']?.userRawInput || '');
  const happyPath = htmlToCleanMarkdown(formInputs?.['3_happy_path']?.userRawInput || '');
  const dataColumns = parseDataColumnsInput(formInputs?.['4_data_columns']?.userRawInput || '');
  const translatedFields = translateColumnsToSchema(dataColumns);
  const brandMood = htmlToCleanMarkdown(formInputs?.['5_brand_mood']?.userRawInput || '');
  const uiTone = htmlToCleanMarkdown(formInputs?.['5_ui_tone']?.userRawInput || '');
  const navHierarchy = htmlToCleanMarkdown(formInputs?.['6_nav_hierarchy']?.userRawInput || '');
  const domainRulesMd = serializeAllBusinessRulesToMarkdown(formInputs, lockedChapters);
  const pages = plan.navigation?.pageStructure || [];

  const targetLanguageLabel =
    language === 'en'
      ? 'English'
      : language === 'ja'
      ? 'Japanese'
      : language === 'id'
      ? 'Indonesian'
      : 'Korean (한국어)';

  const systemInstruction = `You are a Principal Product Designer & Front-End Prototyper.
Your task is to generate ONE complete, self-contained, single-file interactive HTML5 prototype (\`<!DOCTYPE html>...</html>\`) tailored strictly to the user's application domain specification.

CRITICAL RULES:
1. Output ONLY raw valid HTML starting with \`<!DOCTYPE html>\` and ending with \`</html>\`. Do NOT include markdown prose before or after the HTML.
2. Include Tailwind Play CDN (\`<script src="https://cdn.tailwindcss.com"></script>\`) and pure Vanilla JavaScript inside a \`<script>\` tag. Zero external JS libraries or unverified image URLs.
3. NEVER use generic CRUD admin placeholders like "대기 / 진행중 / 완료" or generic labels like "항목명 / 대상 / 담당" unless the domain genuinely uses them. Invent domain-authentic UI screens, domain-native status workflows, realistic domain sample items, and real interactive state transitions in ${targetLanguageLabel}.
4. Design Fidelity:
   - Canvas background: ${themeTokens.canvasBg}, Surface: ${themeTokens.surfaceBg}, Card: ${themeTokens.cardBg}, Border: ${themeTokens.border}
   - Primary ink: ${themeTokens.ink}, Muted ink: ${themeTokens.inkMuted}, Primary accent: ${themeTokens.primary}, Secondary accent: ${themeTokens.accent}
   - Sharp architectural corners (\`rounded-[2px]\` or \`rounded-md\`), clean typography, tabular numbers (\`tabular-nums\`), zero purple AI gradients, zero decorative pulsing dots, WCAG AA contrast.
5. Interactivity:
   - Build interactive tabs/navigation matching the user's screens (${pages.length > 0 ? 'use exact screen names/routes' : 'derive 3-4 domain-appropriate screens from their features'}).
   - Include working client-side interactions (selecting items, toggling domain states, adding/filtering domain records, opening a detail panel/modal, and simulating at least one Domain Business Rule check if rules are provided).
   - Listen to \`window.addEventListener('message', ...)\` for \`{ type: 'GOGUMA_SET_PREVIEW_STATE', previewState, previewRole }\` if helpful, and ensure zero JS runtime errors on load.`;

  const userPrompt = [
    `Generate a domain-tailored interactive HTML prototype for: "${projectName}"`,
    '',
    `## 1. Platform & Context (Ch.1)`,
    `- Platform: ${plan.metadata?.platform || 'WEB'} (${appProfile?.formType || 'web_responsive'}, PWA: ${appProfile?.pwaSupport || 'none'})`,
    `- Target Devices: ${appProfile?.targetDevices?.join(', ') || 'desktop, mobile'}`,
    `- Problem & Purpose:\n${problemBg || '(Infer purpose clearly from project name and features)'}`,
    '',
    `## 2. Target Users & Pain Points (Ch.2)`,
    `- Persona:\n${targetPersona || '(Not specified)'}`,
    `- Pain Points:\n${userProblems || '(Not specified)'}`,
    '',
    `## 3. Core Features & User Journey (Ch.3)`,
    `- Key Features:\n${keyFeatures || '(Not specified)'}`,
    `- Happy Path:\n${happyPath || '(Not specified)'}`,
    '',
    `## 4. Data Schema & Business Rules (Ch.4)`,
    `- Data Fields:\n${translatedFields.length > 0 ? translatedFields.map((f) => `  - ${f.label} (${f.camelCase}: ${f.tsType})`).join('\n') : '(Infer domain-appropriate fields from Ch.1–Ch.3)'}`,
    `- Domain Business Rules (WHEN / THEN / EXCEPT WHEN):\n${domainRulesMd || '(None specified yet)'}`,
    '',
    `## 5. Design Tokens & Tone (Ch.5)`,
    `- Theme Preset: ${themeTokens.aestheticLabel}`,
    `- Brand Mood: ${brandMood || '(Clean editorial minimalism)'}`,
    `- UI Tone: ${uiTone || '(Crisp functional hierarchy)'}`,
    '',
    `## 6. Screen Architecture (Ch.6)`,
    pages.length > 0
      ? pages.map((p, i) => `  ${i + 1}. ${p.name} (${p.route || p.slug || '/'}) — ${stripHtmlToPlainText(p.purpose || p.script || '')}`).join('\n')
      : '- (Derive 3–4 realistic domain screens from features & Happy Path)',
    navHierarchy ? `- Navigation Hierarchy: ${navHierarchy}` : '',
    formatScreenWireframeMarkdown(plan)
      ? `\n## 7. User-Designed First Screen (Landing & Mobile Welcome Wireframe)\n${formatScreenWireframeMarkdown(plan)}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  let rawText = '';

  if (aiSettings.provider === 'gemini') {
    const modelName =
      !aiSettings.gemini.model || aiSettings.gemini.model === 'gemini-3.8-flash'
        ? 'gemini-4-hydrogen'
        : aiSettings.gemini.model;

    const res = await fetch('/api/gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: modelName,
        contents: userPrompt,
        config: { systemInstruction },
        apiKey: aiSettings.gemini.apiKey?.trim() || undefined,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        data?.error ||
          (language === 'en'
            ? `Failed to generate domain prototype (HTTP ${res.status}).`
            : `도메인 프로토타입 생성 요청에 실패했습니다 (HTTP ${res.status}).`)
      );
    }
    rawText = data.text || '';
  } else {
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
        stream: false,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        data?.error ||
          (language === 'en'
            ? `Ollama prototype generation failed (HTTP ${res.status}).`
            : `로컬 Ollama 프로토타입 생성이 실패했습니다 (HTTP ${res.status}).`)
      );
    }
    rawText = data.text || '';
  }

  const html = extractHtmlDocument(rawText);
  if (!html || (!/<html[\s>]/i.test(html) && !/<body[\s>]/i.test(html))) {
    throw new Error(
      language === 'en'
        ? 'AI returned an invalid HTML prototype response. Please retry.'
        : 'AI 응답에서 유효한 HTML 프로토타입 문서를 추출하지 못했습니다. 다시 시도해 주세요.'
    );
  }

  return {
    html,
    specSignature: computePrototypeSpecSignature(plan, formInputs),
    modelLabel: getActiveAILabel(aiSettings),
    generatedAt: new Date().toISOString(),
  };
}
