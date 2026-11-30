import { describe, it, expect } from 'vitest';
import { normalizePlan } from '../../types';
import { compileMarkdownBundle } from '../markdownBundleCompiler';
import { computePrototypeSpecSignature } from '../domainPrototypeGenerator';
import {
  formatScreenWireframeMarkdown,
  hasCustomScreenDesign,
  resolveLandingWireframeConfig,
  resolveMobileWelcomeConfig,
  syncLandingToLegacyFields,
} from '../screenWireframeSerializer';

describe('screenWireframeSerializer — Landing Page & Mobile Welcome Screen revival', () => {
  it('hydrates legacy sectionTitles/sectionColumns/sectionContentTypes and Firestore-packed { columns } rows', () => {
    const normalized = normalizePlan({
      metadata: { projectName: '반찬 정기구독 서비스' },
      design: {
        sectionTitles: ['주간 메뉴', '구독 요금제'],
        sectionColumns: [3, 2],
        sectionContentTypes: [{ columns: ['image', 'text', 'image'] }, ['text', 'text']],
      },
    });

    expect(normalized.design.sectionContentTypes[0]).toEqual(['image', 'text', 'image']);
    expect(hasCustomScreenDesign(normalized.design)).toBe(true);

    const landing = resolveLandingWireframeConfig(normalized.design, normalized.metadata.projectName);
    expect(landing.sections).toHaveLength(2);
    expect(landing.sections[0].title).toBe('주간 메뉴');
    expect(landing.sections[0].columns).toBe(3);
    expect(landing.sections[0].slots).toEqual(['image', 'text', 'image']);

    const synced = syncLandingToLegacyFields(landing);
    expect(synced.sectionTitles).toEqual(['주간 메뉴', '구독 요금제']);
    expect(synced.sectionColumns).toEqual([3, 2]);
  });

  it('resolves mobile welcome screen widgets, grid columns, and bottom tabs cleanly', () => {
    const plan = normalizePlan({
      metadata: { projectName: '습관 트래커 앱', platform: 'APP' },
      design: {
        mobileConfig: {
          welcomeHeadline: '오늘의 루틴 3건 남았어요',
          welcomeSubtext: '연속 12일 달성 중',
          primaryActionLabel: '오늘 체크인',
          widgetCount: 3,
          columns: 2,
          rows: 2,
          showNotifications: true,
          showUserProfile: true,
          bottomNav: true,
          showMenuDrawer: false,
          widgetNames: ['달성률 요약', '연속 기록', '오늘 할 일'],
          widgetTypes: ['chart', 'kpi', 'feed'],
          bottomTabItems: [
            { label: '투데이', icon: 'home' },
            { label: '캘린더', icon: 'calendar' },
            { label: '내 정보', icon: 'user' },
          ],
        },
      },
    });

    expect(hasCustomScreenDesign(plan.design)).toBe(true);
    const mobile = resolveMobileWelcomeConfig(plan.design, plan.metadata.projectName);
    expect(mobile.welcomeHeadline).toBe('오늘의 루틴 3건 남았어요');
    expect(mobile.widgetCount).toBe(3);
    expect(mobile.widgetNames).toEqual(['달성률 요약', '연속 기록', '오늘 할 일']);
    expect(mobile.bottomTabItems).toHaveLength(3);
    expect(mobile.bottomTabItems[1].label).toBe('캘린더');

    const md = formatScreenWireframeMarkdown(plan);
    expect(md).toContain('오늘의 루틴 3건 남았어요');
    expect(md).toContain('달성률 요약[chart]');
    expect(md).toContain('캘린더(calendar)');
  });

  it('compiles screen wireframe specs into 03_DESIGN.md & 04_SPEC.md with Spec Lock and updates prototype signature', () => {
    const basePlan = normalizePlan({
      metadata: { projectName: '스마트 스터디룸 예약', platform: 'WEB' },
    });

    const sigBefore = computePrototypeSpecSignature(basePlan);

    const designedPlan = normalizePlan({
      ...basePlan,
      design: {
        ...basePlan.design,
        ...syncLandingToLegacyFields({
          heroHeadline: '내 주변 스터디룸 즉시 예약',
          heroSubheadline: '실시간 좌석 현황 확인 및 QR 체크인',
          primaryCtaLabel: '빈 좌석 찾기',
          heroStyle: 'split',
          sections: [
            {
              id: 's1',
              title: '지점별 좌석 현황',
              role: 'metrics',
              columns: 3,
              slots: ['metrics', 'image', 'cta'],
            },
          ],
        }),
      },
    });

    const sigAfter = computePrototypeSpecSignature(designedPlan);
    expect(sigAfter).not.toBe(sigBefore);

    const bundle = compileMarkdownBundle(designedPlan, undefined, [6]);
    expect(bundle.designMd).toContain('## 6. 첫 화면(랜딩 · 모바일 웰컴) 와이어프레임 설계');
    expect(bundle.designMd).toContain('내 주변 스터디룸 즉시 예약');
    expect(bundle.designMd).toContain('지점별 좌석 현황');
    expect(bundle.specMd).toContain('내 주변 스터디룸 즉시 예약');
    expect(bundle.specMd).toContain('[IMMUTABLE CONSTRAINT - DO NOT ALTER OR OMIT]');
    expect(bundle.specMd).toContain('[/IMMUTABLE CONSTRAINT - DO NOT ALTER OR OMIT]');
  });
});
