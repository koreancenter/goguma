import { describe, it, expect } from 'vitest';
import {
  formatBenchmarkMarkdownSummary,
  isSafeExternalHttpUrl,
  normalizeBenchmarkUrl,
} from '../benchmarkAnalyzer';
import { compileMarkdownBundle } from '../markdownBundleCompiler';
import { BenchmarkSpecData, FormInputEntity, normalizePlan } from '../../types';

describe('benchmarkAnalyzer URL validation & Markdown formatting', () => {
  it('normalizes valid URLs and rejects unsafe schemes or malformed inputs', () => {
    expect(normalizeBenchmarkUrl('linear.app')).toBe('https://linear.app/');
    expect(normalizeBenchmarkUrl('https://calendly.com/team')).toBe('https://calendly.com/team');
    expect(normalizeBenchmarkUrl('http://example.com/pricing')).toBe('http://example.com/pricing');

    expect(() => normalizeBenchmarkUrl('')).toThrow();
    expect(() => normalizeBenchmarkUrl('   ')).toThrow();
    expect(() => normalizeBenchmarkUrl('javascript:alert(1)')).toThrow();
    expect(() => normalizeBenchmarkUrl('data:text/html,<script>alert(1)</script>')).toThrow();
    expect(() => normalizeBenchmarkUrl('vbscript:msgbox(1)')).toThrow();
    expect(() => normalizeBenchmarkUrl('file:///etc/passwd')).toThrow();
    expect(() => normalizeBenchmarkUrl('https://')).toThrow();
  });

  it('validates external HTTP/HTTPS links safely', () => {
    expect(isSafeExternalHttpUrl('https://linear.app')).toBe(true);
    expect(isSafeExternalHttpUrl('http://example.org/docs')).toBe(true);
    expect(isSafeExternalHttpUrl('javascript:void(0)')).toBe(false);
    expect(isSafeExternalHttpUrl('data:text/plain,hi')).toBe(false);
    expect(isSafeExternalHttpUrl('ftp://files.example.com')).toBe(false);
    expect(isSafeExternalHttpUrl('')).toBe(false);
    expect(isSafeExternalHttpUrl(undefined)).toBe(false);
  });

  it('formats benchmark analyses, comparable app recommendations, and clean adoptedItems without leaking internal keys', () => {
    const data: BenchmarkSpecData = {
      primaryUrl: 'https://linear.app/',
      analyses: [
        {
          id: 'bench_1',
          url: 'https://linear.app/',
          siteName: 'Linear',
          summary: '초고속 키보드 중심 이슈 트래킹 및 스프린트 워크플로우 플랫폼.',
          targetAudience: '제품 엔지니어링 팀 및 PM',
          coreFeatures: ['Cmd+K 커맨드 팔레트', '이슈 상태 자동 전이'],
          uxHighlights: ['밀리초 단위 즉시 전환 UI'],
          weaknessesAndGaps: ['비개발 직군 온보딩 진입 장벽'],
          differentiationPoints: ['한국어 자연어 기반 1분 기획 인터뷰 자동 생성'],
          suggestedDataFields: ['workspace_id', 'issue_status'],
          suggestedScreens: [{ name: '이슈 보드', route: '/board', purpose: '칸반 현황 조회' }],
          analyzedAt: '2026-11-30T00:00:00.000Z',
        },
      ],
      recommendations: [
        {
          id: 'rec_1',
          name: 'Plane',
          url: 'https://plane.so/',
          category: '오픈소스 PM',
          whyRelevant: '유연한 모듈형 프로젝트 관리 비교 대상',
          strengths: ['셀프 호스팅 지원'],
          gapsToExploit: ['비개발자 친화적 템플릿 부족'],
          adoptableFeatures: ['실시간 필터 뷰 저장'],
        },
      ],
      adoptedItems: ['[Ch.3 기능] Cmd+K 커맨드 팔레트'],
      adoptedKeys: ['feat_bench_1_0'],
    };

    const md = formatBenchmarkMarkdownSummary(data);
    expect(md).toContain('### 1. 직접 분석한 벤치마크 서비스');
    expect(md).toContain('Linear (https://linear.app/)');
    expect(md).toContain('### 2. AI 추천 비교 웹/앱 리서치');
    expect(md).toContain('Plane');
    expect(md).toContain('### 3. 사양서 고도화 반영 항목');
    expect(md).toContain('[Ch.3 기능] Cmd+K 커맨드 팔레트');
    // Internal UI badge keys must NEVER appear in compiled markdown
    expect(md).not.toContain('feat_bench_1_0');
  });

  it('compiles benchmark & comparable insights into docs/01_proposal.md and respects Chapter 1 Spec Lock', () => {
    const plan = normalizePlan({
      metadata: {
        projectName: '예약 SaaS 고도화',
        projectOverview: {
          benchmarkUrl: 'https://calendly.com/',
          benchmarkData: {
            primaryUrl: 'https://calendly.com/',
            analyses: [
              {
                id: 'bench_cal',
                url: 'https://calendly.com/',
                siteName: 'Calendly',
                summary: '링크 공유 기반 1:1/팀 일정 자동 조율 SaaS',
                targetAudience: '세일즈 팀 및 컨설턴트',
                coreFeatures: ['캘린더 양방향 충돌 방지'],
                uxHighlights: ['3클릭 예약 확정 플로우'],
                weaknessesAndGaps: ['국내 카카오 알림톡 기본 연동 부재'],
                differentiationPoints: ['예약 확정 즉시 카카오 알림톡·토스 선결제 연동'],
                suggestedDataFields: ['booking_token', 'deposit_amount'],
                suggestedScreens: [{ name: '예약 링크', route: '/book', purpose: '시간 선택 및 결제' }],
                analyzedAt: '2026-11-30T00:00:00.000Z',
              },
            ],
            recommendations: [],
            adoptedItems: ['[Ch.1 차별화] 예약 확정 즉시 카카오 알림톡·토스 선결제 연동'],
            adoptedKeys: ['diff_bench_cal_0'],
          },
        },
      },
    });

    const formInputs: Record<string, FormInputEntity> = {
      '1_benchmark_reference': {
        id: 'p_1_benchmark_reference',
        projectId: 'p',
        chapterId: 1,
        sectionKey: 'benchmark_reference',
        userRawInput: formatBenchmarkMarkdownSummary(plan.metadata.projectOverview.benchmarkData),
        isLocked: true,
        lastSavedAt: '2026-11-30T00:00:00.000Z',
      },
    };

    const bundle = compileMarkdownBundle(plan, formInputs, [1]);
    expect(bundle.proposalMd).toContain('## 4. 벤치마크 & 비교 서비스 차별화 전략');
    expect(bundle.proposalMd).toContain('Calendly');
    expect(bundle.proposalMd).toContain('카카오 알림톡');
    expect(bundle.proposalMd).toContain('[IMMUTABLE CONSTRAINT - DO NOT ALTER OR OMIT]');
    expect(bundle.proposalMd).toContain('[/IMMUTABLE CONSTRAINT - DO NOT ALTER OR OMIT]');
    expect(bundle.proposalMd).not.toContain('diff_bench_cal_0');
  });
});
