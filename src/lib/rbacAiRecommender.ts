import { FormInputEntity, Language, SitePlan } from '../types';
import { getAISettings, getActiveAILabel } from './aiConfig';
import { getSectionBusinessRules, hasMeaningfulRuleContent } from './businessRulesSerializer';
import { extractProjectTitleFromInput, stripHtmlToPlainText } from './documentAttachmentParser';
import {
  RbacAuthPolicyFlags,
  RbacDomainPreset,
  RbacPermAction,
  RbacResourceRow,
  RbacRoleDef,
  emptyRbacActionSet,
} from './rbacPresetsStorage';

export interface RbacContextSnapshot {
  hasContext: boolean;
  analyzedSignals: string[];
  promptSummary: string;
}

export interface RbacAiRecommendation {
  recommendedTypeName: string;
  reasoning: string;
  matchedPresetLabel?: string;
  authFlags: RbacAuthPolicyFlags;
  roles: RbacRoleDef[];
  resources: RbacResourceRow[];
  analyzedSignals: string[];
  modelLabel: string;
}

interface RawAiRbacRole {
  name?: string;
  summary?: string;
}

interface RawAiRolePerm {
  roleName?: string;
  read?: boolean;
  create?: boolean;
  update?: boolean;
  delete?: boolean;
  approve?: boolean;
}

interface RawAiResource {
  name?: string;
  rolePermissions?: RawAiRolePerm[];
}

interface RawAiRbacPayload {
  recommendedTypeName?: string;
  reasoning?: string;
  matchedPresetLabel?: string;
  authFlags?: Partial<RbacAuthPolicyFlags>;
  roles?: RawAiRbacRole[];
  resources?: RawAiResource[];
}

