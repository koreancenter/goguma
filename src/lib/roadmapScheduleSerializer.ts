import { RaciAssignmentRow, RaciRoleCode, SitePlan, WorkstreamRaciConfig } from '../types';

export interface ParsedScheduleTask {
  category: string;
  name: string;
  startMonth: number; // 0-indexed (0 = Jan / 1월)
  endMonth: number;   // 0-indexed (11 = Dec / 12월)
  owner: string;
}

export const DEFAULT_WORKSTREAM_AREAS = [
  '기획·PM',
  'UI·UX 디자인',
  '프론트엔드',
  '백엔드·DB',
  'QA·보안·배포',
] as const;

export const RACI_STANDARD_ROLES = ['PM·기획', 'UI/UX', '프론트엔드', '백엔드·DB', 'QA·운영'] as const;

export const RACI_COMPACT_ROLES = ['기획·오너(PM)', '디자인·FE', '백엔드·인프라', 'QA·검증'] as const;

export const DEFAULT_RACI_CONFIG: WorkstreamRaciConfig = {
  roles: [...RACI_STANDARD_ROLES],
  rows: [
    {
      id: 'raci_plan',
      workstream: '기획·PM',
      taskSummary: '요구사항 정의, 스코프(P0–P2) 및 일정 통제',
      assignments: {
        'PM·기획': 'R',
        'UI/UX': 'C',
        프론트엔드: 'C',
        '백엔드·DB': 'C',
        'QA·운영': 'I',
      },
    },
    {
      id: 'raci_design',
      workstream: 'UI·UX 디자인',
      taskSummary: '디자인 토큰, 첫 화면 와이어프레임 및 접근성 점검',
      assignments: {
        'PM·기획': 'A',
        'UI/UX': 'R',
        프론트엔드: 'C',
        '백엔드·DB': 'I',
        'QA·운영': 'C',
      },
    },
    {
      id: 'raci_fe',
      workstream: '프론트엔드',
      taskSummary: '라우팅, 상태 관리, 반응형 화면 및 인터랙션 구현',
      assignments: {
        'PM·기획': 'A',
        'UI/UX': 'C',
        프론트엔드: 'R',
        '백엔드·DB': 'C',
        'QA·운영': 'I',
      },
    },
    {
      id: 'raci_be',
      workstream: '백엔드·DB',
      taskSummary: 'API 계약, 스키마, 인증·RBAC 및 데이터 영속성',
      assignments: {
        'PM·기획': 'A',
        'UI/UX': 'I',
        프론트엔드: 'C',
        '백엔드·DB': 'R',
        'QA·운영': 'C',
      },
    },
    {
      id: 'raci_qa',
      workstream: 'QA·보안·배포',
      taskSummary: 'E2E/부하 검증, 보안 감사 및 카나리 출시 게이트',
      assignments: {
        'PM·기획': 'A',
        'UI/UX': 'I',
        프론트엔드: 'C',
        '백엔드·DB': 'C',
        'QA·운영': 'R',
      },
    },
  ],
};

export const COMPACT_SOLO_RACI_CONFIG: WorkstreamRaciConfig = {
  roles: [...RACI_COMPACT_ROLES],
  rows: [
    {
      id: 'raci_c_plan',
      workstream: '기획·PM',
      taskSummary: '핵심 목표·화면 동선 확정',
      assignments: { '기획·오너(PM)': 'A', '디자인·FE': 'R', '백엔드·인프라': 'C', 'QA·검증': 'I' },
    },
    {
      id: 'raci_c_fe',
      workstream: '프론트엔드·UI',
      taskSummary: 'UI 구현 및 상태 연동',
      assignments: { '기획·오너(PM)': 'A', '디자인·FE': 'R', '백엔드·인프라': 'C', 'QA·검증': 'I' },
    },
    {
      id: 'raci_c_be',
      workstream: '백엔드·DB',
      taskSummary: '데이터 저장·권한 및 API 연결',
      assignments: { '기획·오너(PM)': 'A', '디자인·FE': 'C', '백엔드·인프라': 'R', 'QA·검증': 'C' },
    },
    {
      id: 'raci_c_qa',
      workstream: 'QA·배포',
      taskSummary: '사용자 테스트·도메인 공개',
      assignments: { '기획·오너(PM)': 'A', '디자인·FE': 'C', '백엔드·인프라': 'C', 'QA·검증': 'R' },
    },
  ],
};

