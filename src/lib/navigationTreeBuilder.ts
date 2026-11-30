import { NavigationConfig } from '../types';

export type RawNavPage = NavigationConfig['pageStructure'][number];
export type NavNodeKind = 'page' | 'modal' | 'drawer';

export interface ResolvedNavPage {
  id: string;
  name: string;
  slug: string;
  nodeType: NavNodeKind;
  depth: number;
  parentId?: string;
  inMenu: boolean;
  script: string;
  raw: RawNavPage;
}

export interface NavigationTreeNode extends ResolvedNavPage {
  children: NavigationTreeNode[];
}

export interface MainMenuPreviewItem {
  id: string;
  label: string;
  slug: string;
  nodeType: NavNodeKind;
  childCount: number;
}

/**
 * Normalizes any raw slug / route into a clean leading-slash path (e.g. "bookings/new" -> "/bookings/new").
 */
export function normalizeNavSlug(rawSlug?: string, fallbackRoute?: string, index = 0): string {
  const candidate = (rawSlug || fallbackRoute || '').trim();
  if (!candidate) {
    return index === 0 ? '/' : `/screen-${index + 1}`;
  }
  const withSlash = candidate.startsWith('/') ? candidate : `/${candidate}`;
  const collapsed = withSlash.replace(/\/{2,}/g, '/');
  if (collapsed.length > 1 && collapsed.endsWith('/')) {
    return collapsed.slice(0, -1);
  }
  return collapsed;
}

export function inferNodeType(item: RawNavPage, normalizedSlug: string): NavNodeKind {
  if (item.nodeType === 'page' || item.nodeType === 'modal' || item.nodeType === 'drawer') {
    return item.nodeType;
  }
  const lowerSlug = normalizedSlug.toLowerCase();
  const lowerName = (item.name || '').toLowerCase();
  if (lowerSlug.includes('modal') || lowerName.includes('모달') || lowerName.includes('modal')) {
    return 'modal';
  }
  if (lowerSlug.includes('detail') || lowerName.includes('드로어') || lowerName.includes('상세') || lowerName.includes('drawer')) {
    return 'drawer';
  }
  return 'page';
}

/**
 * Resolves raw pageStructure + menus into normalized records with inferred parent branches & menu flags.
 */
export function resolveNavigationPages(
  pageStructure: RawNavPage[] = [],
  menus: string[] = []
): ResolvedNavPage[] {
  const menuSet = new Set(menus.map((m) => m.trim()).filter(Boolean));
  const hasExplicitMenus = menuSet.size > 0;

  const baseList: ResolvedNavPage[] = pageStructure.map((raw, idx) => {
    const slug = normalizeNavSlug(raw.route && raw.route.startsWith('/') ? raw.route : raw.slug, raw.route, idx);
    const nodeType = inferNodeType(raw, slug);
    const id = raw.id || `p_${idx + 1}`;
    const depth =
      typeof raw.depth === 'number'
        ? Math.max(0, Math.min(3, raw.depth))
        : nodeType === 'page'
        ? slug === '/'
          ? 0
          : slug.split('/').filter(Boolean).length > 1
          ? 2
          : 1
        : 2;

    const inMenu =
      typeof raw.inMenu === 'boolean'
        ? raw.inMenu
        : hasExplicitMenus
        ? menuSet.has(raw.name)
        : nodeType === 'page' && depth <= 1;

    return {
      id,
      name: raw.name || `화면 ${idx + 1}`,
      slug,
      nodeType,
      depth,
      parentId: raw.parentId && raw.parentId !== id ? raw.parentId : undefined,
      inMenu,
      script: raw.script || raw.purpose || '주요 기능 화면',
      raw,
    };
  });

  // Resolve parentId via: 1) explicit parentId -> 2) URL prefix match -> 3) depth > 1 fallback to nearest preceding page
  const byId = new Map(baseList.map((p) => [p.id, p]));
  const bySlug = new Map<string, ResolvedNavPage>();
  baseList.forEach((p) => {
    if (!bySlug.has(p.slug)) bySlug.set(p.slug, p);
  });

  return baseList.map((item, idx) => {
    // 1. Valid explicit parentId (guard against direct self-parent)
    if (item.parentId && byId.has(item.parentId) && item.parentId !== item.id) {
      return item;
    }

    // 2. URL segment parent inference (e.g. /orders/new -> /orders, /orders/:id/edit -> /orders/:id -> /orders)
    const segments = item.slug.split('/').filter(Boolean);
    if (segments.length >= 2) {
      for (let len = segments.length - 1; len >= 1; len--) {
        const prefix = `/${segments.slice(0, len).join('/')}`;
        const prefixMatch = bySlug.get(prefix);
        if (prefixMatch && prefixMatch.id !== item.id) {
          return {
            ...item,
            parentId: prefixMatch.id,
            depth: Math.max(prefixMatch.depth + 1, item.depth),
          };
        }
      }
    }

    // 3. Nested depth / modal / drawer fallback: attach to nearest preceding top-level page (or root '/')
    if (item.depth > 1 || item.nodeType !== 'page') {
      for (let j = idx - 1; j >= 0; j--) {
        const cand = baseList[j];
        if (cand.nodeType === 'page' && cand.depth <= 1 && cand.id !== item.id) {
          return {
            ...item,
            parentId: cand.id,
            depth: Math.max(cand.depth + 1, 2),
          };
        }
      }
      const rootPage = baseList.find((p) => p.slug === '/' && p.id !== item.id);
      if (rootPage) {
        return {
          ...item,
          parentId: rootPage.id,
          depth: Math.max(rootPage.depth + 1, 2),
        };
      }
    }

    return {
      ...item,
      parentId: undefined,
    };
  });
}

