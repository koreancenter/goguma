import {
  BenchmarkCompetitorSuggestion,
  BenchmarkSiteAnalysis,
  BenchmarkSpecData,
  FormInputEntity,
  Language,
  SitePlan,
} from '../types';
import { getAISettings, getActiveAILabel } from './aiConfig';
import { extractProjectTitleFromInput, stripHtmlToPlainText } from './documentAttachmentParser';

export function normalizeBenchmarkUrl(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    throw new Error('분석할 벤치마킹 사이트 주소를 입력해 주세요.');
  }
  if (/^(?:javascript|data|vbscript|file):/i.test(trimmed)) {
    throw new Error('http:// 또는 https:// 웹 주소만 입력할 수 있습니다.');
  }
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error('올바른 웹사이트 주소 형식이 아닙니다. (예: https://linear.app)');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('http:// 또는 https:// 주소만 지원합니다.');
  }
  return parsed.toString();
}

export function isSafeExternalHttpUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function getPreferredGeminiModel(configuredModel?: string): string {
  if (!configuredModel || configuredModel === 'gemini-3.8-flash') {
    return 'gemini-4-hydrogen';
  }
  return configuredModel;
}

function extractJsonObject(raw: string): any {
  const trimmed = (raw || '').trim();
  if (!trimmed) return {};
  const fenceMatch = trimmed.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  const jsonSlice =
    firstBrace !== -1 && lastBrace > firstBrace
      ? candidate.slice(firstBrace, lastBrace + 1)
      : candidate;
  return JSON.parse(jsonSlice);
}

function getLangNote(language: Language): string {
  switch (language) {
    case 'en':
      return 'Write all analysis text in clear, concise English.';
    case 'ja':
      return 'すべての分析テキストを自然で簡潔な日本語で記述してください。';
    case 'id':
      return 'Tulis seluruh hasil analisis dalam bahasa Indonesia yang jelas dan ringkas.';
    default:
      return '모든 분석 문구와 기능 제안은 비개발자도 바로 이해할 수 있는 명확한 한국어로 작성하세요.';
  }
}

function toStringArray(val: unknown, max = 6): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
    .slice(0, max);
}

interface InspectedSiteSnapshot {
  url: string;
  title: string;
  description: string;
  headings: string[];
  textSnippet: string;
}

async function fetchSiteSnapshotBestEffort(url: string): Promise<InspectedSiteSnapshot | null> {
  try {
    const resp = await fetch('/api/benchmark/inspect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    if (!data || typeof data.url !== 'string') return null;
    return data as InspectedSiteSnapshot;
  } catch {
    return null;
  }
}

function extractGroundingSources(groundingMetadata: any): { title: string; uri: string }[] {
  const chunks = groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const out: { title: string; uri: string }[] = [];
  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title;
    if (typeof uri === 'string' && isSafeExternalHttpUrl(uri) && !seen.has(uri)) {
      seen.add(uri);
      out.push({
        title: typeof title === 'string' && title.trim() ? title.trim() : uri,
        uri,
      });
    }
  }
  return out.slice(0, 6);
}