export function collectRbacContextSnapshot(
  plan: SitePlan,
  formInputs?: Record<string, FormInputEntity>,
  existingRoles: RbacRoleDef[] = [],
  existingResources: RbacResourceRow[] = []
): RbacContextSnapshot {
  const analyzedSignals: string[] = [];
  const lines: string[] = [];

  const title =
    extractProjectTitleFromInput(formInputs?.['1_project_name']?.userRawInput || '') ||
    extractProjectTitleFromInput(plan.metadata?.projectName || '') ||
    (plan.metadata?.title || '').trim();
  const projectNameRaw = stripHtmlToPlainText(formInputs?.['1_project_name']?.userRawInput || '');
  const problemBg = stripHtmlToPlainText(formInputs?.['1_problem_background']?.userRawInput || '');
  const benchmarkRef = stripHtmlToPlainText(formInputs?.['1_benchmark_reference']?.userRawInput || '');
  const benchmarkAnalysis = (plan.metadata?.projectOverview?.benchmarkAnalysis || '').trim();
  const userProblems = stripHtmlToPlainText(formInputs?.['2_user_problems']?.userRawInput || '');
  const rawPersona = stripHtmlToPlainText(formInputs?.['2_target_persona']?.userRawInput || '');
  const keyFeatures = stripHtmlToPlainText(formInputs?.['3_key_features']?.userRawInput || '');
  const happyPath = stripHtmlToPlainText(formInputs?.['3_happy_path']?.userRawInput || '');
  const dataColumns = stripHtmlToPlainText(formInputs?.['4_data_columns']?.userRawInput || '');
  const overviewPurpose = (plan.metadata?.projectOverview?.purpose || '').trim();
  const overviewTarget = (plan.metadata?.projectOverview?.targetAudience || plan.metadata?.projectOverview?.target || '').trim();
  const pages = plan.navigation?.pageStructure || [];

  const platform = plan.metadata?.platform || 'WEB';
  const appForm = plan.metadata?.appProfile?.formType || 'web_responsive';

  if (title || projectNameRaw) {
    analyzedSignals.push('01. 서비스 명칭·정의');
    lines.push(`- 서비스 명칭: ${title || projectNameRaw}`);
    if (projectNameRaw && projectNameRaw !== title) {
      lines.push(`- 서비스 정의 상세:\n${projectNameRaw.slice(0, 700)}`);
    }
  }

  lines.push(`- 플랫폼 형태: ${platform} (${appForm})`);

  if (problemBg || overviewPurpose) {
    analyzedSignals.push('01. 개발 배경·목적');
    lines.push(`- 개발 배경 및 목적: ${(problemBg || overviewPurpose).slice(0, 700)}`);
  }

  if (benchmarkRef || benchmarkAnalysis) {
    analyzedSignals.push('01. 벤치마크 분석');
    lines.push(`- 벤치마크 참고: ${(benchmarkRef || benchmarkAnalysis).slice(0, 500)}`);
  }

  if (userProblems) {
    analyzedSignals.push('02. 사용자 요구사항');
    lines.push(`- 사용자 요구사항 및 불편사항: ${userProblems.slice(0, 600)}`);
  }

  if (rawPersona && !/권한 매트릭스|Permission Matrix/i.test(rawPersona)) {
    analyzedSignals.push('02. 주요 사용자군');
    lines.push(`- 사용자군 메모: ${rawPersona.slice(0, 400)}`);
  } else if (overviewTarget && existingRoles.length === 0) {
    analyzedSignals.push('02. 타깃 사용자');
    lines.push(`- 타깃 사용자: ${overviewTarget.slice(0, 300)}`);
  }

  if (keyFeatures || happyPath) {
    analyzedSignals.push('03. 핵심 기능·흐름');
    if (keyFeatures) lines.push(`- 핵심 기능: ${keyFeatures.slice(0, 500)}`);
    if (happyPath) lines.push(`- 사용자 흐름: ${happyPath.slice(0, 400)}`);
  }

  if (dataColumns) {
    analyzedSignals.push('04. 데이터 항목');
    lines.push(`- 데이터 모델 항목: ${dataColumns.slice(0, 400)}`);
  }

  if (pages.length > 0) {
    analyzedSignals.push('06. 화면 구조');
    lines.push(
      `- 설계된 화면 목록: ${pages
        .slice(0, 10)
        .map((p) => `${p.name}(${p.route || '/'})`)
        .join(', ')}`
    );
  }

  // Include any domain business rules already registered in Ch.1–Ch.2
  const ruleLines: string[] = [];
  if (formInputs) {
    for (const key of ['1_project_name', '1_problem_background', '2_target_persona', '2_user_problems']) {
      const rules = getSectionBusinessRules(formInputs[key]).filter(hasMeaningfulRuleContent);
      for (const r of rules) {
        ruleLines.push(`  · WHEN ${stripHtmlToPlainText(r.when)} -> THEN ${stripHtmlToPlainText(r.then)}`);
      }
    }
  }
  if (ruleLines.length > 0) {
    analyzedSignals.push('비즈니스 규칙');
    lines.push(`- 등록된 비즈니스 규칙:\n${ruleLines.slice(0, 8).join('\n')}`);
  }

  if (existingRoles.length > 0 || existingResources.length > 0) {
    analyzedSignals.push('현재 작성 중인 역할·기능');
    if (existingRoles.length > 0) {
      lines.push(`- 현재 입력된 역할 초안: ${existingRoles.map((r) => r.name).join(', ')}`);
    }
    if (existingResources.length > 0) {
      lines.push(`- 현재 입력된 기능 항목 초안: ${existingResources.map((r) => r.name).join(', ')}`);
    }
  }

  return {
    hasContext: analyzedSignals.length > 0,
    analyzedSignals,
    promptSummary: lines.join('\n'),
  };
}