/**
 * Builds a cycle-safe hierarchical branching tree from pageStructure + menus.
 */
export function buildNavigationBranchTree(
  pageStructure: RawNavPage[] = [],
  menus: string[] = []
): NavigationTreeNode[] {
  const resolved = resolveNavigationPages(pageStructure, menus);
  const nodeMap = new Map<string, NavigationTreeNode>();
  resolved.forEach((item) => {
    nodeMap.set(item.id, { ...item, children: [] });
  });

  const roots: NavigationTreeNode[] = [];

  const createsCycle = (childId: string, parentId: string): boolean => {
    let cursor: string | undefined = parentId;
    const visited = new Set<string>([childId]);
    while (cursor) {
      if (visited.has(cursor)) return true;
      visited.add(cursor);
      cursor = nodeMap.get(cursor)?.parentId;
    }
    return false;
  };

  resolved.forEach((item) => {
    const node = nodeMap.get(item.id)!;
    if (item.parentId && nodeMap.has(item.parentId) && !createsCycle(item.id, item.parentId)) {
      nodeMap.get(item.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  });

  // Recompute visual tree depth cleanly from root positions
  const assignDepth = (nodes: NavigationTreeNode[], level: number) => {
    nodes.forEach((n) => {
      n.depth = level;
      assignDepth(n.children, level + 1);
    });
  };
  assignDepth(roots, 1);

  return roots;
}

/**
 * Resolves ordered Main Menu preview items along with their target slug & child branch count.
 */
export function resolveMainMenuItems(
  pageStructure: RawNavPage[] = [],
  menus: string[] = []
): MainMenuPreviewItem[] {
  const resolved = resolveNavigationPages(pageStructure, menus);
  const childCountByParent = new Map<string, number>();
  resolved.forEach((item) => {
    if (item.parentId) {
      childCountByParent.set(item.parentId, (childCountByParent.get(item.parentId) || 0) + 1);
    }
  });

  const byName = new Map<string, ResolvedNavPage>();
  resolved.forEach((p) => {
    if (!byName.has(p.name)) byName.set(p.name, p);
  });

  const ordered: MainMenuPreviewItem[] = [];
  const seen = new Set<string>();

  // Respect explicit plan.navigation.menus ordering first
  menus.forEach((label) => {
    const clean = label.trim();
    if (!clean || seen.has(clean)) return;
    const matched = byName.get(clean);
    if (matched) {
      if (matched.raw.inMenu === false) return;
      seen.add(clean);
      ordered.push({
        id: matched.id,
        label: matched.name,
        slug: matched.slug,
        nodeType: matched.nodeType,
        childCount: childCountByParent.get(matched.id) || 0,
      });
    } else {
      seen.add(clean);
      ordered.push({
        id: `menu_${clean}`,
        label: clean,
        slug: `/${clean.toLowerCase().replace(/\s+/g, '-')}`,
        nodeType: 'page',
        childCount: 0,
      });
    }
  });

  // Append any remaining pages explicitly flagged inMenu (or default top-level pages if menus is empty)
  resolved.forEach((p) => {
    if (p.inMenu && !seen.has(p.name)) {
      seen.add(p.name);
      ordered.push({
        id: p.id,
        label: p.name,
        slug: p.slug,
        nodeType: p.nodeType,
        childCount: childCountByParent.get(p.id) || 0,
      });
    }
  });

  return ordered;
}
