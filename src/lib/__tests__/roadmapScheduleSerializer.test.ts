import { describe, it, expect } from 'vitest';
import {
  COMPACT_SOLO_RACI_CONFIG,
  DEFAULT_RACI_CONFIG,
  nextRaciCycle,
  parseRaciMatrixFromMarkdown,
  parseScheduleToGroupedTasks,
  resolveRaciConfig,
  serializeRaciMatrixToMarkdown,
  validateRaciRow,
} from '../roadmapScheduleSerializer';
import { STANDARD_PRD_TEMPLATES } from '../standardTemplates';
import { INITIAL_SITE_PLAN } from '../initialPlan';
import { compileMarkdownBundle } from '../markdownBundleCompiler';
import { normalizePlan } from '../../types';

describe('roadmapScheduleSerializer — Workstream Schedule & RACI Matrix', () => {
  it('parses standard workstream lines, M0-M4 blocks, and legacy weekly strings cleanly', () => {
    const standard = [
      '기획·PM: 요구사항 확정 [1 - 2] {PM Lead}',
      '프론트엔드: UI 구현 [3월 - 6월] {FE Lead}',
      '[M3: Canary Launch] (P0 · QA·보안·배포) [7 - 9] {SRE}',
      '1주차: 글로벌 레이아웃, 2주차: 핵심 인증 및 DB 연동',
    ].join('\n');

    const grouped = parseScheduleToGroupedTasks(standard);
    expect(grouped['기획·PM']?.[0]).toMatchObject({
      name: '요구사항 확정',
      startMonth: 0,
      endMonth: 1,
      owner: 'PM Lead',
    });
    expect(grouped['프론트엔드']?.[0]).toMatchObject({
      startMonth: 2,
      endMonth: 5,
    });
    expect(grouped['QA·보안·배포']?.[0]).toMatchObject({
      name: 'M3 · Canary Launch',
      startMonth: 6,
      endMonth: 8,
      owner: 'SRE',
    });
    expect(grouped['1주차 스프린트']?.[0].name).toBe('글로벌 레이아웃');
    expect(grouped['2주차 스프린트']?.[0].name).toBe('핵심 인증 및 DB 연동');
  });

  it('parses all standardTemplates schedules into 5 workstreams', () => {
    expect(STANDARD_PRD_TEMPLATES.length).toBeGreaterThanOrEqual(4);
    for (const tpl of STANDARD_PRD_TEMPLATES) {
      const grouped = parseScheduleToGroupedTasks(tpl.plan.metadata?.projectOverview?.schedule || '');
      expect(Object.keys(grouped).length).toBeGreaterThanOrEqual(5);
    }
  });

  it('round-trips RACI matrix markdown serialization/parsing and validates row ownership', () => {
    const md = serializeRaciMatrixToMarkdown(COMPACT_SOLO_RACI_CONFIG);
    expect(md).toContain('## RACI 역할 분담표');
    const parsed = parseRaciMatrixFromMarkdown(md);
    expect(parsed).not.toBeNull();
    expect(parsed?.roles).toEqual(COMPACT_SOLO_RACI_CONFIG.roles);
    expect(parsed?.rows.length).toBe(COMPACT_SOLO_RACI_CONFIG.rows.length);

    expect(nextRaciCycle('R')).toBe('A');
    expect(nextRaciCycle('-')).toBe('R');

    const validCheck = validateRaciRow(DEFAULT_RACI_CONFIG.rows[0], DEFAULT_RACI_CONFIG.roles);
    expect(validCheck.hasResponsible).toBe(true);

    const missingR = validateRaciRow(
      {
        id: 'test',
        workstream: '디자인',
        taskSummary: '시안',
        assignments: { 'PM·기획': 'A', 'UI/UX': 'I' },
      },
      ['PM·기획', 'UI/UX']
    );
    expect(missingR.hasResponsible).toBe(false);
    expect(missingR.hasAccountable).toBe(true);
  });

  it('compiles workstream schedule and RACI matrix into docs/02_roadmap.md without duplication and respects Spec Lock', () => {
    const plan = normalizePlan({
      ...INITIAL_SITE_PLAN,
      metadata: {
        ...INITIAL_SITE_PLAN.metadata,
        projectOverview: {
          ...INITIAL_SITE_PLAN.metadata.projectOverview,
          schedule: '기획·PM: 스펙 확정 [1 - 2] {PM}\n프론트엔드: 화면 개발 [3 - 5] {FE}',
          workstreamRaci: DEFAULT_RACI_CONFIG,
        },
      },
    });

    const unlockedBundle = compileMarkdownBundle(plan, {});
    expect(unlockedBundle.roadmapMd).toContain('영역별 개발 일정표 (Workstream Gantt Summary)');
    expect(unlockedBundle.roadmapMd).toContain('**기획·PM**: 스펙 확정 (`1월 – 2월`, 담당: PM)');
    expect(unlockedBundle.roadmapMd).toContain('## RACI 역할 분담표');

    // When 8_rollout_readiness already embeds RACI, avoid emitting a duplicate ## RACI table
    const raciMd = serializeRaciMatrixToMarkdown(resolveRaciConfig(plan));
    const bundleWithEmbeddedRaci = compileMarkdownBundle(
      plan,
      {
        '8_rollout_readiness': {
          id: 'proj_8_rollout_readiness',
          projectId: 'proj',
          chapterId: 8,
          sectionKey: 'rollout_readiness',
          userRawInput: `## Scope Tiering\n- P0: Core\n\n${raciMd}`,
          businessRules: [],
          isLocked: true,
          lastSavedAt: '2026-11-30T00:00:00.000Z',
        },
      },
      [8]
    );
    const raciHeadingMatches = bundleWithEmbeddedRaci.roadmapMd.match(/##\s*RACI/gi) || [];
    expect(raciHeadingMatches.length).toBe(1);
    expect(bundleWithEmbeddedRaci.roadmapMd).toContain('[IMMUTABLE CONSTRAINT');
  });
});
