import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import type { FormInputEntity, SitePlan } from '../../types';
import {
  analyzeAndRecommendRbacPreset,
  collectRbacContextSnapshot,
  extractJsonFromAiText,
  normalizeAiRbacRecommendation,
} from '../rbacAiRecommender';

function createMinimalPlan(overrides?: Partial<SitePlan>): SitePlan {
  return {
    metadata: {
      title: '',
      projectName: '',
      platform: 'WEB',
      appProfile: { formType: 'web_responsive' },
      projectOverview: {
        purpose: '',
        target: '',
        targetAudience: '',
      },
    },
    navigation: {
      pageStructure: [],
    },
    ...(overrides || {}),
  } as unknown as SitePlan;
}

function makeFormInput(chapterId: number, sectionKey: string, userRawInput: string): FormInputEntity {
  return {
    id: `proj_${chapterId}_${sectionKey}`,
    projectId: 'proj',
    chapterId,
    sectionKey,
    userRawInput,
    lastSavedAt: new Date().toISOString(),
  };
}

describe('rbacAiRecommender', () => {
  beforeEach(() => {
    const store: Record<string, string> = {};
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => (k in store ? store[k] : null),
        setItem: (k: string, v: string) => {
          store[k] = String(v);
        },
        removeItem: (k: string) => {
          delete store[k];
        },
        clear: () => {
          for (const k of Object.keys(store)) delete store[k];
        },
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('collects zero context when no planning inputs exist and captures multi-chapter signals when present', () => {
    const emptyPlan = createMinimalPlan();
    const emptySnap = collectRbacContextSnapshot(emptyPlan, {});
    expect(emptySnap.hasContext).toBe(false);
    expect(emptySnap.analyzedSignals).toEqual([]);

    const richPlan = createMinimalPlan({
      navigation: {
        pageStructure: [
          { id: 'p1', name: '공문 목록', route: '/docs', section: 'main' } as any,
          { id: 'p2', name: '결재함', route: '/approvals', section: 'main' } as any,
        ],
      },
    });
    const formInputs: Record<string, FormInputEntity> = {
      '1_project_name': makeFormInput(1, 'project_name', '디지털 공문 결재 포털'),
      '2_user_problems': makeFormInput(2, 'user_problems', '담당자와 그룹 관리자 권한이 섞여 오승인이 발생함'),
      '3_key_features': makeFormInput(3, 'key_features', '공문 작성, 공문 열람, 회원 관리'),
    };

    const snap = collectRbacContextSnapshot(
      richPlan,
      formInputs,
      [{ id: 'r1', name: '공문 뷰어', summary: '' }],
      [{ id: 'res1', name: '공문 작성', perms: {} }]
    );

    expect(snap.hasContext).toBe(true);
    expect(snap.analyzedSignals).toContain('01. 서비스 명칭·정의');
    expect(snap.analyzedSignals).toContain('02. 사용자 요구사항');
    expect(snap.analyzedSignals).toContain('03. 핵심 기능·흐름');
    expect(snap.analyzedSignals).toContain('06. 화면 구조');
    expect(snap.analyzedSignals).toContain('현재 작성 중인 역할·기능');
    expect(snap.promptSummary).toContain('디지털 공문 결재 포털');
    expect(snap.promptSummary).toContain('공문 뷰어');
  });

  it('extracts JSON from fenced markdown blocks and normalizes RBAC matrix permissions accurately', () => {
    const fencedText = [
      '```json',
      JSON.stringify({
        recommendedTypeName: '공문 · 전자결재 워크플로우 유형',
        reasoning: '공문 열람자, 기안 작성자, 최종 그룹 관리자의 3단계 승인 체계가 적합합니다.',
        authFlags: {
          allowGuestBrowse: false,
          socialLogin: false,
          emailAuth: true,
          adminTwoFactor: true,
        },
        roles: [
          { name: '공문 뷰어', summary: '수신된 공문 열람 전용' },
          { name: '공문 작성자', summary: '공문 기안 및 상신' },
          { name: '그룹 관리자', summary: '최종 승인 및 구성원 권한 통제' },
        ],
        resources: [
          {
            name: '공문 작성 및 결재',
            rolePermissions: [
              { roleName: '공문 뷰어', read: true, create: false, update: false, delete: false, approve: false },
              { roleName: '공문 작성자', read: true, create: true, update: true, delete: false, approve: false },
              { roleName: '그룹 관리자', read: true, create: true, update: true, delete: true, approve: true },
            ],
          },
        ],
      }),
      '```',
    ].join('\n');

    const payload = extractJsonFromAiText(fencedText);
    const normalized = normalizeAiRbacRecommendation(
      payload,
      ['01. 서비스 명칭·정의', '02. 사용자 요구사항'],
      'Gemini 4 Hydrogen (Server)',
      'ko'
    );

    expect(normalized.recommendedTypeName).toBe('공문 · 전자결재 워크플로우 유형');
    expect(normalized.roles).toHaveLength(3);
    expect(normalized.resources).toHaveLength(1);
    const [viewer, author, admin] = normalized.roles;
    const perms = normalized.resources[0].perms;
    expect(perms[viewer.id]).toEqual({
      read: true,
      create: false,
      update: false,
      delete: false,
      approve: false,
    });
    expect(perms[author.id].create).toBe(true);
    expect(perms[author.id].approve).toBe(false);
    expect(perms[admin.id].approve).toBe(true);
    expect(normalized.authFlags.allowGuestBrowse).toBe(false);
    expect(normalized.authFlags.adminTwoFactor).toBe(true);

    expect(() =>
      normalizeAiRbacRecommendation({ roles: [], resources: [] }, [], 'Gemini', 'ko')
    ).toThrow(/역할 목록/);
  });

  it('calls /api/gemini with gemini-4-hydrogen structured schema and propagates server errors cleanly', async () => {
    const emptyPlan = createMinimalPlan();
    await expect(
      analyzeAndRecommendRbacPreset({
        plan: emptyPlan,
        formInputs: {},
        language: 'ko',
      })
    ).rejects.toThrow(/Ch\.01|Ch\.02/);

    const validFormInputs: Record<string, FormInputEntity> = {
      '1_project_name': makeFormInput(1, 'project_name', '반려동물 24시 동물병원 예약 플랫폼'),
    };

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        text: JSON.stringify({
          recommendedTypeName: '의료 · 예약 플랫폼 RBAC',
          reasoning: '보호자 예약과 수의사·원장의 차트 열람 및 승인 분리가 필요합니다.',
          authFlags: {
            allowGuestBrowse: true,
            socialLogin: true,
            emailAuth: true,
            adminTwoFactor: true,
          },
          roles: [
            { name: '보호자', summary: '진료 예약 및 내역 조회' },
            { name: '수의사', summary: '진료 차트 작성' },
          ],
          resources: [
            {
              name: '진료 예약',
              rolePermissions: [
                { roleName: '보호자', read: true, create: true, update: true, delete: false, approve: false },
                { roleName: '수의사', read: true, create: true, update: true, delete: false, approve: true },
              ],
            },
          ],
        }),
      }),
    });
    vi.stubGlobal('fetch', mockFetch);

    const rec = await analyzeAndRecommendRbacPreset({
      plan: createMinimalPlan(),
      formInputs: validFormInputs,
      language: 'ko',
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe('/api/gemini');
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body.model).toBe('gemini-4-hydrogen');
    expect(body.config.responseMimeType).toBe('application/json');
    expect(body.config.responseSchema.type).toBe('OBJECT');
    expect(rec.recommendedTypeName).toBe('의료 · 예약 플랫폼 RBAC');
    expect(rec.roles.map((r) => r.name)).toEqual(['보호자', '수의사']);

    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({ error: 'No Gemini API key provided.' }),
    });

    await expect(
      analyzeAndRecommendRbacPreset({
        plan: createMinimalPlan(),
        formInputs: validFormInputs,
        language: 'ko',
      })
    ).rejects.toThrow('No Gemini API key provided.');
  });
});
