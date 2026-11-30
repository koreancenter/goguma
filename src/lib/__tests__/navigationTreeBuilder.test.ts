import { describe, it, expect } from 'vitest';
import {
  buildNavigationBranchTree,
  normalizeNavSlug,
  resolveMainMenuItems,
} from '../navigationTreeBuilder';
import { compileMarkdownBundle } from '../markdownBundleCompiler';
import { INITIAL_SITE_PLAN } from '../initialPlan';
import { normalizePlan } from '../../types';

describe('navigationTreeBuilder — Live Main Menu & Page Node Branching', () => {
  it('infers parent branches from nested URL slugs and explicit parentId safely', () => {
    const pages = [
      { id: 'home', name: '홈', slug: '/', nodeType: 'page' as const, inMenu: true },
      { id: 'bookings', name: '예약 관리', slug: 'bookings', nodeType: 'page' as const, inMenu: true },
      { id: 'booking_new', name: '신규 예약', slug: 'bookings/new', nodeType: 'modal' as const, inMenu: false },
      { id: 'booking_detail', name: '예약 상세', slug: '/bookings/detail', nodeType: 'drawer' as const, inMenu: false },
      { id: 'settings', name: '설정', slug: '/settings', nodeType: 'page' as const, inMenu: true },
    ];

    expect(normalizeNavSlug('bookings/new')).toBe('/bookings/new');

    const tree = buildNavigationBranchTree(pages, ['예약 관리', '홈', '설정']);
    expect(tree).toHaveLength(3);

    const bookingsNode = tree.find((n) => n.id === 'bookings');
    expect(bookingsNode?.slug).toBe('/bookings');
    expect(bookingsNode?.children.map((c) => c.id)).toEqual(['booking_new', 'booking_detail']);
    expect(bookingsNode?.children[0].depth).toBe(2);

    const liveMenu = resolveMainMenuItems(pages, ['예약 관리', '홈', '설정']);
    expect(liveMenu.map((m) => `${m.label}:${m.slug}:${m.childCount}`)).toEqual([
      '예약 관리:/bookings:2',
      '홈:/:0',
      '설정:/settings:0',
    ]);
  });

  it('guards against circular parentId references cleanly', () => {
    const cyclicPages = [
      { id: 'a', name: 'A 페이지', slug: '/a', parentId: 'b', nodeType: 'page' as const },
      { id: 'b', name: 'B 페이지', slug: '/b', parentId: 'a', nodeType: 'page' as const },
    ];
    const tree = buildNavigationBranchTree(cyclicPages);
    expect(tree.length).toBeGreaterThanOrEqual(1);
  });

  it('persists navigation nodeType/parentId/inMenu through normalizePlan and compiles Main Menu into 04_SPEC.md', () => {
    const plan = normalizePlan({
      ...INITIAL_SITE_PLAN,
      navigation: {
        pageStructure: [
          { id: 'p1', name: '코스 목록', slug: '/courses', nodeType: 'page', inMenu: true, script: '코스 조회' },
          { id: 'p2', name: '수강 신청 모달', slug: '/courses/enroll', parentId: 'p1', nodeType: 'modal', inMenu: false, script: '결제 신청' },
        ],
        menus: ['코스 목록'],
      },
    });

    expect(plan.navigation.pageStructure[1].parentId).toBe('p1');
    expect(plan.navigation.pageStructure[1].nodeType).toBe('modal');
    expect(plan.navigation.pageStructure[1].inMenu).toBe(false);

    const bundle = compileMarkdownBundle(plan, {});
    expect(bundle.specMd).toContain('메인 메뉴(Main Menu)');
    expect(bundle.specMd).toContain('코스 목록(`/courses`)');
    expect(bundle.specMd).toContain('[MODAL] 수강 신청 모달');
    expect(bundle.specMd).toContain('↳ 코스 목록');
  });
});
