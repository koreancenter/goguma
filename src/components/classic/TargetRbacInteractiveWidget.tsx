import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Plus,
  Trash2,
  Shield,
  Users,
  Check,
  KeyRound,
  Lock,
  Eye,
  PlusCircle,
  Pencil,
  CheckCircle2,
  Circle,
  ShoppingBag,
  Building2,
  MessageSquare,
} from 'lucide-react';
import { SitePlan, FormInputEntity } from '../../types';
import { useLanguage } from '../../contexts/LanguageContext';
import { stripHtmlToPlainText } from '../../lib/documentAttachmentParser';
import { TermBadge } from '../guide/TermBadge';
import { Tooltip } from '../guide/Tooltip';

interface TargetRbacInteractiveWidgetProps {
  plan: SitePlan;
  setPlan: (plan: SitePlan) => void;
  formInputs?: Record<string, FormInputEntity>;
  onInputChange: (chapterId: number, sectionKey: string, text: string) => void;
  largeTextMode?: boolean;
  isLocked?: boolean;
}

type PermAction = 'read' | 'create' | 'update' | 'delete' | 'approve';

interface RoleDef {
  id: string;
  name: string;
  summary: string;
}

interface ResourceRow {
  id: string;
  name: string;
  perms: Record<string, Record<PermAction, boolean>>;
}

interface AuthPolicyFlags {
  allowGuestBrowse: boolean;
  socialLogin: boolean;
  emailAuth: boolean;
  adminTwoFactor: boolean;
}

const ALL_ACTIONS: PermAction[] = ['read', 'create', 'update', 'delete', 'approve'];

function emptyActionSet(): Record<PermAction, boolean> {
  return { read: false, create: false, update: false, delete: false, approve: false };
}

function fullActionSet(): Record<PermAction, boolean> {
  return { read: true, create: true, update: true, delete: true, approve: true };
}