export function extractJsonFromAiText(rawText: string): RawAiRbacPayload {
  const trimmed = (rawText || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  const jsonSlice =
    firstBrace !== -1 && lastBrace > firstBrace
      ? candidate.slice(firstBrace, lastBrace + 1)
      : candidate;
  return JSON.parse(jsonSlice) as RawAiRbacPayload;
}

export function normalizeAiRbacRecommendation(
  payload: RawAiRbacPayload,
  analyzedSignals: string[],
  modelLabel: string,
  language: Language
): RbacAiRecommendation {
  const stamp = Date.now();
  const rawRoles = Array.isArray(payload.roles) ? payload.roles : [];
  const roles: RbacRoleDef[] = rawRoles
    .map((r, idx) => ({
      id: `ai_role_${stamp}_${idx}`,
      name: (r?.name || '').trim(),
      summary: (r?.summary || '').trim(),
    }))
    .filter((r) => Boolean(r.name))
    .slice(0, 6);

  if (roles.length === 0) {
    throw new Error(
      language === 'en'
        ? 'AI did not return valid roles. Please retry.'
        : 'AI 응답에서 유효한 역할 목록을 추출하지 못했습니다. 다시 시도해 주세요.'
    );
  }

  const rawResources = Array.isArray(payload.resources) ? payload.resources : [];
  const resources: RbacResourceRow[] = rawResources
    .map((res, resIdx) => {
      const name = (res?.name || '').trim();
      if (!name) return null;

      const perms: Record<string, Record<RbacPermAction, boolean>> = {};
      roles.forEach((role) => {
        perms[role.id] = emptyRbacActionSet();
      });

      const rawRolePerms = Array.isArray(res?.rolePermissions) ? res.rolePermissions : [];
      for (const rp of rawRolePerms) {
        const targetName = (rp?.roleName || '').trim().toLowerCase();
        if (!targetName) continue;
        const matchedRole =
          roles.find((r) => r.name.trim().toLowerCase() === targetName) ||
          roles.find(
            (r) =>
              r.name.trim().toLowerCase().includes(targetName) ||
              targetName.includes(r.name.trim().toLowerCase())
          );
        if (!matchedRole) continue;
        perms[matchedRole.id] = {
          read: Boolean(rp.read),
          create: Boolean(rp.create),
          update: Boolean(rp.update),
          delete: Boolean(rp.delete),
          approve: Boolean(rp.approve),
        };
      }

      return {
        id: `ai_res_${stamp}_${resIdx}`,
        name,
        perms,
      };
    })
    .filter((row): row is RbacResourceRow => Boolean(row))
    .slice(0, 8);

  if (resources.length === 0) {
    throw new Error(
      language === 'en'
        ? 'AI did not return valid feature/resource permissions. Please retry.'
        : 'AI 응답에서 유효한 기능·권한 항목을 추출하지 못했습니다. 다시 시도해 주세요.'
    );
  }

  const recommendedTypeName =
    (payload.recommendedTypeName || '').trim() ||
    (language === 'en' ? 'AI Recommended Role Set' : 'AI 추천 역할·권한 유형');
  const reasoning = (payload.reasoning || '').trim();

  const authFlags: RbacAuthPolicyFlags = {
    allowGuestBrowse: Boolean(payload.authFlags?.allowGuestBrowse),
    socialLogin:
      payload.authFlags?.socialLogin !== undefined ? Boolean(payload.authFlags.socialLogin) : true,
    emailAuth:
      payload.authFlags?.emailAuth !== undefined ? Boolean(payload.authFlags.emailAuth) : true,
    adminTwoFactor:
      payload.authFlags?.adminTwoFactor !== undefined
        ? Boolean(payload.authFlags.adminTwoFactor)
        : true,
  };

  return {
    recommendedTypeName,
    reasoning,
    matchedPresetLabel: payload.matchedPresetLabel?.trim() || undefined,
    authFlags,
    roles,
    resources,
    analyzedSignals,
    modelLabel,
  };
}

export async function analyzeAndRecommendRbacPreset(params: {
  plan: SitePlan;
  formInputs?: Record<string, FormInputEntity>;
  existingRoles?: RbacRoleDef[];
  existingResources?: RbacResourceRow[];
  availablePresets?: RbacDomainPreset[];
  language: Language;
}): Promise<RbacAiRecommendation> {
  const {
    plan,
    formInputs,
    existingRoles = [],
    existingResources = [],
    availablePresets = [],
    language,
  } = params;

  const snapshot = collectRbacContextSnapshot(plan, formInputs, existingRoles, existingResources);
  if (!snapshot.hasContext) {
    throw new Error(
      language === 'en'
        ? 'Enter your service name, goal, or user needs in Ch.01–Ch.02 first so AI can recommend a matching role type.'
        : '먼저 Ch.01(서비스 명칭·개발 배경) 또는 Ch.02(사용자 요구사항)에 내용을 입력해야 AI가 서비스에 맞는 유형을 분석해 추천할 수 있습니다.'
    );
  }

  const aiSettings = getAISettings();
  const presetHints = availablePresets.map((p) => `- ${p.label} (${p.roles.map((r) => r.name).join(', ')})`).join('\n');

  const responseLanguageLabel =
    language === 'ko'
      ? 'Korean (한국어)'
      : language === 'ja'
      ? 'Japanese (日本語)'
      : language === 'id'
      ? 'Indonesian (Bahasa Indonesia)'
      : 'English';

  const systemInstruction = [
    `You are a Principal Software & Security Architect designing an RBAC (Role-Based Access Control) permission matrix.`,
    `Analyze the user's entered planning data carefully and recommend the single best-fitting domain role & permission architecture.`,
    `All text values (recommendedTypeName, reasoning, role names, role summaries, resource names) MUST be written naturally in ${responseLanguageLabel}.`,
    `Design 3 to 5 clear roles ordered from lowest privilege to highest privilege, and 3 to 6 domain-specific resource/feature rows (NEVER generic placeholders).`,
    `If the user already provided draft roles or resource names, respect and refine them cleanly while ensuring least-privilege security (e.g., guests/viewers do not get delete/approve, operators/admins get approve/manage rights).`,
    `Return ONLY valid JSON matching the requested schema.`,
  ].join('\n');

  const userPrompt = [
    `## Previously Entered Project Context`,
    snapshot.promptSummary,
    presetHints ? `\n## Existing Reference Preset Types (for orientation only)\n${presetHints}` : '',
    `\nRespond with JSON fields: recommendedTypeName, reasoning (1-2 crisp sentences referencing their actual domain), matchedPresetLabel (closest existing type or empty string), authFlags (allowGuestBrowse, socialLogin, emailAuth, adminTwoFactor), roles (array of {name, summary}), resources (array of {name, rolePermissions: array of {roleName, read, create, update, delete, approve}}).`,
  ]
    .filter(Boolean)
    .join('\n');

  const responseSchema = {
    type: 'OBJECT',
    properties: {
      recommendedTypeName: { type: 'STRING' },
      reasoning: { type: 'STRING' },
      matchedPresetLabel: { type: 'STRING' },
      authFlags: {
        type: 'OBJECT',
        properties: {
          allowGuestBrowse: { type: 'BOOLEAN' },
          socialLogin: { type: 'BOOLEAN' },
          emailAuth: { type: 'BOOLEAN' },
          adminTwoFactor: { type: 'BOOLEAN' },
        },
        required: ['allowGuestBrowse', 'socialLogin', 'emailAuth', 'adminTwoFactor'],
      },
      roles: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            name: { type: 'STRING' },
            summary: { type: 'STRING' },
          },
          required: ['name', 'summary'],
        },
      },
      resources: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            name: { type: 'STRING' },
            rolePermissions: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  roleName: { type: 'STRING' },
                  read: { type: 'BOOLEAN' },
                  create: { type: 'BOOLEAN' },
                  update: { type: 'BOOLEAN' },
                  delete: { type: 'BOOLEAN' },
                  approve: { type: 'BOOLEAN' },
                },
                required: ['roleName', 'read', 'create', 'update', 'delete', 'approve'],
              },
            },
          },
          required: ['name', 'rolePermissions'],
        },
      },
    },
    required: ['recommendedTypeName', 'reasoning', 'authFlags', 'roles', 'resources'],
  };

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
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema,
        },
        apiKey: aiSettings.gemini.apiKey?.trim() || undefined,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        data?.error ||
          (language === 'en'
            ? `Failed to analyze roles with AI (HTTP ${res.status}).`
            : `AI 역할·권한 유형 분석 요청에 실패했습니다 (HTTP ${res.status}).`)
      );
    }
    rawText = data.text || '';
  } else if (aiSettings.provider === 'webllm') {
    throw new Error(
      language === 'en'
        ? 'WebLLM is currently selected in AI Settings. Switch to Gemini or Ollama to run RBAC analysis.'
        : '현재 AI 엔진으로 WebLLM이 선택되어 있습니다. 환경 설정(/settings?tab=engine)에서 Gemini 또는 Ollama를 선택해 주세요.'
    );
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
            ? `Local Ollama role analysis failed (HTTP ${res.status}).`
            : `로컬 Ollama 역할 분석에 실패했습니다 (HTTP ${res.status}).`)
      );
    }
    rawText = data.text || '';
  }

  const parsed = extractJsonFromAiText(rawText);
  return normalizeAiRbacRecommendation(
    parsed,
    snapshot.analyzedSignals,
    getActiveAILabel(aiSettings),
    language
  );
}