function buildProjectContextSnippet(
  plan: SitePlan,
  formInputs?: Record<string, FormInputEntity>
): string {
  const projectName =
    extractProjectTitleFromInput(formInputs?.['1_project_name']?.userRawInput || '') ||
    extractProjectTitleFromInput(plan.metadata?.projectName || '') ||
    '';
  const background =
    stripHtmlToPlainText(formInputs?.['1_problem_background']?.userRawInput || '') ||
    stripHtmlToPlainText(plan.metadata?.projectOverview?.purpose || '');
  const features = stripHtmlToPlainText(formInputs?.['3_key_features']?.userRawInput || '');
  const persona = stripHtmlToPlainText(formInputs?.['2_target_persona']?.userRawInput || '');
  const formType = plan.metadata?.appProfile?.formType || 'web_responsive';

  return [
    `Project Name: ${projectName || '(Not yet finalized)'}`,
    `Platform Target: ${formType}`,
    background ? `Problem & Goal: ${background.slice(0, 500)}` : '',
    persona ? `Target Persona: ${persona.slice(0, 300)}` : '',
    features ? `Current Features: ${features.slice(0, 400)}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function analyzeBenchmarkUrlWithAi({
  rawUrl,
  plan,
  formInputs,
  language = 'ko',
}: {
  rawUrl: string;
  plan: SitePlan;
  formInputs?: Record<string, FormInputEntity>;
  language?: Language;
}): Promise<{ analysis: BenchmarkSiteAnalysis; modelLabel: string }> {
  const normalizedUrl = normalizeBenchmarkUrl(rawUrl);
  const aiSettings = getAISettings();
  const modelLabel = getActiveAILabel(aiSettings);

  if (aiSettings.provider === 'webllm') {
    throw new Error(
      '브라우저 내장 WebLLM 엔진은 외부 사이트 분석에 제한이 있습니다. 환경설정에서 Gemini 또는 Ollama로 전환해 주세요.'
    );
  }

  const projectContext = buildProjectContextSnippet(plan, formInputs);
  // Best-effort SSRF-safe server inspection (gives reliable metadata even for SPAs or Ollama)
  const snapshot = await fetchSiteSnapshotBestEffort(normalizedUrl);
  const snapshotText = snapshot
    ? [
        `\n[SERVER-INSPECTED PUBLIC PAGE SNAPSHOT]`,
        `Resolved URL: ${snapshot.url}`,
        `Page Title: ${snapshot.title}`,
        snapshot.description ? `Meta Description: ${snapshot.description}` : '',
        snapshot.headings.length > 0 ? `Visible Headings: ${snapshot.headings.join(' | ')}` : '',
        snapshot.textSnippet ? `Page Text Excerpt: ${snapshot.textSnippet.slice(0, 2200)}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  const systemInstruction = [
    'You are a Principal Product Architect and UX Strategist.',
    'Analyze the target benchmark website URL and compare it against the user project context so a non-developer founder can elevate their software specification.',
    getLangNote(language),
    'Output ONLY a single valid JSON object matching this schema (no extra commentary outside JSON):',
    `{
  "siteName": "Short service/product name",
  "summary": "2-sentence concise overview of what the benchmark site does and its positioning",
  "targetAudience": "Who primarily uses this benchmark site",
  "coreFeatures": ["4 to 6 concrete product features worth benchmarking"],
  "uxHighlights": ["3 to 4 concrete UI/UX layout or workflow strengths"],
  "weaknessesAndGaps": ["3 concrete limitations, friction points, or underserved needs"],
  "differentiationPoints": ["3 actionable ways the user's app can differentiate or improve upon it"],
  "suggestedDataFields": ["4 to 6 concrete data column/entity field names in plain domain terms"],
  "suggestedScreens": [
    { "name": "Screen Title", "route": "/example-route", "purpose": "One-line purpose" }
  ]
}`,
  ].join('\n');

  const userPrompt = [
    `Benchmark Target URL: ${normalizedUrl}`,
    '',
    '[USER PROJECT CONTEXT]',
    projectContext,
    snapshotText,
    '',
    'Inspect the URL content thoroughly and return the structured JSON benchmark breakdown.',
  ]
    .filter(Boolean)
    .join('\n');

  let rawText = '';
  let groundingSources: { title: string; uri: string }[] = [];

  if (aiSettings.provider === 'gemini') {
    const resp = await fetch('/api/gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: getPreferredGeminiModel(aiSettings.gemini.model),
        contents: userPrompt,
        config: {
          systemInstruction,
          tools: [{ urlContext: {} }, { googleSearch: {} }],
        },
        apiKey: aiSettings.gemini.apiKey || undefined,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data?.error || '벤치마크 사이트 AI 분석에 실패했습니다.');
    }
    rawText = data?.text || '';
    groundingSources = extractGroundingSources(data?.groundingMetadata);
  } else {
    if (!snapshot) {
      throw new Error(
        '로컬 Ollama 모드에서 사이트 본문을 가져오지 못했습니다. 사이트 URL 접근이 차단되었거나 네트워크를 확인해 주세요.'
      );
    }
    const resp = await fetch('/api/ollama/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpoint: aiSettings.ollama.endpoint,
        model: aiSettings.ollama.model,
        stream: false,
        format: 'json',
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data?.error || '로컬 Ollama 벤치마크 분석에 실패했습니다.');
    }
    rawText = data?.text || '';
  }

  let parsed: any = {};
  try {
    parsed = extractJsonObject(rawText);
  } catch {
    parsed = {
      siteName: snapshot?.title || new URL(normalizedUrl).hostname,
      summary: rawText.trim().slice(0, 400) || snapshot?.description || normalizedUrl,
    };
  }

  const hostnameFallback = new URL(normalizedUrl).hostname.replace(/^www\./, '');
  const suggestedScreens = Array.isArray(parsed.suggestedScreens)
    ? parsed.suggestedScreens
        .filter((s: any) => s && typeof s.name === 'string' && s.name.trim())
        .slice(0, 4)
        .map((s: any) => ({
          name: s.name.trim(),
          route:
            typeof s.route === 'string' && s.route.trim().startsWith('/')
              ? s.route.trim()
              : `/${s.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'view'}`,
          purpose: typeof s.purpose === 'string' ? s.purpose.trim() : '',
        }))
    : [];

  const analysis: BenchmarkSiteAnalysis = {
    id: `bench_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    url: snapshot?.url || normalizedUrl,
    siteName:
      typeof parsed.siteName === 'string' && parsed.siteName.trim()
        ? parsed.siteName.trim()
        : snapshot?.title || hostnameFallback,
    summary:
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : snapshot?.description || `${hostnameFallback} 서비스 구조 분석`,
    targetAudience:
      typeof parsed.targetAudience === 'string' ? parsed.targetAudience.trim() : '',
    coreFeatures: toStringArray(parsed.coreFeatures, 6),
    uxHighlights: toStringArray(parsed.uxHighlights, 4),
    weaknessesAndGaps: toStringArray(parsed.weaknessesAndGaps, 4),
    differentiationPoints: toStringArray(parsed.differentiationPoints, 4),
    suggestedDataFields: toStringArray(parsed.suggestedDataFields, 6),
    suggestedScreens,
    groundingSources,
    analyzedAt: new Date().toISOString(),
    modelLabel,
  };

  return { analysis, modelLabel };
}

export async function recommendBenchmarkCompetitorsWithAi({
  primaryUrl,
  latestAnalysis,
  plan,
  formInputs,
  language = 'ko',
}: {
  primaryUrl?: string;
  latestAnalysis?: BenchmarkSiteAnalysis;
  plan: SitePlan;
  formInputs?: Record<string, FormInputEntity>;
  language?: Language;
}): Promise<{
  recommendations: BenchmarkCompetitorSuggestion[];
  groundingSources: { title: string; uri: string }[];
  modelLabel: string;
}> {
  const aiSettings = getAISettings();
  const modelLabel = getActiveAILabel(aiSettings);

  if (aiSettings.provider === 'webllm') {
    throw new Error(
      '브라우저 내장 WebLLM 엔진은 실시간 비교 서비스 추천을 지원하지 않습니다. Gemini 또는 Ollama로 전환해 주세요.'
    );
  }

  const projectContext = buildProjectContextSnippet(plan, formInputs);
  const anchorText = latestAnalysis
    ? `Reference Benchmark Analyzed:\n- Name: ${latestAnalysis.siteName}\n- URL: ${latestAnalysis.url}\n- Summary: ${latestAnalysis.summary}`
    : primaryUrl
    ? `User Reference URL: ${primaryUrl}`
    : 'No reference URL entered yet; recommend top real-world web/app benchmarks fitting the project domain.';

  const systemInstruction = [
    'You are a Senior Product Strategist recommending real, active web/app benchmarks for comparative product refinement.',
    getLangNote(language),
    'Recommend 3 to 4 REAL, well-known or domain-leading web applications or SaaS products that solve a closely related problem.',
    'Every URL MUST be a real https:// domain you are confident exists (never invent fake domains).',
    'Output ONLY a single valid JSON object matching this exact schema:',
    `{
  "recommendations": [
    {
      "name": "Service Name",
      "url": "https://...",
      "category": "Short category badge (e.g., 예약 SaaS, 버티컬 커머스)",
      "whyRelevant": "1-sentence explanation of why this is a strong comparison benchmark",
      "strengths": ["2 concrete UX or business strengths"],
      "gapsToExploit": ["1 to 2 gaps where the user's app can win"],
      "adoptableFeatures": ["2 concrete features worth adopting"]
    }
  ]
}`,
  ].join('\n');

  const userPrompt = [
    '[USER PROJECT CONTEXT]',
    projectContext,
    '',
    anchorText,
    '',
    'Search and select 3 to 4 comparable web/apps that help refine and elevate this specification.',
  ].join('\n');

  let rawText = '';
  let groundingSources: { title: string; uri: string }[] = [];

  if (aiSettings.provider === 'gemini') {
    const resp = await fetch('/api/gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: getPreferredGeminiModel(aiSettings.gemini.model),
        contents: userPrompt,
        config: {
          systemInstruction,
          tools: [{ googleSearch: {} }],
        },
        apiKey: aiSettings.gemini.apiKey || undefined,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data?.error || 'AI 비교 웹/앱 추천 생성에 실패했습니다.');
    }
    rawText = data?.text || '';
    groundingSources = extractGroundingSources(data?.groundingMetadata);
  } else {
    const resp = await fetch('/api/ollama/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpoint: aiSettings.ollama.endpoint,
        model: aiSettings.ollama.model,
        stream: false,
        format: 'json',
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data?.error || '로컬 Ollama 비교 서비스 추천에 실패했습니다.');
    }
    rawText = data?.text || '';
  }

  const parsed = extractJsonObject(rawText);
  const rawList = Array.isArray(parsed?.recommendations) ? parsed.recommendations : [];
  const recommendations: BenchmarkCompetitorSuggestion[] = rawList
    .filter((item: any) => item && typeof item.name === 'string' && item.name.trim())
    .slice(0, 4)
    .map((item: any, idx: number) => {
      let safeUrl = '';
      try {
        if (typeof item.url === 'string' && item.url.trim()) {
          safeUrl = normalizeBenchmarkUrl(item.url);
        }
      } catch {
        safeUrl = '';
      }
      return {
        id: `rec_${Date.now()}_${idx}`,
        name: item.name.trim(),
        url: safeUrl,
        category: typeof item.category === 'string' ? item.category.trim() : 'Benchmark',
        whyRelevant: typeof item.whyRelevant === 'string' ? item.whyRelevant.trim() : '',
        strengths: toStringArray(item.strengths, 3),
        gapsToExploit: toStringArray(item.gapsToExploit, 3),
        adoptableFeatures: toStringArray(item.adoptableFeatures, 4),
      };
    });

  return { recommendations, groundingSources, modelLabel };
}

export function formatBenchmarkMarkdownSummary(data?: BenchmarkSpecData | null): string {
  if (!data) return '';
  const blocks: string[] = [];

  if (data.analyses.length > 0) {
    blocks.push('### 1. 직접 분석한 벤치마크 서비스');
    for (const a of data.analyses) {
      blocks.push(`#### ${a.siteName} (${a.url})`);
      if (a.summary) blocks.push(`- **서비스 요약**: ${a.summary}`);
      if (a.targetAudience) blocks.push(`- **주요 타깃**: ${a.targetAudience}`);
      if (a.coreFeatures.length > 0) {
        blocks.push(`- **참고 핵심 기능**: ${a.coreFeatures.join(' · ')}`);
      }
      if (a.uxHighlights.length > 0) {
        blocks.push(`- **UX/UI 강점**: ${a.uxHighlights.join(' · ')}`);
      }
      if (a.weaknessesAndGaps.length > 0) {
        blocks.push(`- **기존 한계 및 공백**: ${a.weaknessesAndGaps.join(' · ')}`);
      }
      if (a.differentiationPoints.length > 0) {
        blocks.push(`- **우리 서비스 차별화 전략**: ${a.differentiationPoints.join(' · ')}`);
      }
    }
  }

  if (data.recommendations.length > 0) {
    blocks.push('### 2. AI 추천 비교 웹/앱 리서치');
    for (const r of data.recommendations) {
      blocks.push(
        `- **${r.name}**${r.url ? ` (${r.url})` : ''}${r.category ? ` [${r.category}]` : ''}: ${r.whyRelevant}`
      );
      if (r.strengths.length > 0) {
        blocks.push(`  - 강점: ${r.strengths.join(', ')}`);
      }
      if (r.gapsToExploit.length > 0) {
        blocks.push(`  - 차별화 틈새: ${r.gapsToExploit.join(', ')}`);
      }
    }
  }

  if (data.adoptedItems.length > 0) {
    blocks.push('### 3. 사양서 고도화 반영 항목');
    for (const item of data.adoptedItems) {
      blocks.push(`- ${item}`);
    }
  }

  return blocks.join('\n').trim();
}
