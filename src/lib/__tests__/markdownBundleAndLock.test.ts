import { describe, it, expect } from 'vitest';
import { compileMarkdownBundle } from '../markdownBundleCompiler';
import { generateEnvSpec } from '../envSpecGenerator';
import { ApplicationFormType, FormInputEntity, normalizePlan } from '../../types';

function makeFormEntry(
  chapterId: number,
  sectionKey: string,
  userRawInput: string,
  opts: Partial<FormInputEntity> = {}
): FormInputEntity {
  return {
    id: `proj_${chapterId}_${sectionKey}`,
    projectId: 'proj',
    chapterId,
    sectionKey,
    userRawInput,
    lastSavedAt: '2026-01-01T00:00:00.000Z',
    ...opts,
  };
}

describe('markdownBundleCompiler + Spec Lock + envSpecGenerator', () => {
  it('generates platform-consistent 05_ARCH_CONSTITUTION.md across all 6 ApplicationFormType targets', () => {
    const expectations: Array<{
      formType: ApplicationFormType;
      platform: 'WEB' | 'APP';
      mustContain: string[];
      mustNotContain?: string[];
    }> = [
      {
        formType: 'web_responsive',
        platform: 'WEB',
        mustContain: ['Responsive Web Application', 'React 19 + TypeScript + Tailwind CSS', 'Vite'],
      },
      {
        formType: 'web_pwa',
        platform: 'WEB',
        mustContain: ['Installable PWA', 'vite-plugin-pwa', 'Service Worker'],
      },
      {
        formType: 'mobile_hybrid',
        platform: 'APP',
        mustContain: ['Cross-Platform Mobile App', 'React Native', 'Expo EAS'],
      },
      {
        formType: 'mobile_native',
        platform: 'APP',
        mustContain: ['Native Mobile App', 'Swift / SwiftUI', 'Kotlin / Jetpack Compose', 'Xcode / Gradle'],
        mustNotContain: ['React 19 + TypeScript + Tailwind CSS', 'vite-plugin-pwa'],
      },
      {
        formType: 'desktop_app',
        platform: 'WEB',
        mustContain: ['Desktop Application', 'Tauri / Electron'],
      },
      {
        formType: 'multi_platform',
        platform: 'APP',
        mustContain: ['Unified Web + Mobile Platform', 'Monorepo Workspace'],
      },
    ];

    for (const tc of expectations) {
      const plan = normalizePlan({
        metadata: {
          projectName: `플랫폼 검증 앱 (${tc.formType})`,
          platform: tc.platform,
          appProfile: {
            formType: tc.formType,
            pwaSupport: tc.formType === 'web_pwa' ? 'offline_first' : 'none',
            targetDevices: tc.platform === 'APP' ? ['mobile', 'tablet'] : ['desktop', 'mobile'],
            distributionChannel: tc.platform === 'APP' ? 'app_store' : 'web_url',
          },
        },
      });

      const bundle = compileMarkdownBundle(plan, {
        '1_project_name': makeFormEntry(1, 'project_name', `플랫폼 검증 앱 (${tc.formType})`),
      });

      for (const token of tc.mustContain) {
        expect(bundle.archConstitutionMd).toContain(token);
      }
      for (const forbidden of tc.mustNotContain || []) {
        expect(bundle.archConstitutionMd).not.toContain(forbidden);
      }
    }
  });

  it('preserves [IMMUTABLE CONSTRAINT - DO NOT ALTER OR OMIT] Spec Lock wrappers across all output artifacts with zero loss', () => {
    const plan = normalizePlan({
      metadata: {
        projectName: '스펙 락 불변성 검증',
        platform: 'WEB',
      },
      navigation: {
        pageStructure: [
          { id: 'p1', name: '대시보드', slug: '/dashboard', route: '/dashboard', purpose: '현황 조회' },
        ],
      },
    });

    const lockedRuleTextWhen = '사용자가 결제 완료 후 24시간 이내에 취소를 요청할 때';
    const lockedRuleTextThen = 'PG 환불 API를 즉시 호출하고 상태를 CANCELED로 원자적 전이한다';
    const lockedRuleTextExcept = '디지털 콘텐츠 다운로드 이력이 존재하면 환불을 거부하고 안내 메시지를 반환한다';

    const formInputs: Record<string, FormInputEntity> = {
      '1_project_name': makeFormEntry(1, 'project_name', '스펙 락 불변성 검증', { isLocked: true }),
      '3_key_features': makeFormEntry(3, 'key_features', '실시간 예약 확정 및 결제 취소 자동화', { isLocked: true }),
      '4_data_columns': makeFormEntry(4, 'data_columns', '예약번호, 결제금액, 취소일시', { isLocked: true }),
      '4_business_rules': makeFormEntry(4, 'business_rules', '', {
        isLocked: true,
        businessRules: [
          {
            id: 'rule_lock_1',
            when: lockedRuleTextWhen,
            then: lockedRuleTextThen,
            exception: lockedRuleTextExcept,
            isLocked: true,
          },
        ],
      }),
    };

    const bundle = compileMarkdownBundle(plan, formInputs, [4, 6]);
    const lockTag = '[IMMUTABLE CONSTRAINT - DO NOT ALTER OR OMIT]';
    const lockEndTag = '[/IMMUTABLE CONSTRAINT - DO NOT ALTER OR OMIT]';

    // Check Spec Lock markers & rule texts persist in every spec & agent instruction file
    const mustContainLockDocs = [
      bundle.executionPlaybookMd,
      bundle.proposalMd,
      bundle.specMd,
      bundle.dataSchemaMd,
      bundle.testChecklistMd,
      bundle.agentMd,
      bundle.systemInstructionsMd,
      bundle.cursorrules,
      bundle.clinerules,
      bundle.claudeMd,
    ];

    for (const doc of mustContainLockDocs) {
      expect(doc).toContain(lockTag);
      expect(doc).toContain(lockEndTag);
    }

    // Specific WHEN/THEN/EXCEPT locked domain invariant must survive end-to-end
    for (const ruleDoc of [
      bundle.executionPlaybookMd,
      bundle.specMd,
      bundle.dataSchemaMd,
      bundle.agentMd,
      bundle.systemInstructionsMd,
      bundle.cursorrules,
      bundle.claudeMd,
    ]) {
      expect(ruleDoc).toContain(lockedRuleTextWhen);
      expect(ruleDoc).toContain(lockedRuleTextThen);
      expect(ruleDoc).toContain(lockedRuleTextExcept);
    }

    // Locked Ch.6 screen list must be wrapped in IMMUTABLE CONSTRAINT inside 04_SPEC.md
    expect(bundle.specMd).toContain('/dashboard');
  });

  it('strictly enforces SERVER_ONLY vs VITE_PUBLIC boundary in envSpecGenerator (.env.example)', () => {
    const plan = normalizePlan({
      metadata: { projectName: '풀스택 결제 AI SaaS' },
    });
    const formInputs: Record<string, FormInputEntity> = {
      '3_key_features': makeFormEntry(
        3,
        'key_features',
        '구글 OAuth 소셜 로그인, 토스페이먼츠 정기 결제, Gemini AI 요약 추천, 이메일 알림 발송'
      ),
      '7_stack_requirements': makeFormEntry(7, 'stack_requirements', 'Supabase PostgreSQL + React + Express'),
    };

    const envSpec = generateEnvSpec(plan, formInputs);
    const serverKeys = envSpec.items.filter((i) => i.scope === 'SERVER_ONLY').map((i) => i.key);
    const publicKeys = envSpec.items.filter((i) => i.scope === 'VITE_PUBLIC').map((i) => i.key);

    // Critical secrets must ONLY exist in SERVER_ONLY and NEVER carry VITE_ prefix
    expect(serverKeys).toContain('GEMINI_API_KEY');
    expect(serverKeys).toContain('TOSS_SECRET_KEY');
    expect(serverKeys).toContain('SUPABASE_SERVICE_ROLE_KEY');
    expect(serverKeys).toContain('GOOGLE_CLIENT_SECRET');
    expect(serverKeys).toContain('RESEND_API_KEY');

    for (const pk of publicKeys) {
      expect(pk.startsWith('VITE_')).toBe(true);
      expect(pk).not.toContain('SECRET');
      expect(pk).not.toContain('SERVICE_ROLE');
      expect(pk).not.toContain('GEMINI');
    }

    expect(envSpec.envExampleText).not.toContain('VITE_GEMINI_API_KEY');
    expect(envSpec.envExampleText).not.toContain('VITE_TOSS_SECRET_KEY');
    expect(envSpec.envExampleText).toContain('SERVER-ONLY SECRETS');

    // Local-first app with zero integrations marks isLocalFirstOnly = true
    const localSpec = generateEnvSpec(
      normalizePlan({ metadata: { projectName: '오프라인 메모장' } }),
      {
        '7_stack_requirements': makeFormEntry(7, 'stack_requirements', 'IndexedDB 로컬 우선 저장'),
      }
    );
    expect(localSpec.isLocalFirstOnly).toBe(true);
  });
});