const MONTHS_MAP: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
  january: 0,
  february: 1,
  march: 2,
  april: 3,
  june: 5,
  july: 6,
  august: 7,
  september: 8,
  october: 9,
  november: 10,
  december: 11,
  mei: 4,
  agu: 7,
  okt: 9,
  des: 11,
  '1월': 0,
  '2월': 1,
  '3월': 2,
  '4월': 3,
  '5월': 4,
  '6월': 5,
  '7월': 6,
  '8월': 7,
  '9월': 8,
  '10월': 9,
  '11월': 10,
  '12월': 11,
};

function parseMonthToken(raw: string): number | undefined {
  const cleaned = raw.trim().toLowerCase().replace(/^m(?=\d)/, '');
  if (MONTHS_MAP[cleaned] !== undefined) return MONTHS_MAP[cleaned];
  const numeric = parseInt(cleaned.replace(/[^\d]/g, ''), 10);
  if (!isNaN(numeric) && numeric >= 1 && numeric <= 12) {
    return numeric - 1;
  }
  return undefined;
}

/**
 * Parses roadmap schedule text (standard `Category: Task [Start - End] {Owner}`,
 * M0-M4 markdown blocks `[M0: Title] (P0 · Area) [1 - 2] {Owner}`,
 * and legacy `1주차: ..., 2주차: ...` strings) into grouped tasks for RoadmapChart.
 */
export function parseScheduleToGroupedTasks(
  scheduleText = ''
): Record<string, ParsedScheduleTask[]> {
  const tasks: ParsedScheduleTask[] = [];
  const rawLines = (scheduleText || '')
    .split(/\n|(?=\d+주차:)/)
    .map((l) => l.trim())
    .filter(Boolean);

  rawLines.forEach((line, idx) => {
    // Format 1: Standard `Category: Task Name [Start - End] {Owner}`
    const stdMatch = line.match(
      /^\s*[-•*]?\s*([^:[\]{}]+):\s*([^[{]+?)\s*\[([^\]-]+)\s*[-~]\s*([^\]]+)\](?:\s*\{([^}]*)\})?/
    );
    if (stdMatch) {
      const category = stdMatch[1].trim();
      const name = stdMatch[2].trim();
      const startMonth = parseMonthToken(stdMatch[3]);
      const endMonth = parseMonthToken(stdMatch[4]);
      const owner = stdMatch[5]?.trim() || '담당 미정';
      if (startMonth !== undefined && endMonth !== undefined) {
        tasks.push({
          category,
          name,
          startMonth: Math.min(startMonth, endMonth),
          endMonth: Math.max(startMonth, endMonth),
          owner,
        });
        return;
      }
    }

    // Format 2: Structured milestone header `[M0: Title] (P0 · Category) [1 - 2] {Owner}`
    const blockMatch = line.match(
      /^\[([^\]:]+):\s*([^\]]+)\]\s*(?:\(([^)]+)\))?.*?\[([^\]-]+)\s*[-~]\s*([^\]]+)\](?:\s*\{([^}]*)\})?/
    );
    if (blockMatch) {
      const phase = blockMatch[1].trim();
      const title = blockMatch[2].trim();
      const metaParen = blockMatch[3]?.trim() || '';
      const cleanedCategory = metaParen.replace(/^P[012](?:\s*[·|]\s*|\s+|$)/, '').trim();
      const category = cleanedCategory || '핵심 마일스톤';
      const startMonth = parseMonthToken(blockMatch[4]);
      const endMonth = parseMonthToken(blockMatch[5]);
      const owner = blockMatch[6]?.trim() || 'Eng Lead';
      if (startMonth !== undefined && endMonth !== undefined) {
        tasks.push({
          category,
          name: `${phase} · ${title}`,
          startMonth: Math.min(startMonth, endMonth),
          endMonth: Math.max(startMonth, endMonth),
          owner,
        });
        return;
      }
    }

    // Format 3: Legacy week strings (`1주차: 글로벌 레이아웃 및 인증, 2주차: ...`)
    const weekMatch = line.match(/^(\d+)주차\s*:\s*(.+)$/);
    if (weekMatch) {
      const weekNum = Math.max(1, parseInt(weekMatch[1], 10) || idx + 1);
      const taskLabel = weekMatch[2].replace(/,\s*$/, '').trim();
      const monthIdx = Math.min(11, Math.floor((weekNum - 1) / 4));
      tasks.push({
        category: `${weekNum}주차 스프린트`,
        name: taskLabel,
        startMonth: monthIdx,
        endMonth: Math.min(11, monthIdx + 1),
        owner: 'Core Team',
      });
    }
  });

  const grouped: Record<string, ParsedScheduleTask[]> = {};
  tasks.forEach((task) => {
    if (!grouped[task.category]) grouped[task.category] = [];
    grouped[task.category].push(task);
  });
  return grouped;
}

