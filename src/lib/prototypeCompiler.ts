import { SitePlan, FormInputEntity } from '../types';
import {
  serializeAllBusinessRulesToMarkdown,
  getSectionBusinessRules,
  hasMeaningfulRuleContent,
  isChapterOrSectionLocked,
  wrapImmutableConstraint,
} from './businessRulesSerializer';
import { GOGUMA_CHAPTERS } from './chapterData';
import { stripHtmlToPlainText, htmlToCleanMarkdown, extractProjectTitleFromInput } from './documentAttachmentParser';
import { parseDataColumnsInput, translateColumnsToSchema } from './schemaTranslator';

export type PreviewStateMode = 'default' | 'empty' | 'error' | 'role';
export type PreviewRoleMode = 'user' | 'admin';

export interface PrototypePreviewOptions {
  formInputs?: Record<string, FormInputEntity>;
  previewState?: PreviewStateMode;
  previewRole?: PreviewRoleMode;
  currentChapter?: number;
  cachedPrototypeHtml?: string;
}

function escapeHtml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function safeJsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function hexLuminance(hex: string): number {
  const clean = (hex || '').replace('#', '').trim();
  if (clean.length !== 6) return 0.5;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  if ([r, g, b].some(Number.isNaN)) return 0.5;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function resolvePrototypeTheme(design?: SitePlan['design']) {
  const primary = design?.themeColor && design.themeColor !== '#FFFFFF' ? design.themeColor : '#1E3A8A';
  const accent = design?.accentColor && design.accentColor !== '#FFFFFF' ? design.accentColor : '#38BDF8';
  const bodyText = design?.bodyTextColor || '#0F172A';
  const aesthetic = (design?.aesthetic || '').toLowerCase();

  const isDark =
    aesthetic.includes('sumi') ||
    aesthetic.includes('midnight') ||
    aesthetic.includes('obsidian') ||
    hexLuminance(bodyText) > 0.6;

  const canvasBg = isDark
    ? aesthetic.includes('obsidian')
      ? '#07080B'
      : aesthetic.includes('midnight')
      ? '#0E1217'
      : '#0B0C10'
    : '#FFFFFF';
  const surfaceBg = isDark ? '#13161C' : '#F8FAFC';
  const cardBg = isDark ? '#181C24' : '#FFFFFF';
  const border = isDark ? 'rgba(255, 255, 255, 0.12)' : '#E2E8F0';
  const ink = isDark
    ? hexLuminance(bodyText) > 0.45
      ? bodyText
      : '#F5F3ED'
    : hexLuminance(bodyText) < 0.5
    ? bodyText
    : '#0F172A';
  const inkMuted = isDark ? '#94A3B8' : '#64748B';
  const primaryText = hexLuminance(primary) > 0.65 ? '#0F172A' : '#FFFFFF';
  const primarySoft = isDark ? 'rgba(59, 130, 246, 0.18)' : '#EFF6FF';
  const primarySoftText = isDark ? '#93C5FD' : primary;

  return {
    isDark,
    canvasBg,
    surfaceBg,
    cardBg,
    border,
    ink,
    inkMuted,
    primary,
    accent,
    primaryText,
    primarySoft,
    primarySoftText,
    aestheticLabel: design?.aesthetic || (isDark ? 'Dark Editorial' : 'Porcelain Clean'),
  };
}

/**
 * Generates an unambiguous implementation prompt for Cursor, Claude Code, Windsurf, etc.
 * Zero hardcoded 3-status pipelines or generic CRUD assumptions; derives strictly from user specs.
 */
export function generatePrototypePrompt(
  plan: SitePlan,
  formInputs?: Record<string, FormInputEntity>,
  lockedChapters?: number[],
  hasAiPrototype?: boolean
): string {
  const projectName =
    extractProjectTitleFromInput(plan.metadata?.projectName || '') ||
    extractProjectTitleFromInput(formInputs?.['1_project_name']?.userRawInput || '') ||
    '애플리케이션';

  const appProfile = plan.metadata?.appProfile;
  const formLabelMap: Record<string, string> = {
    web_responsive: '반응형 웹 애플리케이션 (Web-First)',
    web_pwa: '설치형 PWA 웹 앱 (Progressive Web App)',
    mobile_hybrid: '크로스플랫폼 모바일 앱 (iOS / Android)',
    mobile_native: '네이티브 모바일 앱 (Swift / Kotlin)',
    desktop_app: '데스크톱 애플리케이션 (Tauri / Electron)',
    multi_platform: '웹 + 모바일 통합 멀티 플랫폼',
  };
  const platform =
    (appProfile?.formType && formLabelMap[appProfile.formType]) ||
    (plan.metadata?.platform === 'APP' ? '모바일 웹/앱 (Mobile-First)' : '웹 애플리케이션 (Web-First)');

  const customStack = stripHtmlToPlainText(formInputs?.['7_stack_requirements']?.userRawInput || '');
  const themeTokens = resolvePrototypeTheme(plan.design);
  const pages = plan.navigation?.pageStructure || [];
  const dataColumns = parseDataColumnsInput(formInputs?.['4_data_columns']?.userRawInput || '');
  const translatedFields = translateColumnsToSchema(dataColumns, {
    reservedCamelKeys: ['id', 'createdAt', 'updatedAt'],
    reservedSnakeKeys: ['id', 'created_at', 'updated_at'],
  });
  const keyFeatures = htmlToCleanMarkdown(formInputs?.['3_key_features']?.userRawInput || '');
  const happyPath = htmlToCleanMarkdown(formInputs?.['3_happy_path']?.userRawInput || '');
  const domainRulesMarkdown = serializeAllBusinessRulesToMarkdown(formInputs, lockedChapters);

  const lockedNarrativeBlocks: string[] = [];
  if (formInputs) {
    for (const ch of GOGUMA_CHAPTERS) {
      for (const sec of ch.sections) {
        const key = `${ch.id}_${sec.key}`;
        const raw = htmlToCleanMarkdown(formInputs[key]?.userRawInput || '');
        if (raw && isChapterOrSectionLocked(ch.id, sec.key, formInputs, lockedChapters)) {
          lockedNarrativeBlocks.push(
            wrapImmutableConstraint(`### Chapter 0${ch.id} · ${sec.title} (\`${key}\`)\n${raw}`)
          );
        }
      }
    }
  }

  const screensBlock =
    pages.length > 0
      ? pages
          .map(
            (p, i) =>
              `   - Screen ${i + 1} [${p.name}] (${p.route || p.slug || '/'}): ${stripHtmlToPlainText(p.purpose || p.script || '') || '세부 역할은 04_SPEC.md 참조'}`
          )
          .join('\n')
      : '   - (Ch.06 화면 목록 미정의 — docs/04_SPEC.md 및 Ch.03 핵심 기능 목록을 기준으로 화면을 설계하십시오)';

  const dataBlock =
    translatedFields.length > 0
      ? translatedFields.map((f) => `   - ${f.label} (\`${f.camelCase}\`: ${f.tsType})`).join('\n')
      : '   - (Ch.04 데이터 항목 미정의 — docs/06_DATA_SCHEMA.md 기준으로 도메인 엔터티를 도출하십시오)';

  const prototypeReferenceSection = hasAiPrototype
    ? `루트 디렉터리에 도메인 맥락에 맞춰 검증된 [prototype.html] 시뮬레이션 파일이 있습니다.
자의적인 상상이나 임의의 변경 없이 [prototype.html]의 화면 구조, 도메인 전용 상태값, 인터랙션 흐름을 docs/05_ARCH_CONSTITUTION.md에 명시된 타깃 스택 코드로 1:1 구현해 주십시오.`
    : `루트 디렉터리의 [prototype.html]과 docs/ 폴더(01~11 사양서)가 단일 진실 공급원(SSOT)입니다.
아래 명세에 정의된 화면·기능·데이터·규칙만을 근거로 구현하며, 명세에 없는 임의의 CRUD 어드민 화면이나 가짜 상태값을 만들어 넣지 마십시오.`;

  return `당신은 [${projectName}]의 수석 소프트웨어 아키텍트이자 풀스택 엔지니어입니다.

${prototypeReferenceSection}

1. **타깃 플랫폼 · 기술 스택 · 디자인 규약**:
   - 대상 플랫폼: ${platform}
   - 확정 기술 스택: ${customStack ? customStack.replace(/\n+/g, ' · ') : 'docs/05_ARCH_CONSTITUTION.md 규약 준수'}
   - 브랜드 색상 & 톤앤매너: ${themeTokens.aestheticLabel} (배경 ${themeTokens.canvasBg}, 카드 ${themeTokens.cardBg}, 본문 ${themeTokens.ink}, 주조색 ${themeTokens.primary}, 악센트 ${themeTokens.accent})

2. **구현 대상 화면 구조 (${pages.length}종)**:
${screensBlock}

3. **핵심 기능 및 사용자 여정 (Happy Path)**:
${keyFeatures ? keyFeatures.split('\n').map((l) => `   - ${l}`).join('\n') : '   - (Ch.03 핵심 기능 명세 참조)'}
${happyPath ? `\n   - 핵심 이용 흐름: ${happyPath.replace(/\n+/g, ' -> ')}` : ''}

4. **정의된 도메인 데이터 필드 (${translatedFields.length}개)**:
${dataBlock}${domainRulesMarkdown ? `

5. **도메인 비즈니스 규칙 및 제약 사항 (Domain Rules & Constraints — 엄격 준수)**:
${domainRulesMarkdown}` : ''}${lockedNarrativeBlocks.length > 0 ? `

6. **잠금된 불변 사양 (Spec Lock Guardrails — 임의 변경/생략 금지)**:
${lockedNarrativeBlocks.join('\n\n')}` : ''}

지금 prototype.html과 docs/ 폴더(특히 04_SPEC.md, 05_ARCH_CONSTITUTION.md, 06_DATA_SCHEMA.md)를 정독하고, 아키텍처 설계와 첫 번째 핵심 모듈 구현을 시작해 주십시오.`;
}

/**
 * Compiles a zero-fake-sample standalone HTML blueprint document (`prototype.html`).
 * If a cached AI-generated domain prototype HTML is supplied, returns it directly.
 * Otherwise, renders strictly user-confirmed Ch.1–Ch.8 planning specifications with zero synthetic CRUD rows.
 */
export function compileStandalonePrototypeHtml(
  plan: SitePlan,
  options?: PrototypePreviewOptions
): string {
  if (options?.cachedPrototypeHtml && options.cachedPrototypeHtml.trim().length > 0) {
    return options.cachedPrototypeHtml;
  }

  const formInputs = options?.formInputs;
  const rawProjectName =
    extractProjectTitleFromInput(formInputs?.['1_project_name']?.userRawInput || '') ||
    extractProjectTitleFromInput(plan.metadata?.projectName || '') ||
    '미정 프로젝트';
  const projectName = escapeHtml(rawProjectName);
  const platform = plan.metadata?.platform === 'APP' ? 'APP' : 'WEB';
  const appProfile = plan.metadata?.appProfile;

  const formBadgeMap: Record<string, string> = {
    web_responsive: '반응형 웹',
    web_pwa: '웹 + PWA',
    mobile_hybrid: '모바일 앱',
    mobile_native: '네이티브 앱',
    desktop_app: '데스크톱 앱',
    multi_platform: '웹 + 앱 통합',
  };
  const platformDisplayBadge =
    (appProfile?.formType ? formBadgeMap[appProfile.formType] : platform === 'APP' ? '모바일 앱' : '반응형 웹');

  const rawPurpose =
    stripHtmlToPlainText(formInputs?.['1_problem_background']?.userRawInput || '') ||
    stripHtmlToPlainText(plan.metadata?.projectOverview?.purpose || '');
  const rawTarget =
    stripHtmlToPlainText(formInputs?.['2_target_persona']?.userRawInput || '') ||
    stripHtmlToPlainText(plan.metadata?.projectOverview?.target || '');
  const rawUserProblems = stripHtmlToPlainText(formInputs?.['2_user_problems']?.userRawInput || '');

  const rawFeaturesText = stripHtmlToPlainText(formInputs?.['3_key_features']?.userRawInput || '');
  const featureLines = rawFeaturesText
    .split(/\n+/)
    .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((l) => l.length > 0);

  const rawHappyPathText = stripHtmlToPlainText(formInputs?.['3_happy_path']?.userRawInput || '');
  const happyPathSteps = rawHappyPathText
    .split(/\s*(?:➔|->|→|>|\n)\s*/)
    .map((s) => s.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((s) => s.length > 0);

  const dataColumnsList = parseDataColumnsInput(formInputs?.['4_data_columns']?.userRawInput || '');
  const translatedFields = translateColumnsToSchema(dataColumnsList, {
    reservedCamelKeys: ['id', 'createdAt', 'updatedAt'],
    reservedSnakeKeys: ['id', 'created_at', 'updated_at'],
  });

  const collectedDomainRules: Array<{
    sectionTitle: string;
    when: string;
    then: string;
    exception: string;
    isLocked: boolean;
  }> = [];

  if (formInputs) {
    for (const ch of GOGUMA_CHAPTERS) {
      for (const sec of ch.sections) {
        const rules = getSectionBusinessRules(formInputs[`${ch.id}_${sec.key}`]).filter(hasMeaningfulRuleContent);
        for (const r of rules) {
          collectedDomainRules.push({
            sectionTitle: sec.title,
            when: stripHtmlToPlainText(r.when),
            then: stripHtmlToPlainText(r.then),
            exception: stripHtmlToPlainText(r.exception),
            isLocked: Boolean(r.isLocked),
          });
        }
      }
    }
  }

  const userDefinedPages = (plan.navigation?.pageStructure || []).map((p) => ({
    name: p.name,
    route: p.route || p.slug || '/',
    purpose: stripHtmlToPlainText(p.purpose || p.script || ''),
  }));

  const rawStackText = stripHtmlToPlainText(formInputs?.['7_stack_requirements']?.userRawInput || '');
  const rawSecurityText = stripHtmlToPlainText(formInputs?.['7_data_sovereignty']?.userRawInput || '');
  const rawMilestonesText = stripHtmlToPlainText(formInputs?.['8_milestone_phases']?.userRawInput || '');
  const milestoneLines = rawMilestonesText
    .split(/\n+/)
    .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter(Boolean);

  const themeTokens = resolvePrototypeTheme(plan.design);
  const blueprintPayload = safeJsonForScript({
    projectName: rawProjectName,
    platformBadge: platformDisplayBadge,
    purpose: rawPurpose,
    target: rawTarget,
    userProblems: rawUserProblems,
    features: featureLines,
    happyPath: happyPathSteps,
    fields: translatedFields,
    rules: collectedDomainRules,
    pages: userDefinedPages,
    stack: rawStackText,
    security: rawSecurityText,
    milestones: milestoneLines,
  });

  return `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${projectName} - 라이브 기획 청사진 (prototype.html)</title>
  <link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/sun-typeface/SUIT@2/fonts/variable/woff2/SUIT-Variable.css" />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400..700;1,9..40,400..700&family=JetBrains+Mono:wght@400;500;600&display=swap" />
  <script src="https://cdn.tailwindcss.com"></script>
  <style>
    :root {
      --bp-bg: ${themeTokens.canvasBg};
      --bp-surface: ${themeTokens.surfaceBg};
      --bp-card: ${themeTokens.cardBg};
      --bp-border: ${themeTokens.border};
      --bp-ink: ${themeTokens.ink};
      --bp-muted: ${themeTokens.inkMuted};
      --bp-primary: ${themeTokens.primary};
      --bp-accent: ${themeTokens.accent};
      --bp-primary-soft: ${themeTokens.primarySoft};
      --bp-primary-soft-text: ${themeTokens.primarySoftText};
    }
    body {
      font-family: "DM Sans", "SUIT Variable", -apple-system, BlinkMacSystemFont, sans-serif;
      background-color: var(--bp-bg);
      color: var(--bp-ink);
      margin: 0;
      line-height: 1.65;
      -webkit-font-smoothing: antialiased;
    }
  </style>
</head>
<body class="min-h-screen">
  <header class="border-b px-6 py-4 sticky top-0 z-10" style="background-color: var(--bp-card); border-color: var(--bp-border);">
    <div class="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
      <div class="min-w-0">
        <div class="text-[11px] font-mono" style="color: var(--bp-primary-soft-text);">
          LIVE SPECIFICATION BLUEPRINT · ${escapeHtml(platformDisplayBadge)}
        </div>
        <h1 class="text-lg sm:text-xl font-bold tracking-tight truncate">${projectName}</h1>
      </div>
      <div class="text-xs font-sans flex items-center gap-2" style="color: var(--bp-muted);">
        <span>${escapeHtml(themeTokens.aestheticLabel)}</span>
        <span class="inline-block w-3 h-3 rounded-[1px] border" style="background-color: var(--bp-primary); border-color: var(--bp-border);"></span>
        <span class="inline-block w-3 h-3 rounded-[1px] border" style="background-color: var(--bp-accent); border-color: var(--bp-border);"></span>
      </div>
    </div>
  </header>

  <main id="blueprintRoot" class="max-w-5xl mx-auto p-6 space-y-6"></main>

  <script>
    const BP = ${blueprintPayload};
    function esc(s) {
      return String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
    }

    function emptySlot(label) {
      return '<div class="p-3 rounded-[2px] border border-dashed text-xs" style="border-color: var(--bp-border); color: var(--bp-muted);">미정 · ' + esc(label) + '</div>';
    }

    function render() {
      const root = document.getElementById('blueprintRoot');
      if (!root) return;

      const pagesHtml = BP.pages.length > 0
        ? '<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">' + BP.pages.map((p, i) => (
            '<div class="p-3.5 rounded-[2px] border" style="background-color: var(--bp-card); border-color: var(--bp-border);">' +
              '<div class="text-[11px] font-mono" style="color: var(--bp-primary-soft-text);">0' + (i + 1) + ' · ' + esc(p.route) + '</div>' +
              '<div class="text-sm font-bold mt-1">' + esc(p.name) + '</div>' +
              (p.purpose ? '<p class="text-xs mt-1" style="color: var(--bp-muted);">' + esc(p.purpose) + '</p>' : '') +
            '</div>'
          )).join('') + '</div>'
        : emptySlot('Ch.06에서 화면 구조(IA)를 정의하면 이곳에 실제 화면 목록이 표시됩니다.');

      const featuresHtml = BP.features.length > 0
        ? '<ol class="space-y-2">' + BP.features.map((f, i) => (
            '<li class="p-3 rounded-[2px] border text-xs flex items-start gap-2.5" style="background-color: var(--bp-card); border-color: var(--bp-border);">' +
              '<span class="font-mono font-bold tabular-nums" style="color: var(--bp-primary-soft-text);">0' + (i + 1) + '</span>' +
              '<span>' + esc(f) + '</span>' +
            '</li>'
          )).join('') + '</ol>'
        : emptySlot('Ch.03에서 핵심 기능을 작성하면 이곳에 반영됩니다.');

      const happyPathHtml = BP.happyPath.length > 0
        ? '<div class="flex flex-wrap items-center gap-2 text-xs">' + BP.happyPath.map((s, i) => (
            '<span class="px-2.5 py-1 rounded-[2px] border font-medium" style="background-color: var(--bp-card); border-color: var(--bp-border);">' +
              '<span class="font-mono mr-1" style="color: var(--bp-primary-soft-text);">0' + (i + 1) + '</span>' + esc(s) +
            '</span>' + (i < BP.happyPath.length - 1 ? '<span style="color: var(--bp-muted);">→</span>' : '')
          )).join('') + '</div>'
        : emptySlot('Ch.03에서 사용자 핵심 흐름(Happy Path)을 입력해 주세요.');

      const fieldsHtml = BP.fields.length > 0
        ? '<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">' + BP.fields.map((f) => (
            '<div class="p-3 rounded-[2px] border flex items-center justify-between gap-2 text-xs" style="background-color: var(--bp-card); border-color: var(--bp-border);">' +
              '<span class="font-semibold">' + esc(f.label) + '</span>' +
              '<span class="font-mono text-[11px]" style="color: var(--bp-muted);">' + esc(f.camelCase) + ' · ' + esc(f.tsType) + '</span>' +
            '</div>'
          )).join('') + '</div>'
        : emptySlot('Ch.04에서 저장할 데이터 항목을 입력하면 스키마가 자동 구성됩니다.');

      const rulesHtml = BP.rules.length > 0
        ? '<div class="space-y-2">' + BP.rules.map((r) => (
            '<div class="p-3 rounded-[2px] border text-xs space-y-1" style="background-color: var(--bp-card); border-color: var(--bp-border);">' +
              '<div class="font-semibold" style="color: var(--bp-primary-soft-text);">' + esc(r.sectionTitle) + (r.isLocked ? ' · [LOCKED]' : '') + '</div>' +
              '<div><strong>WHEN:</strong> ' + esc(r.when || '미정') + '</div>' +
              '<div><strong>THEN:</strong> ' + esc(r.then || '미정') + '</div>' +
              (r.exception ? '<div style="color: var(--bp-muted);"><strong>EXCEPT WHEN:</strong> ' + esc(r.exception) + '</div>' : '') +
            '</div>'
          )).join('') + '</div>'
        : emptySlot('Ch.04에서 예외/검증 규칙(WHEN / THEN)을 추가할 수 있습니다.');

      root.innerHTML =
        '<section class="p-5 rounded-[2px] border space-y-3" style="background-color: var(--bp-surface); border-color: var(--bp-border);">' +
          '<h2 class="text-sm font-bold">01–02 · 서비스 목적 및 타깃 사용자</h2>' +
          (BP.purpose ? '<p class="text-xs leading-relaxed">' + esc(BP.purpose) + '</p>' : emptySlot('Ch.01 서비스 목적 미정')) +
          '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">' +
            '<div><div class="text-[11px] font-semibold mb-1" style="color: var(--bp-muted);">주요 사용자</div>' + (BP.target ? '<p class="text-xs">' + esc(BP.target) + '</p>' : emptySlot('Ch.02 타깃 사용자 미정')) + '</div>' +
            '<div><div class="text-[11px] font-semibold mb-1" style="color: var(--bp-muted);">해결할 문제</div>' + (BP.userProblems ? '<p class="text-xs">' + esc(BP.userProblems) + '</p>' : emptySlot('Ch.02 해결 과제 미정')) + '</div>' +
          '</div>' +
        '</section>' +
        '<section class="p-5 rounded-[2px] border space-y-3" style="background-color: var(--bp-surface); border-color: var(--bp-border);">' +
          '<h2 class="text-sm font-bold">03 · 확정된 핵심 기능 및 이용 흐름</h2>' +
          featuresHtml +
          '<div class="pt-2">' + happyPathHtml + '</div>' +
        '</section>' +
        '<section class="p-5 rounded-[2px] border space-y-3" style="background-color: var(--bp-surface); border-color: var(--bp-border);">' +
          '<h2 class="text-sm font-bold">04 · 데이터 스키마 및 도메인 규칙</h2>' +
          fieldsHtml +
          rulesHtml +
        '</section>' +
        '<section class="p-5 rounded-[2px] border space-y-3" style="background-color: var(--bp-surface); border-color: var(--bp-border);">' +
          '<h2 class="text-sm font-bold">06 · 화면 구조 (Information Architecture)</h2>' +
          pagesHtml +
        '</section>';
    }

    render();
  </script>
</body>
</html>`;
}