export const TargetRbacInteractiveWidget: React.FC<TargetRbacInteractiveWidgetProps> = ({
  plan,
  setPlan,
  formInputs,
  onInputChange,
  largeTextMode = false,
  isLocked = false,
}) => {
  const { pick } = useLanguage();

  const domainPresets = useMemo(
    () => [
      {
        id: 'b2c-service',
        label: pick({
          ko: 'B2C 예약 · 주문 서비스',
          en: 'B2C Booking & Commerce',
          ja: 'B2C 予約・コマース',
          id: 'B2C Pemesanan & Niaga',
        }),
        roles: [
          {
            id: 'role_guest',
            name: pick({ ko: '비회원 방문자', en: 'Guest Visitor', ja: '未ログイン訪問者', id: 'Tamu' }),
            summary: pick({ ko: '서비스 소개 및 공개 상품 열람', en: 'Browse public catalog only', ja: '公開情報の閲覧のみ', id: 'Lihat katalog publik' }),
          },
          {
            id: 'role_customer',
            name: pick({ ko: '일반 회원', en: 'Customer', ja: '一般会員', id: 'Pelanggan' }),
            summary: pick({ ko: '본인 예약·주문 생성 및 취소 요청', en: 'Manage own bookings & orders', ja: '自身の予約作成・変更', id: 'Kelola pesanan sendiri' }),
          },
          {
            id: 'role_operator',
            name: pick({ ko: '매장·운영 매니저', en: 'Store Operator', ja: '店舗運営者', id: 'Operator Toko' }),
            summary: pick({ ko: '접수 건 승인, 일정·재고 관리', en: 'Approve requests & manage schedule', ja: '予約承認・在庫管理', id: 'Setujui permintaan & jadwal' }),
          },
          {
            id: 'role_admin',
            name: pick({ ko: '최고 관리자', en: 'Super Admin', ja: '最高管理者', id: 'Admin Utama' }),
            summary: pick({ ko: '정산, 전체 권한 및 시스템 정책 통제', en: 'Full system, billing & role governance', ja: '決済・全権限・システム管理', id: 'Kontrol penuh sistem & pembayaran' }),
          },
        ] as RoleDef[],
        resources: [
          {
            id: 'res_1',
            name: pick({ ko: '공개 카탈로그 · 안내', en: 'Public Catalog & Info', ja: '公開カタログ', id: 'Katalog Publik' }),
            perms: {
              role_guest: { read: true, create: false, update: false, delete: false, approve: false },
              role_customer: { read: true, create: false, update: false, delete: false, approve: false },
              role_operator: { read: true, create: true, update: true, delete: false, approve: false },
              role_admin: fullActionSet(),
            },
          },
          {
            id: 'res_2',
            name: pick({ ko: '예약 · 주문 신청 내역', en: 'Bookings & Orders', ja: '予約・注文データ', id: 'Pesanan & Reservasi' }),
            perms: {
              role_guest: emptyActionSet(),
              role_customer: { read: true, create: true, update: true, delete: false, approve: false },
              role_operator: { read: true, create: true, update: true, delete: false, approve: true },
              role_admin: fullActionSet(),
            },
          },
          {
            id: 'res_3',
            name: pick({ ko: '결제 · 환불 · 정산', en: 'Payments & Refunds', ja: '決済・返金・精算', id: 'Pembayaran & Refund' }),
            perms: {
              role_guest: emptyActionSet(),
              role_customer: { read: true, create: true, update: false, delete: false, approve: false },
              role_operator: { read: true, create: false, update: false, delete: false, approve: false },
              role_admin: fullActionSet(),
            },
          },
          {
            id: 'res_4',
            name: pick({ ko: '사용자 계정 · 권한 설정', en: 'User Roles & Settings', ja: 'アカウント・権限設定', id: 'Pengaturan Akun & Peran' }),
            perms: {
              role_guest: emptyActionSet(),
              role_customer: emptyActionSet(),
              role_operator: { read: true, create: false, update: false, delete: false, approve: false },
              role_admin: fullActionSet(),
            },
          },
        ] as ResourceRow[],
      },
      {
        id: 'b2b-saas',
        label: pick({
          ko: 'B2B 팀 협업 SaaS',
          en: 'B2B Team Workspace SaaS',
          ja: 'B2B チーム SaaS',
          id: 'SaaS Tim B2B',
        }),
        roles: [
          {
            id: 'role_viewer',
            name: pick({ ko: '열람자 (Viewer)', en: 'Viewer', ja: '閲覧者', id: 'Pengamat' }),
            summary: pick({ ko: '대시보드 및 리포트 조회 전용', en: 'Read-only access to dashboards', ja: 'ダッシュボード閲覧専用', id: 'Hanya baca dasbor' }),
          },
          {
            id: 'role_member',
            name: pick({ ko: '팀 멤버 (Editor)', en: 'Team Member', ja: 'メンバー', id: 'Anggota Tim' }),
            summary: pick({ ko: '업무 문서 작성 및 본인 항목 수정', en: 'Create & edit team records', ja: 'データ作成・自身の項目編集', id: 'Buat & ubah data tim' }),
          },
          {
            id: 'role_lead',
            name: pick({ ko: '팀 관리자 (Owner)', en: 'Workspace Owner', ja: 'ワークスペース管理者', id: 'Pemilik Ruang Kerja' }),
            summary: pick({ ko: '최종 승인, 팀원 초대 및 요금제 관리', en: 'Approve workflows, invite members & billing', ja: '最終承認・メンバー招待・課金管理', id: 'Setujui alur & undang anggota' }),
          },
        ] as RoleDef[],
        resources: [
          {
            id: 'res_b1',
            name: pick({ ko: '워크스페이스 프로젝트 데이터', en: 'Workspace Records', ja: 'プロジェクトデータ', id: 'Data Ruang Kerja' }),
            perms: {
              role_viewer: { read: true, create: false, update: false, delete: false, approve: false },
              role_member: { read: true, create: true, update: true, delete: false, approve: false },
              role_lead: fullActionSet(),
            },
          },
          {
            id: 'res_b2',
            name: pick({ ko: '결재 · 배포 승인 게이트', en: 'Approval & Sign-off', ja: '承認ゲート', id: 'Persetujuan Alur' }),
            perms: {
              role_viewer: { read: true, create: false, update: false, delete: false, approve: false },
              role_member: { read: true, create: true, update: false, delete: false, approve: false },
              role_lead: fullActionSet(),
            },
          },
          {
            id: 'res_b3',
            name: pick({ ko: '팀원 초대 및 결제 관리', en: 'Team Members & Billing', ja: 'メンバー・請求管理', id: 'Anggota & Tagihan' }),
            perms: {
              role_viewer: emptyActionSet(),
              role_member: { read: true, create: false, update: false, delete: false, approve: false },
              role_lead: fullActionSet(),
            },
          },
        ] as ResourceRow[],
      },
      {
        id: 'community',
        label: pick({
          ko: '콘텐츠 · 커뮤니티',
          en: 'Content & Community',
          ja: 'コンテンツ・コミュニティ',
          id: 'Konten & Komunitas',
        }),
        roles: [
          {
            id: 'role_reader',
            name: pick({ ko: '독자 (Reader)', en: 'Reader', ja: '読者', id: 'Pembaca' }),
            summary: pick({ ko: '게시물 조회, 북마크 및 댓글 작성', en: 'Read posts, bookmark & comment', ja: '記事閲覧・コメント作成', id: 'Baca & komentar' }),
          },
          {
            id: 'role_creator',
            name: pick({ ko: '크리에이터 (Author)', en: 'Creator', ja: '作成者', id: 'Kreator' }),
            summary: pick({ ko: '본인 콘텐츠 발행 및 수정', en: 'Publish & manage own content', ja: 'コンテンツ投稿・編集', id: 'Terbitkan konten sendiri' }),
          },
          {
            id: 'role_mod',
            name: pick({ ko: '운영 모더레이터', en: 'Moderator', ja: 'モデレーター', id: 'Moderator' }),
            summary: pick({ ko: '신고 게시물 검수, 숨김 및 제재', en: 'Review reports & enforce policy', ja: '通報審査・非公開措置', id: 'Moderasi laporan' }),
          },
        ] as RoleDef[],
        resources: [
          {
            id: 'res_c1',
            name: pick({ ko: '아티클 · 게시물 콘텐츠', en: 'Published Content', ja: '投稿コンテンツ', id: 'Konten Terbit' }),
            perms: {
              role_reader: { read: true, create: false, update: false, delete: false, approve: false },
              role_creator: { read: true, create: true, update: true, delete: true, approve: false },
              role_mod: fullActionSet(),
            },
          },
          {
            id: 'res_c2',
            name: pick({ ko: '댓글 · 커뮤니티 피드백', en: 'Comments & Feedback', ja: 'コメント', id: 'Komentar' }),
            perms: {
              role_reader: { read: true, create: true, update: true, delete: true, approve: false },
              role_creator: { read: true, create: true, update: true, delete: false, approve: true },
              role_mod: fullActionSet(),
            },
          },
          {
            id: 'res_c3',
            name: pick({ ko: '신고 접수 · 계정 제재', en: 'Reports & Moderation', ja: '通報・制裁管理', id: 'Laporan & Moderasi' }),
            perms: {
              role_reader: { read: false, create: true, update: false, delete: false, approve: false },
              role_creator: { read: false, create: true, update: false, delete: false, approve: false },
              role_mod: fullActionSet(),
            },
          },
        ] as ResourceRow[],
      },
    ],
    [pick]
  );

  const rawPersonaText = formInputs?.['2_target_persona']?.userRawInput || '';
  const lastEmittedRef = useRef<string | null>(null);

  const parseRbacFromMarkdown = (
    rawHtml: string
  ): { roles: RoleDef[]; resources: ResourceRow[]; authFlags: AuthPolicyFlags } | null => {
    const plain = stripHtmlToPlainText(rawHtml);
    if (!plain) return null;

    // Look for our structured role bullets `- **RoleName**: summary` and markdown matrix table `| Resource | ... |`
    const tableLines = plain
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.startsWith('|') && l.endsWith('|'));

    if (tableLines.length < 3) return null;

    const headerCells = tableLines[0]
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    if (headerCells.length < 2) return null;

    const roleNames = headerCells.slice(1);
    const summaryByName: Record<string, string> = {};
    const bulletRegex = /^-\s*\*{0,2}([^:\n*]+)\*{0,2}:\s*(.+)$/gm;
    let bMatch: RegExpExecArray | null;
    while ((bMatch = bulletRegex.exec(plain)) !== null) {
      summaryByName[bMatch[1].trim()] = bMatch[2].trim();
    }

    const parsedRoles: RoleDef[] = roleNames.map((name, idx) => ({
      id: `role_hyd_${idx}`,
      name,
      summary: summaryByName[name] || '',
    }));

    const parsedResources: ResourceRow[] = [];
    for (let i = 2; i < tableLines.length; i++) {
      const cells = tableLines[i]
        .split('|')
        .slice(1, -1)
        .map((c) => c.trim());
      if (cells.length < 2) continue;
      const resName = cells[0];
      if (!resName || /^[-:]+$/.test(resName)) continue;

      const perms: Record<string, Record<PermAction, boolean>> = {};
      parsedRoles.forEach((role, rIdx) => {
        const cellVal = (cells[rIdx + 1] || '').toUpperCase();
        perms[role.id] = {
          read: cellVal.includes('R') || cellVal.includes('조회') || cellVal.includes('ALL'),
          create: cellVal.includes('C') || cellVal.includes('생성') || cellVal.includes('등록') || cellVal.includes('ALL'),
          update: cellVal.includes('U') || cellVal.includes('수정') || cellVal.includes('ALL'),
          delete: cellVal.includes('D') || cellVal.includes('삭제') || cellVal.includes('ALL'),
          approve: cellVal.includes('A') || cellVal.includes('승인') || cellVal.includes('ALL'),
        };
      });
      parsedResources.push({
        id: `res_hyd_${i}`,
        name: resName,
        perms,
      });
    }

    if (parsedRoles.length === 0 || parsedResources.length === 0) return null;

    return {
      roles: parsedRoles,
      resources: parsedResources,
      authFlags: {
        allowGuestBrowse: /allowGuestBrowse|비회원 열람 허용|Guest browse|未ログイン閲覧|Izinkan tamu/i.test(plain),
        socialLogin: /socialLogin|소셜 로그인|Social Login|ソーシャルログイン|Login Sosial/i.test(plain),
        emailAuth: /emailAuth|이메일 인증|Email Auth|メール認証|Autentikasi Email/i.test(plain),
        adminTwoFactor: /adminTwoFactor|2단계 인증|2FA|2段階認証/i.test(plain),
      },
    };
  };

  const [roles, setRoles] = useState<RoleDef[]>(() => {
    return parseRbacFromMarkdown(rawPersonaText)?.roles || domainPresets[0].roles;
  });
  const [resources, setResources] = useState<ResourceRow[]>(() => {
    return parseRbacFromMarkdown(rawPersonaText)?.resources || domainPresets[0].resources;
  });
  const [authFlags, setAuthFlags] = useState<AuthPolicyFlags>(() => {
    return (
      parseRbacFromMarkdown(rawPersonaText)?.authFlags || {
        allowGuestBrowse: true,
        socialLogin: true,
        emailAuth: true,
        adminTwoFactor: true,
      }
    );
  });

  const [newRoleInput, setNewRoleInput] = useState('');
  const [newResourceInput, setNewResourceInput] = useState('');

  useEffect(() => {
    if (rawPersonaText === lastEmittedRef.current) return;
    const parsed = parseRbacFromMarkdown(rawPersonaText);
    if (parsed) {
      setRoles(parsed.roles);
      setResources(parsed.resources);
      setAuthFlags(parsed.authFlags);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawPersonaText]);

  const formatPermCode = (p?: Record<PermAction, boolean>): string => {
    if (!p) return '-';
    const codes: string[] = [];
    if (p.read) codes.push('R');
    if (p.create) codes.push('C');
    if (p.update) codes.push('U');
    if (p.delete) codes.push('D');
    if (p.approve) codes.push('A');
    return codes.length > 0 ? codes.join('/') : '-';
  };

  const syncRbacToPlan = (
    nextRoles: RoleDef[],
    nextResources: ResourceRow[],
    nextFlags: AuthPolicyFlags
  ) => {
    const roleLines = nextRoles.map(
      (r) => `- **${r.name}**: ${r.summary || pick({ ko: '서비스 역할', en: 'Service role', ja: 'ロール', id: 'Peran layanan' })}`
    );

    const header = `| ${pick({ ko: '기능 / 리소스', en: 'Resource', ja: '機能・リソース', id: 'Sumber Daya' })} | ${nextRoles.map((r) => r.name).join(' | ')} |`;
    const sep = `| :--- | ${nextRoles.map(() => ':---:').join(' | ')} |`;
    const rows = nextResources.map(
      (res) => `| ${res.name} | ${nextRoles.map((r) => formatPermCode(res.perms[r.id])).join(' | ')} |`
    );

    const policies: string[] = [];
    if (nextFlags.allowGuestBrowse) {
      policies.push(pick({ ko: '비회원 열람 허용 (Guest browse)', en: 'Guest browse allowed', ja: '未ログイン閲覧許可', id: 'Tamu boleh melihat publik' }));
    }
    if (nextFlags.socialLogin) {
      policies.push(pick({ ko: '소셜 로그인 지원 (Social Login)', en: 'Social Login enabled', ja: 'ソーシャルログイン対応', id: 'Login Sosial aktif' }));
    }
    if (nextFlags.emailAuth) {
      policies.push(pick({ ko: '이메일 인증 로그인 (Email Auth)', en: 'Email Auth enabled', ja: 'メール認証対応', id: 'Autentikasi Email' }));
    }
    if (nextFlags.adminTwoFactor) {
      policies.push(pick({ ko: '관리자 2단계 인증 필수 (2FA)', en: 'Mandatory Admin 2FA', ja: '管理者2段階認証(2FA)必須', id: 'Wajib 2FA Admin' }));
    }

    const markdown = [
      `### ${pick({ ko: '사용자 역할 (RBAC Roles)', en: 'User Roles (RBAC)', ja: 'ユーザー役割 (RBAC)', id: 'Peran Pengguna (RBAC)' })}`,
      ...roleLines,
      '',
      `### ${pick({ ko: '권한 매트릭스 (R:조회 · C:생성 · U:수정 · D:삭제 · A:승인)', en: 'Permission Matrix (R:Read · C:Create · U:Update · D:Delete · A:Approve)', ja: '権限マトリクス (R:閲覧·C:作成·U:更新·D:削除·A:承認)', id: 'Matriks Izin (R·C·U·D·A)' })}`,
      header,
      sep,
      ...rows,
      '',
      `### ${pick({ ko: '인증 및 보안 접근 정책', en: 'Auth & Access Policy', ja: '認証・アクセス方針', id: 'Kebijakan Akses & Autentikasi' })}`,
      policies.map((p) => `- ${p}`).join('\n'),
    ].join('\n');

    lastEmittedRef.current = markdown;
    onInputChange(2, 'target_persona', markdown);

    const summaryTarget = nextRoles.map((r) => r.name).join(', ');
    setPlan({
      ...plan,
      metadata: {
        ...plan.metadata,
        projectOverview: {
          ...plan.metadata.projectOverview,
          target: summaryTarget,
          targetAudience: summaryTarget,
        },
      },
    });
  };

  const handleApplyPreset = (presetId: string) => {
    if (isLocked) return;
    const found = domainPresets.find((p) => p.id === presetId);
    if (!found) return;
    setRoles(found.roles);
    setResources(found.resources);
    syncRbacToPlan(found.roles, found.resources, authFlags);
  };

  const handleAddRole = () => {
    if (isLocked) return;
    const trimmed = newRoleInput.trim();
    if (!trimmed) return;
    const newRole: RoleDef = {
      id: `role_${Date.now()}`,
      name: trimmed,
      summary: pick({ ko: '사용자 정의 역할', en: 'Custom service role', ja: 'カスタム役割', id: 'Peran khusus' }),
    };
    const nextRoles = [...roles, newRole];
    const nextResources = resources.map((res) => ({
      ...res,
      perms: {
        ...res.perms,
        [newRole.id]: { read: true, create: false, update: false, delete: false, approve: false },
      },
    }));
    setRoles(nextRoles);
    setResources(nextResources);
    setNewRoleInput('');
    syncRbacToPlan(nextRoles, nextResources, authFlags);
  };

  const handleRemoveRole = (roleId: string) => {
    if (isLocked) return;
    if (roles.length <= 1) return;
    const nextRoles = roles.filter((r) => r.id !== roleId);
    const nextResources = resources.map((res) => {
      const nextPerms = { ...res.perms };
      delete nextPerms[roleId];
      return { ...res, perms: nextPerms };
    });
    setRoles(nextRoles);
    setResources(nextResources);
    syncRbacToPlan(nextRoles, nextResources, authFlags);
  };

  const handleAddResource = () => {
    if (isLocked) return;
    const trimmed = newResourceInput.trim();
    if (!trimmed) return;
    const perms: Record<string, Record<PermAction, boolean>> = {};
    roles.forEach((r, idx) => {
      perms[r.id] = idx === roles.length - 1 ? fullActionSet() : { ...emptyActionSet(), read: true };
    });
    const nextResources = [
      ...resources,
      { id: `res_${Date.now()}`, name: trimmed, perms },
    ];
    setResources(nextResources);
    setNewResourceInput('');
    syncRbacToPlan(roles, nextResources, authFlags);
  };

  const handleRemoveResource = (resId: string) => {
    if (isLocked) return;
    if (resources.length <= 1) return;
    const nextResources = resources.filter((r) => r.id !== resId);
    setResources(nextResources);
    syncRbacToPlan(roles, nextResources, authFlags);
  };

  const handleTogglePerm = (resId: string, roleId: string, action: PermAction) => {
    if (isLocked) return;
    const nextResources = resources.map((res) => {
      if (res.id !== resId) return res;
      const rolePerms = res.perms[roleId] || emptyActionSet();
      return {
        ...res,
        perms: {
          ...res.perms,
          [roleId]: {
            ...rolePerms,
            [action]: !rolePerms[action],
          },
        },
      };
    });
    setResources(nextResources);
    syncRbacToPlan(roles, nextResources, authFlags);
  };

  const handleToggleAuthFlag = (key: keyof AuthPolicyFlags) => {
    if (isLocked) return;
    const nextFlags = { ...authFlags, [key]: !authFlags[key] };
    setAuthFlags(nextFlags);
    syncRbacToPlan(roles, resources, nextFlags);
  };

  const actionMeta: Array<{ key: PermAction; short: string; label: string; icon: React.ReactNode }> = [
    { key: 'read', short: 'R', label: pick({ ko: '조회', en: 'Read', ja: '閲覧', id: 'Baca' }), icon: <Eye size={12} /> },
    { key: 'create', short: 'C', label: pick({ ko: '등록', en: 'Create', ja: '作成', id: 'Buat' }), icon: <PlusCircle size={12} /> },
    { key: 'update', short: 'U', label: pick({ ko: '수정', en: 'Edit', ja: '更新', id: 'Ubah' }), icon: <Pencil size={12} /> },
    { key: 'delete', short: 'D', label: pick({ ko: '삭제', en: 'Delete', ja: '削除', id: 'Hapus' }), icon: <Trash2 size={12} /> },
    { key: 'approve', short: 'A', label: pick({ ko: '승인', en: 'Approve', ja: '承認', id: 'Setujui' }), icon: <CheckCircle2 size={12} /> },
  ];

  return (
    <div className="space-y-10 text-[var(--theme-ink-primary)] font-sans">
      {/* Widget Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[var(--theme-ink-strong)]">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-[16px] sm:text-[18px] font-extrabold tabular-nums text-[var(--theme-ink-secondary)] tracking-[0.08em]">
              03
            </span>
            <h2
              className={`font-extrabold text-[var(--theme-ink-strong)] tracking-[-0.02em] leading-snug ${
                largeTextMode ? 'text-[26px] sm:text-[30px]' : 'text-[22px] sm:text-[26px]'
              }`}
            >
              {pick({
                ko: '사용자 역할 & 권한 설계 매트릭스',
                en: 'User Roles & Access Permission Matrix',
                ja: 'ユーザー役割＆アクセス権限マトリクス',
                id: 'Matriks Peran & Hak Akses Pengguna',
              })}
            </h2>
            <TermBadge termId="RBAC" />
            <TermBadge termId="CRUD" />
          </div>
          <p className={`text-[var(--theme-ink-secondary)] pl-9 ${largeTextMode ? 'text-[17px]' : 'text-[15px]'}`}>
            {pick({
              ko: '누가 어떤 기능을 보고·만들고·고치고·승인할 수 있는지 체크하면 비개발자도 보안 사고 없는 권한 표가 즉시 생성됩니다.',
              en: 'Define who can view, create, edit, delete, or approve each resource to auto-compile a clear RBAC table.',
              ja: '誰がどの機能を閲覧・作成・更新・削除・承認できるかを選ぶだけで、権限設計表が自動生成されます。',
              id: 'Tentukan siapa yang boleh melihat, membuat, mengubah, menghapus, atau menyetujui tiap fitur secara langsung.',
            })}
          </p>
        </div>
      </div>

      {isLocked && (
        <div className="px-4 py-3 border border-[var(--theme-border-strong)] bg-[var(--theme-stage)] text-xs font-bold text-[var(--theme-ink-secondary)] flex items-center gap-2">
          <Lock size={14} className="shrink-0" />
          <span>
            {pick({
              ko: 'Chapter 2가 Spec Lock 상태입니다. 잠금을 해제하면 사용자 역할·권한 매트릭스·인증 정책을 수정할 수 있습니다.',
              en: 'Chapter 2 is locked via Spec Lock. Unlock to modify user roles, permission matrix, or auth policies.',
            })}
          </span>
        </div>
      )}

      {/* Domain Quick Presets */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--theme-ink-muted)]">
            {pick({
              ko: '유형별 기본 역할 세트 불러오기',
              en: 'Load Domain Role Preset',
              ja: '業種別プリセット読込',
              id: 'Muat Paket Peran Bawaan',
            })}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {domainPresets.map((preset) => {
            const presetIcon =
              preset.id === 'b2c-service' ? (
                <ShoppingBag size={13} />
              ) : preset.id === 'b2b-saas' ? (
                <Building2 size={13} />
              ) : (
                <MessageSquare size={13} />
              );
            const presetApplyTip = pick({
              ko: `${preset.label} 프리셋 적용`,
              en: `Load ${preset.label} preset`,
              ja: `${preset.label} プリセット読込`,
              id: `Muat ${preset.label}`,
            });
            return (
              <div
                key={preset.id}
                role="button"
                aria-disabled={isLocked}
                tabIndex={isLocked ? -1 : 0}
                onClick={() => !isLocked && handleApplyPreset(preset.id)}
                onKeyDown={(e) => {
                  if (!isLocked && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    handleApplyPreset(preset.id);
                  }
                }}
                className={`inline-flex items-center gap-2 pl-3.5 pr-1.5 py-1.5 rounded-none border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] hover:border-[var(--theme-ink-strong)] hover:bg-[var(--theme-canvas)] text-xs font-bold text-[var(--theme-ink-strong)] transition-colors outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] whitespace-nowrap ${
                  isLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                }`}
              >
                {presetIcon}
                <span>{preset.label}</span>
                <Tooltip content={presetApplyTip} position="top">
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleApplyPreset(preset.id);
                    }}
                    aria-label={presetApplyTip}
                    className="w-6 h-6 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)] hover:border-[var(--theme-ink-strong)] rounded-none cursor-pointer disabled:opacity-50"
                  >
                    <Plus size={12} />
                  </button>
                </Tooltip>
              </div>
            );
          })}
        </div>
      </div>

      {/* Section A: Role Chips Manager */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[18px] font-extrabold text-[var(--theme-ink-strong)] flex items-center gap-2">
            <Users size={17} />
            <span>
              {pick({
                ko: 'A. 서비스 이용자 역할',
                en: 'A. Service User Roles',
                ja: 'A. サービス利用者ロール',
                id: 'A. Peran Pengguna',
              })}
            </span>
            <span className="text-xs font-mono text-[var(--theme-ink-muted)] tabular-nums">
              · {roles.length}
            </span>
          </h3>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {roles.map((role) => (
            <div
              key={role.id}
              className="flex items-center gap-2 px-3.5 py-2 border border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] rounded-none"
            >
              <span className="text-sm font-bold text-[var(--theme-ink-strong)]">{role.name}</span>
              {roles.length > 1 && (
                <Tooltip
                  content={pick({ ko: `${role.name} 역할 삭제`, en: `Remove ${role.name}`, ja: `${role.name} 削除`, id: `Hapus ${role.name}` })}
                  position="top"
                >
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => handleRemoveRole(role.id)}
                    className="p-1 text-[var(--theme-ink-muted)] hover:text-[var(--theme-danger)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed rounded-none"
                    aria-label={pick({ ko: `${role.name} 역할 삭제`, en: `Remove ${role.name}`, ja: `${role.name} 削除`, id: `Hapus ${role.name}` })}
                  >
                    <Trash2 size={13} />
                  </button>
                </Tooltip>
              )}
            </div>
          ))}

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={newRoleInput}
              disabled={isLocked}
              onChange={(e) => setNewRoleInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddRole();
                }
              }}
              placeholder={pick({ ko: '새 역할명 (예: 배송기사)', en: 'New role (e.g. Courier)', ja: '新しい役割', id: 'Peran baru' })}
              className="px-3 py-2 text-xs bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] outline-none rounded-none w-44 disabled:opacity-60 disabled:cursor-not-allowed"
            />
            <Tooltip content={pick({ ko: '새 역할 추가', en: 'Add Role', ja: '役割を追加', id: 'Tambah Peran' })} position="top">
              <button
                type="button"
                disabled={isLocked}
                onClick={handleAddRole}
                aria-label={pick({ ko: '새 역할 추가', en: 'Add Role', ja: '役割を追加', id: 'Tambah Peran' })}
                className="w-8 h-8 bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] text-[var(--theme-btn-text)] hover:text-[var(--theme-hover-text)] inline-flex items-center justify-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0 rounded-none"
              >
                <Plus size={14} />
              </button>
            </Tooltip>
          </div>
        </div>
      </div>

      {/* Section B: Interactive RBAC Matrix */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-[18px] font-extrabold text-[var(--theme-ink-strong)] flex items-center gap-2">
            <Shield size={17} />
            <span>
              {pick({
                ko: 'B. 기능 · 데이터별 권한 매트릭스',
                en: 'B. Resource Permission Matrix',
                ja: 'B. 機能・データ別権限マトリクス',
                id: 'B. Matriks Izin Fitur',
              })}
            </span>
          </h3>
          <span className="text-xs text-[var(--theme-ink-secondary)]">
            {actionMeta.map((a) => `${a.short}:${a.label}`).join(' · ')}
          </span>
        </div>

        <div className="overflow-x-auto border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)]">
          <table className="w-full border-collapse text-left min-w-[540px]">
            <thead>
              <tr className="bg-[var(--theme-stage)] border-b border-[var(--theme-ink-strong)]">
                <th className="px-4 py-3 text-xs font-extrabold text-[var(--theme-ink-strong)] w-48">
                  {pick({ ko: '기능 / 데이터 항목', en: 'Feature / Resource', ja: '機能・データ項目', id: 'Fitur / Data' })}
                </th>
                {roles.map((role) => (
                  <th
                    key={role.id}
                    className="px-3 py-3 text-xs font-extrabold text-[var(--theme-ink-strong)] text-center border-l border-[var(--theme-border-hairline)]"
                  >
                    {role.name}
                  </th>
                ))}
                <th className="px-2 py-3 w-10 border-l border-[var(--theme-border-hairline)]" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--theme-border-hairline)]">
              {resources.map((res) => (
                <tr key={res.id} className="hover:bg-[var(--theme-stage)]/40 transition-colors">
                  <td className="px-4 py-3 text-xs font-bold text-[var(--theme-ink-strong)] align-middle">
                    {res.name}
                  </td>
                  {roles.map((role) => {
                    const rolePerms = res.perms[role.id] || emptyActionSet();
                    return (
                      <td
                        key={`${res.id}-${role.id}`}
                        className="px-2.5 py-2.5 border-l border-[var(--theme-border-hairline)] align-middle"
                      >
                        <div className="flex flex-wrap items-center justify-center gap-1">
                          {actionMeta.map((act) => {
                            const active = Boolean(rolePerms[act.key]);
                            const permTip = `${role.name} · ${res.name} · ${act.short}(${act.label}) ${active ? 'ON' : 'OFF'}`;
                            return (
                              <Tooltip key={act.key} content={permTip} position="top">
                                <button
                                  type="button"
                                  disabled={isLocked}
                                  aria-pressed={active}
                                  aria-label={permTip}
                                  onClick={() => handleTogglePerm(res.id, role.id, act.key)}
                                  className={`w-7 h-7 inline-flex items-center justify-center border transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed rounded-none ${
                                    active
                                      ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border-[var(--theme-ink-strong)]'
                                      : 'bg-[var(--theme-canvas)] text-[var(--theme-ink-muted)] border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)] hover:text-[var(--theme-ink-strong)]'
                                  }`}
                                >
                                  {act.icon}
                                </button>
                              </Tooltip>
                            );
                          })}
                        </div>
                      </td>
                    );
                  })}
                  <td className="px-2 py-2.5 text-center border-l border-[var(--theme-border-hairline)]">
                    {resources.length > 1 && (
                      <Tooltip
                        content={pick({ ko: `${res.name} 항목 삭제`, en: `Delete ${res.name}`, ja: `${res.name} 削除`, id: `Hapus ${res.name}` })}
                        position="left"
                      >
                        <button
                          type="button"
                          disabled={isLocked}
                          onClick={() => handleRemoveResource(res.id)}
                          className="p-1 text-[var(--theme-ink-muted)] hover:text-[var(--theme-danger)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed rounded-none"
                          aria-label={pick({ ko: `${res.name} 항목 삭제`, en: `Delete ${res.name}`, ja: `${res.name} 削除`, id: `Hapus ${res.name}` })}
                        >
                          <Trash2 size={13} />
                        </button>
                      </Tooltip>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={newResourceInput}
            disabled={isLocked}
            onChange={(e) => setNewResourceInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddResource();
              }
            }}
            placeholder={pick({ ko: '권한을 나눌 기능/데이터 추가 (예: 쿠폰 발급, 통계 리포트)', en: 'Add resource row (e.g. Analytics, Coupons)', ja: '権限制御する機能を追加', id: 'Tambah fitur baru' })}
            className="flex-1 min-w-[240px] px-3.5 py-2 text-xs bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] outline-none rounded-none disabled:opacity-60 disabled:cursor-not-allowed"
          />
          <Tooltip content={pick({ ko: '권한 항목 행 추가', en: 'Add Row', ja: '項目追加', id: 'Tambah Baris' })} position="top">
            <button
              type="button"
              disabled={isLocked}
              onClick={handleAddResource}
              aria-label={pick({ ko: '권한 항목 행 추가', en: 'Add Row', ja: '項目追加', id: 'Tambah Baris' })}
              className="w-8 h-8 border border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)] inline-flex items-center justify-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0 rounded-none"
            >
              <Plus size={14} />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Section C: Access & Authentication Policy */}
      <div className="space-y-3 pt-4 border-t border-[var(--theme-border-hairline)]">
        <h3 className="text-[16px] font-extrabold text-[var(--theme-ink-strong)] flex items-center gap-2">
          <KeyRound size={16} />
          <span>
            {pick({
              ko: 'C. 로그인 및 접근 보안 정책',
              en: 'C. Authentication & Access Policy',
              ja: 'C. 認証・アクセス方針',
              id: 'C. Kebijakan Login & Akses',
            })}
          </span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {(
            [
              {
                key: 'allowGuestBrowse' as const,
                label: pick({ ko: '로그인 전 비회원 열람 허용', en: 'Allow guest browsing before sign-in', ja: '未ログイン時の閲覧を許可', id: 'Izinkan tamu melihat tanpa login' }),
              },
              {
                key: 'socialLogin' as const,
                label: pick({ ko: '소셜 간편 로그인 (구글/카카오/애플)', en: 'Social login (Google / Apple / Kakao)', ja: 'ソーシャルログイン (Google/Apple)', id: 'Login sosial (Google / Apple)' }),
              },
              {
                key: 'emailAuth' as const,
                label: pick({ ko: '이메일 · 비밀번호 회원가입 지원', en: 'Standard email & password sign-up', ja: 'メール・パスワード登録対応', id: 'Pendaftaran email & kata sandi' }),
              },
              {
                key: 'adminTwoFactor' as const,
                label: pick({ ko: '운영자/관리자 2단계 인증(2FA) 필수', en: 'Require 2FA for Admin / Operator accounts', ja: '管理者アカウントに2段階認証(2FA)必須', id: 'Wajib 2FA untuk Admin / Operator' }),
              },
            ]
          ).map((item) => {
            const active = authFlags[item.key];
            const flagTip = active
              ? pick({ ko: `${item.label} 해제`, en: `Disable: ${item.label}`, ja: `無効化: ${item.label}`, id: `Nonaktifkan: ${item.label}` })
              : pick({ ko: `${item.label} 활성화`, en: `Enable: ${item.label}`, ja: `有効化: ${item.label}`, id: `Aktifkan: ${item.label}` });
            return (
              <div
                key={item.key}
                role="checkbox"
                aria-checked={active}
                aria-disabled={isLocked}
                tabIndex={isLocked ? -1 : 0}
                onClick={() => !isLocked && handleToggleAuthFlag(item.key)}
                onKeyDown={(e) => {
                  if (!isLocked && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    handleToggleAuthFlag(item.key);
                  }
                }}
                className={`p-3.5 rounded-none border text-left text-xs font-bold flex items-center justify-between gap-2 transition-colors outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                  isLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                } ${
                  active
                    ? 'border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)]'
                    : 'border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] text-[var(--theme-ink-secondary)]'
                }`}
              >
                <span>{item.label}</span>
                <Tooltip content={flagTip} position="top">
                  <button
                    type="button"
                    disabled={isLocked}
                    aria-pressed={active}
                    aria-label={flagTip}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleAuthFlag(item.key);
                    }}
                    className={`w-6 h-6 flex items-center justify-center border shrink-0 rounded-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors ${
                      active
                        ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border-[var(--theme-ink-strong)]'
                        : 'bg-[var(--theme-canvas)] text-[var(--theme-ink-muted)] border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)]'
                    }`}
                  >
                    {active ? <Check size={12} /> : <Circle size={10} />}
                  </button>
                </Tooltip>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