export function resolveRaciConfig(plan?: SitePlan, rawRolloutInput?: string): WorkstreamRaciConfig {
  const fromPlan = plan?.metadata?.projectOverview?.workstreamRaci;
  if (fromPlan && Array.isArray(fromPlan.roles) && fromPlan.roles.length > 0 && Array.isArray(fromPlan.rows) && fromPlan.rows.length > 0) {
    return {
      roles: fromPlan.roles,
      rows: fromPlan.rows,
    };
  }
  const fromMd = rawRolloutInput ? parseRaciMatrixFromMarkdown(rawRolloutInput) : null;
  if (fromMd) return fromMd;
  return {
    roles: [...DEFAULT_RACI_CONFIG.roles],
    rows: DEFAULT_RACI_CONFIG.rows.map((r) => ({ ...r, assignments: { ...r.assignments } })),
  };
}

export function parseRaciMatrixFromMarkdown(plainOrHtml: string): WorkstreamRaciConfig | null {
  const plain = (plainOrHtml || '').replace(/<[^>]+>/g, '\n');
  const markerIdx = plain.search(/##\s*RACI/i);
  if (markerIdx === -1) return null;

  const section = plain.slice(markerIdx);
  const tableLines = section
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('|') && l.endsWith('|'));

  if (tableLines.length < 3) return null;

  const headerCells = tableLines[0]
    .split('|')
    .slice(1, -1)
    .map((c) => c.trim());
  if (headerCells.length < 3) return null;

  const roles = headerCells.slice(2);
  const rows: RaciAssignmentRow[] = [];

  for (let i = 2; i < tableLines.length; i++) {
    const cells = tableLines[i]
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    if (cells.length < 3 || /^[-:]+$/.test(cells[0])) continue;

    const workstream = cells[0];
    const taskSummary = cells[1];
    const assignments: Record<string, RaciRoleCode> = {};

    roles.forEach((role, rIdx) => {
      const val = (cells[rIdx + 2] || '-').trim().toUpperCase();
      assignments[role] =
        val === 'R' || val === 'A' || val === 'C' || val === 'I' ? val : '-';
    });

    rows.push({
      id: `raci_hyd_${i}`,
      workstream,
      taskSummary,
      assignments,
    });
  }

  return rows.length > 0 ? { roles, rows } : null;
}

export function serializeRaciMatrixToMarkdown(config: WorkstreamRaciConfig): string {
  if (!config.roles.length || !config.rows.length) return '';
  const header = `| 영역 (Workstream) | 주요 책임 산출물 | ${config.roles.join(' | ')} |`;
  const sep = `| :--- | :--- | ${config.roles.map(() => ':---:').join(' | ')} |`;
  const rows = config.rows.map((r) => {
    const vals = config.roles.map((role) => r.assignments[role] || '-');
    return `| ${r.workstream} | ${r.taskSummary || '-'} | ${vals.join(' | ')} |`;
  });

  return [
    '## RACI 역할 분담표 (R:실행담당 · A:최종승인 · C:협의자문 · I:결과공유)',
    header,
    sep,
    ...rows,
  ].join('\n');
}

export function nextRaciCycle(current: RaciRoleCode | undefined): RaciRoleCode {
  switch (current) {
    case 'R':
      return 'A';
    case 'A':
      return 'C';
    case 'C':
      return 'I';
    case 'I':
      return '-';
    default:
      return 'R';
  }
}

export function validateRaciRow(
  row: RaciAssignmentRow,
  roles: string[]
): { hasResponsible: boolean; hasAccountable: boolean } {
  let hasResponsible = false;
  let hasAccountable = false;
  roles.forEach((role) => {
    const code = row.assignments[role];
    if (code === 'R') hasResponsible = true;
    if (code === 'A') hasAccountable = true;
  });
  return { hasResponsible, hasAccountable };
}
