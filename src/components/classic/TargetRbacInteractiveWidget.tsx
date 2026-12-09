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
  FolderDown,
  Bookmark,
  RotateCcw,
  X,
  CopyPlus,
  Sparkles,
  BookmarkPlus,
  RefreshCw,
  AlertTriangle,
  Settings,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { SitePlan, FormInputEntity } from '../../types';
import { useLanguage } from '../../contexts/LanguageContext';
import { stripHtmlToPlainText } from '../../lib/documentAttachmentParser';
import { TermBadge } from '../guide/TermBadge';
import { Tooltip } from '../guide/Tooltip';
import {
  RbacAuthPolicyFlags,
  RbacDomainPreset,
  RbacPermAction,
  RbacResourceRow,
  RbacRoleDef,
  buildCustomRbacPresetFromMatrix,
  buildCustomRbacPresetFromText,
  deleteCustomRbacPreset,
  emptyRbacActionSet,
  fullRbacActionSet,
  loadCustomRbacPresets,
  loadCustomRbacPresetsSync,
  parseRbacFromMarkdown,
  saveCustomRbacPreset,
} from '../../lib/rbacPresetsStorage';
import {
  RbacAiRecommendation,
  analyzeAndRecommendRbacPreset,
} from '../../lib/rbacAiRecommender';

interface TargetRbacInteractiveWidgetProps {
  plan: SitePlan;
  setPlan: (plan: SitePlan) => void;
  formInputs?: Record<string, FormInputEntity>;
  onInputChange: (chapterId: number, sectionKey: string, text: string) => void;
  largeTextMode?: boolean;
  isLocked?: boolean;
}

const EMPTY_AUTH_FLAGS: RbacAuthPolicyFlags = {
  allowGuestBrowse: false,
  socialLogin: false,
  emailAuth: false,
  adminTwoFactor: false,
};

export const TargetRbacInteractiveWidget: React.FC<TargetRbacInteractiveWidgetProps> = ({
  plan,
  setPlan,
  formInputs,
  onInputChange,
  largeTextMode = false,
  isLocked = false,
}) => {
  const { pick, language } = useLanguage();
  const navigate = useNavigate();

  const builtinPresets: RbacDomainPreset[] = useMemo(
    () => [
      {
        id: 'b2c-service',
        label: pick({
          ko: 'B2C 예약 · 주문 서비스',
          en: 'B2C Booking & Commerce',
          ja: 'B2C 予約・コマース',
          id: 'B2C Pemesanan & Niaga',
        }),
        defaultAuthFlags: {
          allowGuestBrowse: true,
          socialLogin: true,
          emailAuth: true,
          adminTwoFactor: true,
        },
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
        ],
        resources: [
          {
            id: 'res_1',
            name: pick({ ko: '공개 카탈로그 · 안내', en: 'Public Catalog & Info', ja: '公開カタログ', id: 'Katalog Publik' }),
            perms: {
              role_guest: { read: true, create: false, update: false, delete: false, approve: false },
              role_customer: { read: true, create: false, update: false, delete: false, approve: false },
              role_operator: { read: true, create: true, update: true, delete: false, approve: false },
              role_admin: fullRbacActionSet(),
            },
          },
          {
            id: 'res_2',
            name: pick({ ko: '예약 · 주문 신청 내역', en: 'Bookings & Orders', ja: '予約・注文データ', id: 'Pesanan & Reservasi' }),
            perms: {
              role_guest: emptyRbacActionSet(),
              role_customer: { read: true, create: true, update: true, delete: false, approve: false },
              role_operator: { read: true, create: true, update: true, delete: false, approve: true },
              role_admin: fullRbacActionSet(),
            },
          },
          {
            id: 'res_3',
            name: pick({ ko: '결제 · 환불 · 정산', en: 'Payments & Refunds', ja: '決済・返金・精算', id: 'Pembayaran & Refund' }),
            perms: {
              role_guest: emptyRbacActionSet(),
              role_customer: { read: true, create: true, update: false, delete: false, approve: false },
              role_operator: { read: true, create: false, update: false, delete: false, approve: false },
              role_admin: fullRbacActionSet(),
            },
          },
          {
            id: 'res_4',
            name: pick({ ko: '사용자 계정 · 권한 설정', en: 'User Roles & Settings', ja: 'アカウント・権限設定', id: 'Pengaturan Akun & Peran' }),
            perms: {
              role_guest: emptyRbacActionSet(),
              role_customer: emptyRbacActionSet(),
              role_operator: { read: true, create: false, update: false, delete: false, approve: false },
              role_admin: fullRbacActionSet(),
            },
          },
        ],
      },
      {
        id: 'b2b-saas',
        label: pick({
          ko: 'B2B 팀 협업 SaaS',
          en: 'B2B Team Workspace SaaS',
          ja: 'B2B チーム SaaS',
          id: 'SaaS Tim B2B',
        }),
        defaultAuthFlags: {
          allowGuestBrowse: false,
          socialLogin: true,
          emailAuth: true,
          adminTwoFactor: true,
        },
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
        ],
        resources: [
          {
            id: 'res_b1',
            name: pick({ ko: '워크스페이스 프로젝트 데이터', en: 'Workspace Records', ja: 'プロジェクトデータ', id: 'Data Ruang Kerja' }),
            perms: {
              role_viewer: { read: true, create: false, update: false, delete: false, approve: false },
              role_member: { read: true, create: true, update: true, delete: false, approve: false },
              role_lead: fullRbacActionSet(),
            },
          },
          {
            id: 'res_b2',
            name: pick({ ko: '결재 · 배포 승인 게이트', en: 'Approval & Sign-off', ja: '承認ゲート', id: 'Persetujuan Alur' }),
            perms: {
              role_viewer: { read: true, create: false, update: false, delete: false, approve: false },
              role_member: { read: true, create: true, update: false, delete: false, approve: false },
              role_lead: fullRbacActionSet(),
            },
          },
          {
            id: 'res_b3',
            name: pick({ ko: '팀원 초대 및 결제 관리', en: 'Team Members & Billing', ja: 'メンバー・請求管理', id: 'Anggota & Tagihan' }),
            perms: {
              role_viewer: emptyRbacActionSet(),
              role_member: { read: true, create: false, update: false, delete: false, approve: false },
              role_lead: fullRbacActionSet(),
            },
          },
        ],
      },
      {
        id: 'community',
        label: pick({
          ko: '콘텐츠 · 커뮤니티',
          en: 'Content & Community',
          ja: 'コンテンツ・コミュニティ',
          id: 'Konten & Komunitas',
        }),
        defaultAuthFlags: {
          allowGuestBrowse: true,
          socialLogin: true,
          emailAuth: true,
          adminTwoFactor: true,
        },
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
        ],
        resources: [
          {
            id: 'res_c1',
            name: pick({ ko: '아티클 · 게시물 콘텐츠', en: 'Published Content', ja: '投稿コンテンツ', id: 'Konten Terbit' }),
            perms: {
              role_reader: { read: true, create: false, update: false, delete: false, approve: false },
              role_creator: { read: true, create: true, update: true, delete: true, approve: false },
              role_mod: fullRbacActionSet(),
            },
          },
          {
            id: 'res_c2',
            name: pick({ ko: '댓글 · 커뮤니티 피드백', en: 'Comments & Feedback', ja: 'コメント', id: 'Komentar' }),
            perms: {
              role_reader: { read: true, create: true, update: true, delete: true, approve: false },
              role_creator: { read: true, create: true, update: true, delete: false, approve: true },
              role_mod: fullRbacActionSet(),
            },
          },
          {
            id: 'res_c3',
            name: pick({ ko: '신고 접수 · 계정 제재', en: 'Reports & Moderation', ja: '通報・制裁管理', id: 'Laporan & Moderasi' }),
            perms: {
              role_reader: { read: false, create: true, update: false, delete: false, approve: false },
              role_creator: { read: false, create: true, update: false, delete: false, approve: false },
              role_mod: fullRbacActionSet(),
            },
          },
        ],
      },
    ],
    [pick]
  );

  const [customPresets, setCustomPresets] = useState<RbacDomainPreset[]>(() =>
    loadCustomRbacPresetsSync()
  );

  useEffect(() => {
    let mounted = true;
    loadCustomRbacPresets().then((rows) => {
      if (mounted) {
        setCustomPresets(rows);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const allPresets = useMemo(
    () => [...builtinPresets, ...customPresets],
    [builtinPresets, customPresets]
  );

  const rawPersonaText = formInputs?.['2_target_persona']?.userRawInput || '';
  const lastEmittedRef = useRef<string | null>(null);

  const [roles, setRoles] = useState<RbacRoleDef[]>(() => {
    return parseRbacFromMarkdown(rawPersonaText)?.roles || [];
  });
  const [resources, setResources] = useState<RbacResourceRow[]>(() => {
    return parseRbacFromMarkdown(rawPersonaText)?.resources || [];
  });
  const [authFlags, setAuthFlags] = useState<RbacAuthPolicyFlags>(() => {
    return parseRbacFromMarkdown(rawPersonaText)?.authFlags || { ...EMPTY_AUTH_FLAGS };
  });

  const [isSamplePickerOpen, setIsSamplePickerOpen] = useState(false);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [isRegisterFormOpen, setIsRegisterFormOpen] = useState(false);
  const [newPresetLabel, setNewPresetLabel] = useState('');
  const [newPresetRolesText, setNewPresetRolesText] = useState('');
  const [newPresetResourcesText, setNewPresetResourcesText] = useState('');
  const [newPresetDescription, setNewPresetDescription] = useState('');
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [captureCurrentMatrix, setCaptureCurrentMatrix] = useState(false);

  const [isAnalyzingAi, setIsAnalyzingAi] = useState(false);
  const [aiRecommendation, setAiRecommendation] = useState<RbacAiRecommendation | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const [newRoleInput, setNewRoleInput] = useState('');
  const [newResourceInput, setNewResourceInput] = useState('');

  useEffect(() => {
    if (rawPersonaText === lastEmittedRef.current) return;
    const parsed = parseRbacFromMarkdown(rawPersonaText);
    if (parsed) {
      setRoles(parsed.roles);
      setResources(parsed.resources);
      setAuthFlags(parsed.authFlags);
    } else if (!stripHtmlToPlainText(rawPersonaText)) {
      setRoles([]);
      setResources([]);
      setAuthFlags({ ...EMPTY_AUTH_FLAGS });
      setActivePresetId(null);
    }
  }, [rawPersonaText]);

  const formatPermCode = (p?: Record<RbacPermAction, boolean>): string => {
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
    nextRoles: RbacRoleDef[],
    nextResources: RbacResourceRow[],
    nextFlags: RbacAuthPolicyFlags
  ) => {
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

    if (nextRoles.length === 0 && nextResources.length === 0 && policies.length === 0) {
      lastEmittedRef.current = '';
      onInputChange(2, 'target_persona', '');
      setPlan({
        ...plan,
        metadata: {
          ...plan.metadata,
          projectOverview: {
            ...plan.metadata.projectOverview,
            target: '',
            targetAudience: '',
          },
        },
      });
      return;
    }

    const blocks: string[] = [];

    if (nextRoles.length > 0) {
      const roleLines = nextRoles.map(
        (r) => `- **${r.name}**: ${r.summary.trim() || pick({ ko: '서비스 이용자 역할', en: 'Service user role', ja: 'ロール', id: 'Peran layanan' })}`
      );
      blocks.push(
        `### ${pick({ ko: '서비스 이용자 종류 및 역할 (RBAC Roles)', en: 'Service User Types & Roles (RBAC)', ja: '利用者種別と役割 (RBAC)', id: 'Tipe & Peran Pengguna (RBAC)' })}`,
        ...roleLines
      );
    }

    if (nextRoles.length > 0 && nextResources.length > 0) {
      const header = `| ${pick({ ko: '기능 / 리소스', en: 'Resource', ja: '機能・リソース', id: 'Sumber Daya' })} | ${nextRoles.map((r) => r.name).join(' | ')} |`;
      const sep = `| :--- | ${nextRoles.map(() => ':---:').join(' | ')} |`;
      const rows = nextResources.map(
        (res) => `| ${res.name} | ${nextRoles.map((r) => formatPermCode(res.perms[r.id])).join(' | ')} |`
      );
      if (blocks.length > 0) blocks.push('');
      blocks.push(
        `### ${pick({ ko: '권한 매트릭스 (R:조회 · C:생성 · U:수정 · D:삭제 · A:승인)', en: 'Permission Matrix (R:Read · C:Create · U:Update · D:Delete · A:Approve)', ja: '権限マトリクス (R:閲覧·C:作成·U:更新·D:削除·A:承認)', id: 'Matriks Izin (R·C·U·D·A)' })}`,
        header,
        sep,
        ...rows
      );
    }

    if (policies.length > 0) {
      if (blocks.length > 0) blocks.push('');
      blocks.push(
        `### ${pick({ ko: '인증 및 보안 접근 정책', en: 'Auth & Access Policy', ja: '認証・アクセス方針', id: 'Kebijakan Akses & Autentikasi' })}`,
        policies.map((p) => `- ${p}`).join('\n')
      );
    }

    const markdown = blocks.join('\n');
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
    const found = allPresets.find((p) => p.id === presetId);
    if (!found) return;
    const clonedRoles = found.roles.map((r) => ({ ...r }));
    const clonedResources = found.resources.map((res) => ({
      ...res,
      perms: Object.fromEntries(
        Object.entries(res.perms).map(([k, v]) => [k, { ...v }])
      ),
    }));
    const hasAnyCurrentFlag = Object.values(authFlags).some(Boolean);
    const nextFlags = hasAnyCurrentFlag
      ? authFlags
      : found.defaultAuthFlags || {
          allowGuestBrowse: false,
          socialLogin: true,
          emailAuth: true,
          adminTwoFactor: true,
        };
    setRoles(clonedRoles);
    setResources(clonedResources);
    setAuthFlags(nextFlags);
    setActivePresetId(found.id);
    syncRbacToPlan(clonedRoles, clonedResources, nextFlags);
  };

  const handleClearMatrix = () => {
    if (isLocked) return;
    setRoles([]);
    setResources([]);
    setAuthFlags({ ...EMPTY_AUTH_FLAGS });
    setActivePresetId(null);
    syncRbacToPlan([], [], { ...EMPTY_AUTH_FLAGS });
  };

  const handleFillRegisterFromCurrent = () => {
    setNewPresetRolesText(roles.map((r) => r.name).join(', '));
    setNewPresetResourcesText(resources.map((r) => r.name).join(', '));
    setCaptureCurrentMatrix(true);
    setRegisterError(null);
  };

  const handleSaveCustomPreset = async () => {
    if (isLocked) return;
    const trimmedLabel = newPresetLabel.trim();
    if (!trimmedLabel) {
      setRegisterError(
        pick({
          ko: '유형 이름을 입력해 주세요.',
          en: 'Please enter a type name.',
          ja: '種別名を入力してください。',
          id: 'Masukkan nama tipe terlebih dahulu.',
        })
      );
      return;
    }

    const currentRoleStr = roles.map((r) => r.name).join(', ');
    const currentResStr = resources.map((r) => r.name).join(', ');
    const canReuseExactMatrix =
      captureCurrentMatrix &&
      roles.length > 0 &&
      newPresetRolesText.trim() === currentRoleStr.trim() &&
      newPresetResourcesText.trim() === currentResStr.trim();

    const created = canReuseExactMatrix
      ? buildCustomRbacPresetFromMatrix({
          label: trimmedLabel,
          description: newPresetDescription,
          roles,
          resources,
          defaultAuthFlags: authFlags,
        })
      : buildCustomRbacPresetFromText({
          label: trimmedLabel,
          rolesText: newPresetRolesText,
          resourcesText: newPresetResourcesText,
          description: newPresetDescription,
          defaultResourceFallbackLabel: pick({
            ko: '핵심 서비스 기능',
            en: 'Core Service Features',
            ja: '主要サービス機能',
            id: 'Fitur Layanan Inti',
          }),
        });

    if (!created) {
      setRegisterError(
        pick({
          ko: '최소 1개 이상의 역할 이름을 쉼표 또는 줄바꿈으로 입력해 주세요.',
          en: 'Enter at least one role name (comma or line separated).',
          ja: '役割名を1つ以上入力してください。',
          id: 'Masukkan minimal satu nama peran.',
        })
      );
      return;
    }

    const updated = await saveCustomRbacPreset(created);
    setCustomPresets(updated);
    setNewPresetLabel('');
    setNewPresetRolesText('');
    setNewPresetResourcesText('');
    setNewPresetDescription('');
    setCaptureCurrentMatrix(false);
    setRegisterError(null);
    setIsRegisterFormOpen(false);
  };

  const handleDeleteCustomPreset = async (presetId: string) => {
    const updated = await deleteCustomRbacPreset(presetId);
    setCustomPresets(updated);
    if (activePresetId === presetId) {
      setActivePresetId(null);
    }
  };

  const handleAddRole = () => {
    if (isLocked) return;
    const trimmed = newRoleInput.trim();
    if (!trimmed) return;
    const newRole: RbacRoleDef = {
      id: `role_${Date.now()}`,
      name: trimmed,
      summary: '',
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

  const handleUpdateRoleSummary = (roleId: string, summary: string) => {
    if (isLocked) return;
    const nextRoles = roles.map((r) => (r.id === roleId ? { ...r, summary } : r));
    setRoles(nextRoles);
    syncRbacToPlan(nextRoles, resources, authFlags);
  };

  const handleRemoveRole = (roleId: string) => {
    if (isLocked) return;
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
    const perms: Record<string, Record<RbacPermAction, boolean>> = {};
    roles.forEach((r, idx) => {
      perms[r.id] = idx === roles.length - 1 ? fullRbacActionSet() : { ...emptyRbacActionSet(), read: true };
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
    const nextResources = resources.filter((r) => r.id !== resId);
    setResources(nextResources);
    syncRbacToPlan(roles, nextResources, authFlags);
  };

  const handleTogglePerm = (resId: string, roleId: string, action: RbacPermAction) => {
    if (isLocked) return;
    const nextResources = resources.map((res) => {
      if (res.id !== resId) return res;
      const rolePerms = res.perms[roleId] || emptyRbacActionSet();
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

  const handleToggleAuthFlag = (key: keyof RbacAuthPolicyFlags) => {
    if (isLocked) return;
    const nextFlags = { ...authFlags, [key]: !authFlags[key] };
    setAuthFlags(nextFlags);
    syncRbacToPlan(roles, resources, nextFlags);
  };

  const actionMeta: Array<{ key: RbacPermAction; short: string; label: string; icon: React.ReactNode }> = [
    { key: 'read', short: 'R', label: pick({ ko: '조회', en: 'Read', ja: '閲覧', id: 'Baca' }), icon: <Eye size={12} /> },
    { key: 'create', short: 'C', label: pick({ ko: '등록', en: 'Create', ja: '作成', id: 'Buat' }), icon: <PlusCircle size={12} /> },
    { key: 'update', short: 'U', label: pick({ ko: '수정', en: 'Edit', ja: '更新', id: 'Ubah' }), icon: <Pencil size={12} /> },
    { key: 'delete', short: 'D', label: pick({ ko: '삭제', en: 'Delete', ja: '削除', id: 'Hapus' }), icon: <Trash2 size={12} /> },
    { key: 'approve', short: 'A', label: pick({ ko: '승인', en: 'Approve', ja: '承認', id: 'Setujui' }), icon: <CheckCircle2 size={12} /> },
  ];

  const handleAnalyzeWithAi = async () => {
    if (isLocked || isAnalyzingAi) return;
    setIsAnalyzingAi(true);
    setAiError(null);
    try {
      const recommendation = await analyzeAndRecommendRbacPreset({
        plan,
        formInputs,
        existingRoles: roles,
        existingResources: resources,
        availablePresets: allPresets,
        language,
      });
      setAiRecommendation(recommendation);
    } catch (err: any) {
      setAiError(
        err?.message ||
          pick({
            ko: 'AI 역할·권한 유형 분석 중 오류가 발생했습니다.',
            en: 'Failed to analyze RBAC recommendation with AI.',
            ja: 'AI 役割・権限分析中にエラーが発生しました。',
            id: 'Gagal menganalisis rekomendasi peran dengan AI.',
          })
      );
    } finally {
      setIsAnalyzingAi(false);
    }
  };

  const handleApplyAiRecommendation = () => {
    if (isLocked || !aiRecommendation) return;
    const clonedRoles = aiRecommendation.roles.map((r) => ({ ...r }));
    const clonedResources = aiRecommendation.resources.map((res) => ({
      ...res,
      perms: Object.fromEntries(
        Object.entries(res.perms).map(([k, v]) => [k, { ...v }])
      ),
    }));
    const nextFlags = { ...aiRecommendation.authFlags };
    setRoles(clonedRoles);
    setResources(clonedResources);
    setAuthFlags(nextFlags);
    setActivePresetId(null);
    syncRbacToPlan(clonedRoles, clonedResources, nextFlags);
    setAiRecommendation(null);
    setIsSamplePickerOpen(false);
  };

  const handleSaveAndApplyAiRecommendation = async () => {
    if (isLocked || !aiRecommendation) return;
    const created = buildCustomRbacPresetFromMatrix({
      label: aiRecommendation.recommendedTypeName,
      description: aiRecommendation.reasoning,
      roles: aiRecommendation.roles,
      resources: aiRecommendation.resources,
      defaultAuthFlags: aiRecommendation.authFlags,
    });
    if (created) {
      const updated = await saveCustomRbacPreset(created);
      setCustomPresets(updated);
      setActivePresetId(created.id);
    } else {
      setActivePresetId(null);
    }
    const clonedRoles = aiRecommendation.roles.map((r) => ({ ...r }));
    const clonedResources = aiRecommendation.resources.map((res) => ({
      ...res,
      perms: Object.fromEntries(
        Object.entries(res.perms).map(([k, v]) => [k, { ...v }])
      ),
    }));
    const nextFlags = { ...aiRecommendation.authFlags };
    setRoles(clonedRoles);
    setResources(clonedResources);
    setAuthFlags(nextFlags);
    syncRbacToPlan(clonedRoles, clonedResources, nextFlags);
    setAiRecommendation(null);
    setIsSamplePickerOpen(false);
  };

  const hasAnyData =
    roles.length > 0 ||
    resources.length > 0 ||
    Object.values(authFlags).some(Boolean);

  const sampleTriggerTip = isSamplePickerOpen
    ? pick({ ko: '샘플 선택 창 닫기', en: 'Close sample picker', ja: 'サンプル選択を閉じる', id: 'Tutup pemilih sampel' })
    : pick({ ko: '샘플 불러오기 (유형별 기본 역할 세트 선택 및 등록)', en: 'Load role preset samples or register a custom type', ja: 'サンプル読込（種別別セット選択・登録）', id: 'Muat sampel peran atau daftar tipe baru' });

  const aiRecommendTip = isAnalyzingAi
    ? pick({ ko: '입력 데이터 기반 AI 유형 분석 중...', en: 'Analyzing entered specs with AI...', ja: '入力データをAIで分析中...', id: 'Menganalisis data masukan dengan AI...' })
    : pick({ ko: '이전 챕터 입력 데이터를 분석해 서비스에 맞는 역할·권한 유형 추천 받기', en: 'Analyze your entered planning data and recommend an RBAC preset', ja: 'これまでの入力内容を分析して最適な役割・権限セットをAI推薦', id: 'Analisis data Anda untuk merekomendasikan tipe peran & izin' });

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

        {/* Header AI Recommend, Sample Loader & Reset Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
          <div
            role="button"
            tabIndex={isLocked || isAnalyzingAi ? -1 : 0}
            aria-disabled={isLocked || isAnalyzingAi}
            onClick={() => !isLocked && !isAnalyzingAi && handleAnalyzeWithAi()}
            onKeyDown={(e) => {
              if (!isLocked && !isAnalyzingAi && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                handleAnalyzeWithAi();
              }
            }}
            className={`inline-flex items-center gap-2.5 pl-3.5 pr-1.5 py-1.5 border transition-colors select-none outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
              isLocked || isAnalyzingAi ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
            } ${
              aiRecommendation
                ? 'border-[var(--theme-ink-strong)] bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                : 'border-[var(--theme-ink-strong)] bg-[var(--theme-btn-bg)] text-[var(--theme-btn-text)] hover:opacity-90'
            }`}
          >
            <span className="text-xs font-extrabold whitespace-nowrap">
              {isAnalyzingAi
                ? pick({ ko: 'AI 분석 중...', en: 'Analyzing...', ja: 'AI分析中...', id: 'Menganalisis...' })
                : pick({ ko: 'AI 유형 추천', en: 'AI Recommend', ja: 'AIタイプ推薦', id: 'Rekomendasi AI' })}
            </span>
            <Tooltip content={aiRecommendTip} position="bottom">
              <button
                type="button"
                disabled={isLocked || isAnalyzingAi}
                aria-label={aiRecommendTip}
                onClick={(e) => {
                  e.stopPropagation();
                  handleAnalyzeWithAi();
                }}
                className="w-7 h-7 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)] rounded-none cursor-pointer disabled:opacity-50"
              >
                {isAnalyzingAi ? <RefreshCw size={13} className="animate-spin" /> : <Sparkles size={13} />}
              </button>
            </Tooltip>
          </div>

          <div
            role="button"
            tabIndex={0}
            aria-expanded={isSamplePickerOpen}
            onClick={() => setIsSamplePickerOpen((prev) => !prev)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setIsSamplePickerOpen((prev) => !prev);
              }
            }}
            className={`inline-flex items-center gap-2.5 pl-3.5 pr-1.5 py-1.5 border transition-colors cursor-pointer select-none outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
              isSamplePickerOpen
                ? 'border-[var(--theme-ink-strong)] bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                : 'border-[var(--theme-ink-strong)] bg-[var(--theme-stage)] text-[var(--theme-ink-strong)] hover:bg-[var(--theme-canvas)]'
            }`}
          >
            <span className="text-xs font-extrabold whitespace-nowrap">
              {pick({
                ko: '샘플 불러오기',
                en: 'Load Sample',
                ja: 'サンプル読込',
                id: 'Muat Sampel',
              })}
            </span>
            <Tooltip content={sampleTriggerTip} position="bottom">
              <button
                type="button"
                aria-label={sampleTriggerTip}
                aria-expanded={isSamplePickerOpen}
                onClick={(e) => {
                  e.stopPropagation();
                  setIsSamplePickerOpen((prev) => !prev);
                }}
                className={`w-7 h-7 inline-flex items-center justify-center border rounded-none cursor-pointer transition-colors ${
                  isSamplePickerOpen
                    ? 'border-[var(--theme-active-text)]/30 bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)]'
                    : 'border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)]'
                }`}
              >
                <FolderDown size={13} />
              </button>
            </Tooltip>
          </div>

          {hasAnyData && !isLocked && (
            <Tooltip
              content={pick({
                ko: '역할·권한 매트릭스 비우기 (초기화)',
                en: 'Clear matrix & reset to empty',
                ja: 'マトリクスを初期化（空にする）',
                id: 'Kosongkan matriks',
              })}
              position="bottom"
            >
              <button
                type="button"
                onClick={handleClearMatrix}
                aria-label={pick({
                  ko: '역할·권한 매트릭스 비우기',
                  en: 'Clear matrix & reset to empty',
                  ja: 'マトリクスを初期化',
                  id: 'Kosongkan matriks',
                })}
                className="w-10 h-10 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-danger)] hover:border-[var(--theme-danger)] rounded-none cursor-pointer transition-colors"
              >
                <RotateCcw size={14} />
              </button>
            </Tooltip>
          )}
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

      {/* AI Recommendation Error Banner */}
      {aiError && (
        <div className="p-4 border border-[var(--theme-danger)] bg-[var(--theme-stage)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertTriangle size={15} className="text-[var(--theme-danger)] shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-extrabold text-[var(--theme-danger)]">
                {pick({
                  ko: 'AI 역할·권한 유형 추천을 실행하지 못했습니다',
                  en: 'Could not run AI RBAC recommendation',
                  ja: 'AI役割タイプ推薦を実行できませんでした',
                  id: 'Gagal menjalankan rekomendasi AI',
                })}
              </div>
              <p className="text-xs text-[var(--theme-ink-secondary)] leading-relaxed break-words">
                {aiError}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Tooltip
              content={pick({
                ko: 'AI 엔진 및 API 키 환경 설정 열기',
                en: 'Open AI engine & API key settings',
                ja: 'AIエンジン・APIキー設定を開く',
                id: 'Buka pengaturan mesin AI',
              })}
              position="top"
            >
              <button
                type="button"
                onClick={() => navigate('/settings?tab=engine')}
                aria-label={pick({
                  ko: 'AI 엔진 및 API 키 환경 설정 열기',
                  en: 'Open AI engine & API key settings',
                  ja: 'AIエンジン・APIキー設定を開く',
                  id: 'Buka pengaturan mesin AI',
                })}
                className="w-8 h-8 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] hover:border-[var(--theme-ink-strong)] rounded-none cursor-pointer"
              >
                <Settings size={13} />
              </button>
            </Tooltip>
            <Tooltip
              content={pick({ ko: '오류 알림 닫기', en: 'Dismiss alert', ja: '閉じる', id: 'Tutup' })}
              position="top"
            >
              <button
                type="button"
                onClick={() => setAiError(null)}
                aria-label={pick({ ko: '오류 알림 닫기', en: 'Dismiss alert', ja: '閉じる', id: 'Tutup' })}
                className="w-8 h-8 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] rounded-none cursor-pointer"
              >
                <X size={13} />
              </button>
            </Tooltip>
          </div>
        </div>
      )}

      {/* AI Recommendation Preview Card */}
      {aiRecommendation && (
        <div className="p-4 sm:p-5 border border-[var(--theme-ink-strong)] bg-[var(--theme-stage)] space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--theme-border-hairline)]">
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <Sparkles size={14} className="text-[var(--theme-ink-strong)] shrink-0" />
                <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--theme-ink-secondary)]">
                  {pick({
                    ko: 'AI 맞춤 역할 · 권한 추천 결과',
                    en: 'AI Tailored RBAC Recommendation',
                    ja: 'AI カスタム役割・権限推薦',
                    id: 'Rekomendasi RBAC AI',
                  })}
                </span>
                <span className="text-[11px] font-mono text-[var(--theme-ink-muted)] tabular-nums">
                  · {aiRecommendation.modelLabel}
                </span>
              </div>
              <h3 className="text-base font-extrabold text-[var(--theme-ink-strong)]">
                {aiRecommendation.recommendedTypeName}
              </h3>
              <p className="text-xs text-[var(--theme-ink-secondary)] leading-relaxed">
                {aiRecommendation.reasoning}
              </p>
              <div className="text-[11px] text-[var(--theme-ink-muted)] tabular-nums pt-0.5">
                {pick({
                  ko: `분석 반영: ${aiRecommendation.analyzedSignals.join(', ')} · 역할 ${aiRecommendation.roles.length}개 · 기능 ${aiRecommendation.resources.length}개`,
                  en: `Analyzed: ${aiRecommendation.analyzedSignals.join(', ')} · ${aiRecommendation.roles.length} roles · ${aiRecommendation.resources.length} rows`,
                  ja: `分析対象: ${aiRecommendation.analyzedSignals.join(', ')} · 役割 ${aiRecommendation.roles.length} · 機能 ${aiRecommendation.resources.length}`,
                  id: `Dianalisis: ${aiRecommendation.analyzedSignals.join(', ')} · ${aiRecommendation.roles.length} peran · ${aiRecommendation.resources.length} fitur`,
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div
                role="button"
                tabIndex={isLocked ? -1 : 0}
                aria-disabled={isLocked}
                onClick={() => !isLocked && handleApplyAiRecommendation()}
                onKeyDown={(e) => {
                  if (!isLocked && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    handleApplyAiRecommendation();
                  }
                }}
                className={`inline-flex items-center gap-2 pl-3 pr-1.5 py-1 border border-[var(--theme-ink-strong)] bg-[var(--theme-btn-bg)] text-[var(--theme-btn-text)] text-xs font-extrabold transition-opacity ${
                  isLocked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:opacity-90'
                }`}
              >
                <span className="whitespace-nowrap">
                  {pick({
                    ko: '매트릭스에 적용',
                    en: 'Apply to Matrix',
                    ja: 'マトリクスに適用',
                    id: 'Terapkan ke Matriks',
                  })}
                </span>
                <Tooltip
                  content={pick({
                    ko: '추천된 역할·권한 구성을 현재 매트릭스에 즉시 적용',
                    en: 'Apply recommended roles and matrix now',
                    ja: '推薦構成を現在のマトリクスへ適用',
                    id: 'Terapkan konfigurasi ini ke matriks',
                  })}
                  position="top"
                >
                  <button
                    type="button"
                    disabled={isLocked}
                    aria-label={pick({
                      ko: '추천된 역할·권한 구성을 현재 매트릭스에 즉시 적용',
                      en: 'Apply recommended roles and matrix now',
                      ja: '推薦構成を現在のマトリクスへ適用',
                      id: 'Terapkan konfigurasi ini ke matriks',
                    })}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleApplyAiRecommendation();
                    }}
                    className="w-6 h-6 inline-flex items-center justify-center bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] rounded-none cursor-pointer disabled:opacity-50"
                  >
                    <Check size={12} />
                  </button>
                </Tooltip>
              </div>

              <div
                role="button"
                tabIndex={isLocked ? -1 : 0}
                aria-disabled={isLocked}
                onClick={() => !isLocked && handleSaveAndApplyAiRecommendation()}
                onKeyDown={(e) => {
                  if (!isLocked && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    handleSaveAndApplyAiRecommendation();
                  }
                }}
                className={`inline-flex items-center gap-2 pl-3 pr-1.5 py-1 border border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] text-xs font-bold transition-colors ${
                  isLocked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-[var(--theme-stage)]'
                }`}
              >
                <span className="whitespace-nowrap">
                  {pick({
                    ko: '내 유형으로 저장 후 적용',
                    en: 'Save as Custom Type & Apply',
                    ja: 'マイ種別に保存して適用',
                    id: 'Simpan Tipe & Terapkan',
                  })}
                </span>
                <Tooltip
                  content={pick({
                    ko: '추천 결과를 내 유형 샘플로 저장하고 매트릭스에 적용',
                    en: 'Save this AI preset to custom types and apply',
                    ja: 'カスタム種別として保存し適用する',
                    id: 'Simpan sebagai tipe kustom lalu terapkan',
                  })}
                  position="top"
                >
                  <button
                    type="button"
                    disabled={isLocked}
                    aria-label={pick({
                      ko: '추천 결과를 내 유형 샘플로 저장하고 매트릭스에 적용',
                      en: 'Save this AI preset to custom types and apply',
                      ja: 'カスタム種別として保存し適用する',
                      id: 'Simpan sebagai tipe kustom lalu terapkan',
                    })}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSaveAndApplyAiRecommendation();
                    }}
                    className="w-6 h-6 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] text-[var(--theme-ink-strong)] rounded-none cursor-pointer disabled:opacity-50"
                  >
                    <BookmarkPlus size={12} />
                  </button>
                </Tooltip>
              </div>

              <Tooltip
                content={pick({ ko: '다시 분석하기', en: 'Re-analyze', ja: '再分析', id: 'Analisis ulang' })}
                position="top"
              >
                <button
                  type="button"
                  disabled={isLocked || isAnalyzingAi}
                  onClick={handleAnalyzeWithAi}
                  aria-label={pick({ ko: '다시 분석하기', en: 'Re-analyze', ja: '再分析', id: 'Analisis ulang' })}
                  className="w-8 h-8 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] hover:border-[var(--theme-ink-strong)] rounded-none cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={13} className={isAnalyzingAi ? 'animate-spin' : ''} />
                </button>
              </Tooltip>

              <Tooltip
                content={pick({ ko: 'AI 추천 결과 닫기', en: 'Dismiss AI recommendation', ja: '推薦を閉じる', id: 'Tutup rekomendasi' })}
                position="top"
              >
                <button
                  type="button"
                  onClick={() => setAiRecommendation(null)}
                  aria-label={pick({ ko: 'AI 추천 결과 닫기', en: 'Dismiss AI recommendation', ja: '推薦を閉じる', id: 'Tutup rekomendasi' })}
                  className="w-8 h-8 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:border-[var(--theme-ink-strong)] rounded-none cursor-pointer"
                >
                  <X size={13} />
                </button>
              </Tooltip>
            </div>
          </div>

          {/* Recommended Roles Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {aiRecommendation.roles.map((r) => (
              <div
                key={r.id}
                className="p-2.5 border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] space-y-0.5"
              >
                <div className="text-xs font-extrabold text-[var(--theme-ink-strong)]">{r.name}</div>
                {r.summary && (
                  <div className="text-[11px] text-[var(--theme-ink-secondary)] leading-snug">
                    {r.summary}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Compact Recommended Matrix Preview */}
          <div className="overflow-x-auto border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)]">
            <table className="w-full border-collapse text-left min-w-[460px]">
              <thead>
                <tr className="bg-[var(--theme-stage)] border-b border-[var(--theme-border-strong)]">
                  <th className="px-3 py-2 text-[11px] font-extrabold text-[var(--theme-ink-strong)]">
                    {pick({ ko: '추천 기능 / 리소스', en: 'Recommended Resource', ja: '推奨機能・リソース', id: 'Fitur Disarankan' })}
                  </th>
                  {aiRecommendation.roles.map((r) => (
                    <th
                      key={r.id}
                      className="px-2.5 py-2 text-[11px] font-extrabold text-[var(--theme-ink-strong)] text-center border-l border-[var(--theme-border-hairline)]"
                    >
                      {r.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--theme-border-hairline)]">
                {aiRecommendation.resources.map((res) => (
                  <tr key={res.id}>
                    <td className="px-3 py-2 text-[11px] font-bold text-[var(--theme-ink-strong)]">
                      {res.name}
                    </td>
                    {aiRecommendation.roles.map((r) => (
                      <td
                        key={`${res.id}-${r.id}`}
                        className="px-2.5 py-2 text-[11px] font-mono text-center text-[var(--theme-ink-secondary)] border-l border-[var(--theme-border-hairline)] tabular-nums"
                      >
                        {formatPermCode(res.perms[r.id])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Auth Flags Summary */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--theme-ink-secondary)]">
            <span className="font-bold text-[var(--theme-ink-strong)]">
              {pick({ ko: '추천 보안 정책:', en: 'Recommended Auth Policy:', ja: '推奨認証方針:', id: 'Kebijakan Disarankan:' })}
            </span>
            <span className="px-2 py-0.5 border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)]">
              {aiRecommendation.authFlags.allowGuestBrowse
                ? pick({ ko: '비회원 열람 허용', en: 'Guest Browse ON', ja: '未ログイン閲覧 ON', id: 'Tamu Boleh Lihat' })
                : pick({ ko: '비회원 열람 차단', en: 'Guest Browse OFF', ja: '未ログイン閲覧 OFF', id: 'Wajib Login' })}
            </span>
            {aiRecommendation.authFlags.socialLogin && (
              <span className="px-2 py-0.5 border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)]">
                {pick({ ko: '소셜 로그인', en: 'Social Login', ja: 'ソーシャルログイン', id: 'Login Sosial' })}
              </span>
            )}
            {aiRecommendation.authFlags.emailAuth && (
              <span className="px-2 py-0.5 border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)]">
                {pick({ ko: '이메일 가입', en: 'Email Auth', ja: 'メール認証', id: 'Email Auth' })}
              </span>
            )}
            {aiRecommendation.authFlags.adminTwoFactor && (
              <span className="px-2 py-0.5 border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)]">
                {pick({ ko: '관리자 2FA 필수', en: 'Admin 2FA', ja: '管理者 2FA', id: 'Admin 2FA' })}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Expandable Domain Role Preset Picker & Custom Type Registration */}
      {isSamplePickerOpen && (
        <div className="p-4 sm:p-5 border border-[var(--theme-ink-strong)] bg-[var(--theme-stage)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--theme-border-hairline)]">
            <div className="space-y-0.5 min-w-0">
              <div className="text-xs font-extrabold text-[var(--theme-ink-strong)]">
                {pick({
                  ko: '유형별 기본 역할 세트 불러오기',
                  en: 'Select a Domain Role Set Sample',
                  ja: '業種別基本役割セットの選択・登録',
                  id: 'Pilih Paket Peran Dasar per Tipe',
                })}
              </div>
              <div className="text-[11px] text-[var(--theme-ink-secondary)] tabular-nums">
                {pick({
                  ko: `기본 ${builtinPresets.length}개 · 사용자 등록 ${customPresets.length}개`,
                  en: `${builtinPresets.length} built-in · ${customPresets.length} custom`,
                  ja: `基本 ${builtinPresets.length}種 · ユーザー登録 ${customPresets.length}種`,
                  id: `${builtinPresets.length} bawaan · ${customPresets.length} kustom`,
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!isLocked && (
                <div
                  role="button"
                  tabIndex={isAnalyzingAi ? -1 : 0}
                  aria-disabled={isAnalyzingAi}
                  onClick={() => !isAnalyzingAi && handleAnalyzeWithAi()}
                  onKeyDown={(e) => {
                    if (!isAnalyzingAi && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      handleAnalyzeWithAi();
                    }
                  }}
                  className={`inline-flex items-center gap-2 pl-3 pr-1.5 py-1 border border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] text-xs font-bold text-[var(--theme-ink-strong)] transition-colors ${
                    isAnalyzingAi ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:bg-[var(--theme-stage)]'
                  }`}
                >
                  <span className="whitespace-nowrap">
                    {isAnalyzingAi
                      ? pick({ ko: 'AI 분석 중...', en: 'Analyzing...', ja: 'AI分析中...', id: 'Menganalisis...' })
                      : pick({ ko: 'AI 추천 받기', en: 'Ask AI Type', ja: 'AI推薦', id: 'Tanya AI' })}
                  </span>
                  <Tooltip content={aiRecommendTip} position="top">
                    <button
                      type="button"
                      disabled={isAnalyzingAi}
                      aria-label={aiRecommendTip}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAnalyzeWithAi();
                      }}
                      className="w-6 h-6 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] text-[var(--theme-ink-strong)] rounded-none cursor-pointer disabled:opacity-50"
                    >
                      {isAnalyzingAi ? <RefreshCw size={12} className="animate-spin" /> : <Sparkles size={12} />}
                    </button>
                  </Tooltip>
                </div>
              )}
              {!isLocked && (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setIsRegisterFormOpen((prev) => !prev);
                    setRegisterError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setIsRegisterFormOpen((prev) => !prev);
                      setRegisterError(null);
                    }
                  }}
                  className={`inline-flex items-center gap-2 pl-3 pr-1.5 py-1 border text-xs font-bold cursor-pointer transition-colors ${
                    isRegisterFormOpen
                      ? 'border-[var(--theme-ink-strong)] bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                      : 'border-[var(--theme-border-strong)] bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] hover:border-[var(--theme-ink-strong)]'
                  }`}
                >
                  <span className="whitespace-nowrap">
                    {pick({
                      ko: '새 유형 등록',
                      en: 'Register New Type',
                      ja: '新規種別を登録',
                      id: 'Daftar Tipe Baru',
                    })}
                  </span>
                  <Tooltip
                    content={pick({
                      ko: '새 역할 세트 유형 등록하기',
                      en: 'Register custom role preset type',
                      ja: 'カスタム役割セットを登録',
                      id: 'Daftarkan tipe peran kustom',
                    })}
                    position="top"
                  >
                    <button
                      type="button"
                      aria-label={pick({
                        ko: '새 역할 세트 유형 등록하기',
                        en: 'Register custom role preset type',
                        ja: 'カスタム役割セットを登録',
                        id: 'Daftarkan tipe peran kustom',
                      })}
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsRegisterFormOpen((prev) => !prev);
                        setRegisterError(null);
                      }}
                      className="w-6 h-6 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)] rounded-none cursor-pointer"
                    >
                      <Plus size={12} />
                    </button>
                  </Tooltip>
                </div>
              )}

              <Tooltip
                content={pick({
                  ko: '샘플 선택 닫기',
                  en: 'Close sample picker',
                  ja: '閉じる',
                  id: 'Tutup',
                })}
                position="top"
              >
                <button
                  type="button"
                  onClick={() => setIsSamplePickerOpen(false)}
                  aria-label={pick({
                    ko: '샘플 선택 닫기',
                    en: 'Close sample picker',
                    ja: '閉じる',
                    id: 'Tutup',
                  })}
                  className="w-8 h-8 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:border-[var(--theme-ink-strong)] rounded-none cursor-pointer"
                >
                  <X size={14} />
                </button>
              </Tooltip>
            </div>
          </div>

          {/* Custom Preset Type Registration Form */}
          {isRegisterFormOpen && !isLocked && (
            <div className="p-4 border border-[var(--theme-border-strong)] bg-[var(--theme-canvas)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--theme-border-hairline)]">
                <span className="text-xs font-extrabold text-[var(--theme-ink-strong)]">
                  {pick({
                    ko: '새 유형 등록 (로컬 IndexedDB에 영구 저장됨)',
                    en: 'Register Custom Role Set Type (Saved Locally)',
                    ja: '新規種別の登録（ローカル保存）',
                    id: 'Daftarkan Tipe Baru (Disimpan Lokal)',
                  })}
                </span>

                {roles.length > 0 && (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={handleFillRegisterFromCurrent}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleFillRegisterFromCurrent();
                      }
                    }}
                    className="inline-flex items-center gap-1.5 pl-2.5 pr-1 py-1 border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] hover:border-[var(--theme-ink-strong)] text-[11px] font-bold text-[var(--theme-ink-strong)] cursor-pointer"
                  >
                    <span>
                      {pick({
                        ko: '현재 매트릭스 불러와 채우기',
                        en: 'Fill from current matrix',
                        ja: '現在の設定から引用',
                        id: 'Isi dari matriks aktif',
                      })}
                    </span>
                    <Tooltip
                      content={pick({
                        ko: '현재 편집 중인 역할·기능 구성을 입력란에 채우기',
                        en: 'Populate fields from current matrix',
                        ja: '現在の構成を入力欄に反映',
                        id: 'Salin matriks saat ini ke formulir',
                      })}
                      position="top"
                    >
                      <button
                        type="button"
                        aria-label={pick({
                          ko: '현재 편집 중인 역할·기능 구성을 입력란에 채우기',
                          en: 'Populate fields from current matrix',
                          ja: '現在の構成を入力欄に反映',
                          id: 'Salin matriks saat ini ke formulir',
                        })}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleFillRegisterFromCurrent();
                        }}
                        className="w-5 h-5 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] rounded-none cursor-pointer"
                      >
                        <CopyPlus size={11} />
                      </button>
                    </Tooltip>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[var(--theme-ink-secondary)] block">
                    {pick({ ko: '유형 이름 *', en: 'Type Name *', ja: '種別名 *', id: 'Nama Tipe *' })}
                  </label>
                  <input
                    type="text"
                    value={newPresetLabel}
                    onChange={(e) => {
                      setNewPresetLabel(e.target.value);
                      setRegisterError(null);
                    }}
                    placeholder={pick({
                      ko: '예: 병원 예약 · 진료 플랫폼, 교육 LMS',
                      en: 'e.g. Clinic Booking, EdTech LMS',
                      ja: '例: 医療予約プラットフォーム',
                      id: 'cth: Pemesanan Klinik, EdTech',
                    })}
                    className="w-full px-3 py-2 text-xs bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] outline-none rounded-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[var(--theme-ink-secondary)] block">
                    {pick({ ko: '유형 설명 (선택)', en: 'Description (Optional)', ja: '説明（任意）', id: 'Deskripsi (Opsional)' })}
                  </label>
                  <input
                    type="text"
                    value={newPresetDescription}
                    onChange={(e) => setNewPresetDescription(e.target.value)}
                    placeholder={pick({
                      ko: '예: 환자-의료진-원장 권한 분리 기본 세트',
                      en: 'e.g. Patient, staff, and clinic director role set',
                      ja: '例: 患者・スタッフ・院長向けの権限構成',
                      id: 'cth: Pemisahan akses pasien dan staf',
                    })}
                    className="w-full px-3 py-2 text-xs bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] outline-none rounded-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[var(--theme-ink-secondary)] block">
                    {pick({
                      ko: '기본 역할 목록 (쉼표 또는 줄바꿈 구분) *',
                      en: 'Roles (comma or line separated) *',
                      ja: '役割一覧（カンマまたは改行区切り）*',
                      id: 'Daftar Peran (pisahkan koma/baris) *',
                    })}
                  </label>
                  <input
                    type="text"
                    value={newPresetRolesText}
                    onChange={(e) => {
                      setNewPresetRolesText(e.target.value);
                      setCaptureCurrentMatrix(false);
                      setRegisterError(null);
                    }}
                    placeholder={pick({
                      ko: '예: 비회원, 환자, 간호사, 원장',
                      en: 'e.g. Guest, Patient, Nurse, Director',
                      ja: '例: ゲスト, 患者, 看護師, 院長',
                      id: 'cth: Tamu, Pasien, Perawat, Dokter',
                    })}
                    className="w-full px-3 py-2 text-xs bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] outline-none rounded-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[var(--theme-ink-secondary)] block">
                    {pick({
                      ko: '기능 / 리소스 항목 (쉼표 구분 · 선택)',
                      en: 'Feature / Resource Rows (comma separated)',
                      ja: '機能・リソース項目（カンマ区切り・任意）',
                      id: 'Fitur / Sumber Daya (Opsional)',
                    })}
                  </label>
                  <input
                    type="text"
                    value={newPresetResourcesText}
                    onChange={(e) => {
                      setNewPresetResourcesText(e.target.value);
                      setCaptureCurrentMatrix(false);
                    }}
                    placeholder={pick({
                      ko: '예: 진료 예약, 전자 차트, 처방 발급, 수납 정산',
                      en: 'e.g. Appointments, Chart, Prescriptions, Billing',
                      ja: '例: 診療予約, 電子カルテ, 精算',
                      id: 'cth: Janji Temu, Rekam Medis, Tagihan',
                    })}
                    className="w-full px-3 py-2 text-xs bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] outline-none rounded-none"
                  />
                </div>
              </div>

              {registerError && (
                <p className="text-[11px] font-bold text-[var(--theme-danger)]">
                  {registerError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <Tooltip
                  content={pick({ ko: '취소', en: 'Cancel', ja: 'キャンセル', id: 'Batal' })}
                  position="top"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setIsRegisterFormOpen(false);
                      setRegisterError(null);
                    }}
                    aria-label={pick({ ko: '유형 등록 취소', en: 'Cancel registration', ja: '登録キャンセル', id: 'Batal daftar' })}
                    className="w-8 h-8 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] rounded-none cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                </Tooltip>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={handleSaveCustomPreset}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSaveCustomPreset();
                    }
                  }}
                  className="inline-flex items-center gap-2 pl-3 pr-1.5 py-1 border border-[var(--theme-ink-strong)] bg-[var(--theme-btn-bg)] text-[var(--theme-btn-text)] text-xs font-extrabold cursor-pointer hover:opacity-90"
                >
                  <span>
                    {pick({ ko: '유형 등록', en: 'Save Type', ja: '種別を保存', id: 'Simpan Tipe' })}
                  </span>
                  <Tooltip
                    content={pick({
                      ko: '새 역할 세트 유형 저장',
                      en: 'Save custom role preset type',
                      ja: 'カスタム種別を保存',
                      id: 'Simpan tipe peran baru',
                    })}
                    position="top"
                  >
                    <button
                      type="button"
                      aria-label={pick({
                        ko: '새 역할 세트 유형 저장',
                        en: 'Save custom role preset type',
                        ja: 'カスタム種別を保存',
                        id: 'Simpan tipe peran baru',
                      })}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSaveCustomPreset();
                      }}
                      className="w-6 h-6 inline-flex items-center justify-center bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] rounded-none cursor-pointer"
                    >
                      <Check size={12} />
                    </button>
                  </Tooltip>
                </div>
              </div>
            </div>
          )}

          {/* Preset Type Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {allPresets.map((preset) => {
              const isApplied = activePresetId === preset.id;
              const presetIcon = preset.isCustom ? (
                <Bookmark size={13} />
              ) : preset.id === 'b2c-service' ? (
                <ShoppingBag size={13} />
              ) : preset.id === 'b2b-saas' ? (
                <Building2 size={13} />
              ) : (
                <MessageSquare size={13} />
              );

              const presetApplyTip = pick({
                ko: `${preset.label} 샘플 불러오기`,
                en: `Load ${preset.label} sample`,
                ja: `${preset.label} サンプル読込`,
                id: `Muat sampel ${preset.label}`,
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
                  className={`p-3.5 border text-left transition-colors outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] flex flex-col justify-between gap-2.5 ${
                    isLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                  } ${
                    isApplied
                      ? 'border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)]'
                      : 'border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] hover:border-[var(--theme-ink-strong)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--theme-ink-strong)]">
                        <span className="shrink-0">{presetIcon}</span>
                        <span className="truncate">{preset.label}</span>
                      </div>
                      <div className="text-[11px] text-[var(--theme-ink-muted)] tabular-nums">
                        {preset.isCustom
                          ? pick({ ko: '사용자 등록', en: 'Custom', ja: 'カスタム', id: 'Kustom' })
                          : pick({ ko: '기본 샘플', en: 'Built-in', ja: '基本', id: 'Bawaan' })}{' '}
                        ·{' '}
                        {pick({
                          ko: `역할 ${preset.roles.length}개 · 기능 ${preset.resources.length}개`,
                          en: `${preset.roles.length} roles · ${preset.resources.length} rows`,
                          ja: `役割 ${preset.roles.length} · 機能 ${preset.resources.length}`,
                          id: `${preset.roles.length} peran · ${preset.resources.length} fitur`,
                        })}
                        {isApplied && ` · ${pick({ ko: '적용됨', en: 'Applied', ja: '適用中', id: 'Aktif' })}`}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {preset.isCustom && !isLocked && (
                        <Tooltip
                          content={pick({
                            ko: `${preset.label} 유형 삭제`,
                            en: `Delete ${preset.label}`,
                            ja: `${preset.label} を削除`,
                            id: `Hapus ${preset.label}`,
                          })}
                          position="top"
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteCustomPreset(preset.id);
                            }}
                            aria-label={pick({
                              ko: `${preset.label} 유형 삭제`,
                              en: `Delete ${preset.label}`,
                              ja: `${preset.label} を削除`,
                              id: `Hapus ${preset.label}`,
                            })}
                            className="w-6 h-6 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] text-[var(--theme-ink-muted)] hover:text-[var(--theme-danger)] hover:border-[var(--theme-danger)] rounded-none cursor-pointer"
                          >
                            <Trash2 size={11} />
                          </button>
                        </Tooltip>
                      )}
                      <Tooltip content={presetApplyTip} position="top">
                        <button
                          type="button"
                          disabled={isLocked}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleApplyPreset(preset.id);
                          }}
                          aria-label={presetApplyTip}
                          className={`w-6 h-6 inline-flex items-center justify-center border rounded-none cursor-pointer disabled:opacity-50 ${
                            isApplied
                              ? 'border-[var(--theme-ink-strong)] bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                              : 'border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] text-[var(--theme-ink-strong)] hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)] hover:border-[var(--theme-ink-strong)]'
                          }`}
                        >
                          {isApplied ? <Check size={12} /> : <Plus size={12} />}
                        </button>
                      </Tooltip>
                    </div>
                  </div>

                  <p className="text-[11px] text-[var(--theme-ink-secondary)] leading-snug line-clamp-2">
                    {preset.description
                      ? `${preset.description} (${preset.roles.map((r) => r.name).join(' · ')})`
                      : preset.roles.map((r) => r.name).join(' · ')}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Section A: Service User Types Manager */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[18px] font-extrabold text-[var(--theme-ink-strong)] flex items-center gap-2">
            <Users size={17} />
            <span>
              {pick({
                ko: 'A. 서비스 이용자 종류',
                en: 'A. Service User Types',
                ja: 'A. サービス利用者種別',
                id: 'A. Jenis Pengguna Layanan',
              })}
            </span>
            <span className="text-xs font-mono text-[var(--theme-ink-muted)] tabular-nums">
              · {roles.length}
            </span>
          </h3>
        </div>

        {roles.length === 0 && (
          <p className="text-xs text-[var(--theme-ink-muted)]">
            {pick({
              ko: '현재 등록된 이용자 종류가 없습니다. 상단의 [AI 유형 추천] 또는 [샘플 불러오기]를 사용하거나 아래에서 이용자 종류를 직접 추가하세요.',
              en: 'No user types added yet. Use AI Recommend or Load Sample above, or add your first user type below.',
              ja: 'まだ利用者種別が登録されていません。上の「AIタイプ推薦」または「サンプル読込」を使うか、下で直接追加してください。',
              id: 'Belum ada jenis pengguna. Gunakan Rekomendasi AI, Muat Sampel, atau tambahkan di bawah.',
            })}
          </p>
        )}

        <div className="flex flex-wrap gap-2.5">
          {roles.map((role) => (
            <div
              key={role.id}
              className="flex items-center gap-2 px-3.5 py-2 border border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] rounded-none"
            >
              <span className="text-sm font-bold text-[var(--theme-ink-strong)]">{role.name}</span>
              <Tooltip
                content={pick({ ko: `${role.name} 삭제`, en: `Remove ${role.name}`, ja: `${role.name} 削除`, id: `Hapus ${role.name}` })}
                position="top"
              >
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => handleRemoveRole(role.id)}
                  className="p-1 text-[var(--theme-ink-muted)] hover:text-[var(--theme-danger)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed rounded-none"
                  aria-label={pick({ ko: `${role.name} 삭제`, en: `Remove ${role.name}`, ja: `${role.name} 削除`, id: `Hapus ${role.name}` })}
                >
                  <Trash2 size={13} />
                </button>
              </Tooltip>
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
              placeholder={pick({ ko: '새 이용자 종류 (예: 배송기사)', en: 'New user type (e.g. Courier)', ja: '新しい利用者種別', id: 'Jenis pengguna baru' })}
              className="px-3 py-2 text-xs bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] outline-none rounded-none w-48 disabled:opacity-60 disabled:cursor-not-allowed"
            />
            <Tooltip content={pick({ ko: '새 이용자 종류 추가', en: 'Add User Type', ja: '利用者種別を追加', id: 'Tambah Jenis Pengguna' })} position="top">
              <button
                type="button"
                disabled={isLocked}
                onClick={handleAddRole}
                aria-label={pick({ ko: '새 이용자 종류 추가', en: 'Add User Type', ja: '利用者種別を追加', id: 'Tambah Jenis Pengguna' })}
                className="w-8 h-8 bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] text-[var(--theme-btn-text)] hover:text-[var(--theme-hover-text)] inline-flex items-center justify-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0 rounded-none"
              >
                <Plus size={14} />
              </button>
            </Tooltip>
          </div>
        </div>
      </div>

      {/* Section B: Service User Roles Definition (Pre-permission Responsibility Split) */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[18px] font-extrabold text-[var(--theme-ink-strong)] flex items-center gap-2">
            <Users size={17} />
            <span>
              {pick({
                ko: 'B. 서비스 이용자 역할',
                en: 'B. Service User Roles',
                ja: 'B. サービス利用者の役割',
                id: 'B. Peran Pengguna Layanan',
              })}
            </span>
          </h3>
          <span className="text-xs text-[var(--theme-ink-secondary)]">
            {pick({
              ko: '하단(C)에서 세부 권한을 나누기 전, 각 이용자 종류별 담당 역할 정의',
              en: 'Define each user type’s core responsibility before assigning matrix permissions below',
              ja: '下表(C)で権限を割り振る前に、各利用者種別の担当役割を定義します',
              id: 'Tetapkan tanggung jawab tiap jenis pengguna sebelum membagi izin di bagian C',
            })}
          </span>
        </div>

        {roles.length === 0 ? (
          <div className="px-4 py-4 border border-dashed border-[var(--theme-border-strong)] bg-[var(--theme-stage)] text-xs text-[var(--theme-ink-secondary)]">
            {pick({
              ko: '위의 [A. 서비스 이용자 종류]에 이용자를 추가하면 각 이용자별 담당 역할과 책임 범위를 여기에 기록하고 하단(C)에서 세부 권한을 나눌 수 있습니다.',
              en: 'Add user types in Section A above to define their roles here before splitting permissions in Section C.',
              ja: '上の「A. サービス利用者種別」を追加すると、それぞれの役割をここで定義し下の(C)で権限を分割できます。',
              id: 'Tambahkan jenis pengguna pada Bagian A di atas untuk mendefinisikan perannya di sini.',
            })}
          </div>
        ) : (
          <div className="border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] divide-y divide-[var(--theme-border-hairline)]">
            {roles.map((role) => {
              const activeResourcesCount = resources.filter((res) => {
                const p = res.perms[role.id];
                return p && (p.read || p.create || p.update || p.delete || p.approve);
              }).length;
              return (
                <div
                  key={`role-def-${role.id}`}
                  className="p-3 sm:px-4 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4"
                >
                  <div className="sm:w-44 shrink-0 flex items-center justify-between sm:block">
                    <div className="text-xs font-extrabold text-[var(--theme-ink-strong)] truncate">
                      {role.name}
                    </div>
                    <div className="text-[11px] font-mono text-[var(--theme-ink-muted)] tabular-nums">
                      {resources.length > 0
                        ? pick({
                            ko: `권한 배분 ${activeResourcesCount}/${resources.length}개`,
                            en: `${activeResourcesCount}/${resources.length} rows granted`,
                            ja: `権限配分 ${activeResourcesCount}/${resources.length}`,
                            id: `${activeResourcesCount}/${resources.length} izin aktif`,
                          })
                        : pick({
                            ko: '하단 C에서 권한 배분',
                            en: 'Assign in C below',
                            ja: '下表Cで権限設定',
                            id: 'Atur di bagian C',
                          })}
                    </div>
                  </div>

                  <div className="flex-1 flex items-center gap-1.5 min-w-0">
                    <input
                      type="text"
                      value={role.summary}
                      disabled={isLocked}
                      onChange={(e) => handleUpdateRoleSummary(role.id, e.target.value)}
                      placeholder={pick({
                        ko: `${role.name}의 서비스 내 핵심 역할을 입력하세요 (예: 공문 작성 및 승인 요청)`,
                        en: `Describe ${role.name}’s core responsibility...`,
                        ja: `${role.name}の主な役割を入力してください`,
                        id: `Jelaskan peran utama ${role.name}...`,
                      })}
                      className="w-full px-3 py-2 text-xs bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] focus:bg-[var(--theme-canvas)] outline-none rounded-none disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                    {role.summary && !isLocked && (
                      <Tooltip
                        content={pick({
                          ko: `${role.name} 역할 설명 비우기`,
                          en: `Clear ${role.name} role description`,
                          ja: `${role.name} の役割説明をクリア`,
                          id: `Hapus deskripsi peran ${role.name}`,
                        })}
                        position="top"
                      >
                        <button
                          type="button"
                          onClick={() => handleUpdateRoleSummary(role.id, '')}
                          aria-label={pick({
                            ko: `${role.name} 역할 설명 비우기`,
                            en: `Clear ${role.name} role description`,
                            ja: `${role.name} の役割説明をクリア`,
                            id: `Hapus deskripsi peran ${role.name}`,
                          })}
                          className="w-8 h-8 shrink-0 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-muted)] hover:text-[var(--theme-danger)] hover:border-[var(--theme-danger)] rounded-none cursor-pointer"
                        >
                          <X size={12} />
                        </button>
                      </Tooltip>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Section C: Interactive RBAC Matrix */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-[18px] font-extrabold text-[var(--theme-ink-strong)] flex items-center gap-2">
            <Shield size={17} />
            <span>
              {pick({
                ko: 'C. 기능 · 데이터별 권한 매트릭스',
                en: 'C. Resource Permission Matrix',
                ja: 'C. 機能・データ別権限マトリクス',
                id: 'C. Matriks Izin Fitur',
              })}
            </span>
          </h3>
          <span className="text-xs text-[var(--theme-ink-secondary)]">
            {actionMeta.map((a) => `${a.short}:${a.label}`).join(' · ')}
          </span>
        </div>

        {roles.length === 0 || resources.length === 0 ? (
          <div className="p-6 border border-dashed border-[var(--theme-border-strong)] bg-[var(--theme-stage)] text-center space-y-3">
            <p className="text-xs text-[var(--theme-ink-secondary)] leading-relaxed max-w-xl mx-auto">
              {roles.length === 0 && resources.length === 0
                ? pick({
                    ko: '아직 권한 매트릭스 데이터가 비어 있습니다. 기본 샘플 없이 시작하거나 [AI 유형 추천] · [샘플 불러오기] 버튼으로 바로 시작할 수 있습니다.',
                    en: 'No sample data is preloaded. Start from scratch by adding user types & features, or click AI Recommend / Load Sample.',
                    ja: 'サンプルデータは未読込の状態です。「AIタイプ推薦」や「サンプル読込」から始めるか、種別と機能を直接追加してください。',
                    id: 'Belum ada data sampel. Mulai dari awal atau pilih lewat Rekomendasi AI / Muat Sampel.',
                  })
                : roles.length === 0
                ? pick({
                    ko: `기능 항목 ${resources.length}개가 추가되었습니다. 위의 [A. 서비스 이용자 종류]에서 이용자 종류를 1개 이상 추가하면 권한 체크 매트릭스가 표시됩니다.`,
                    en: `${resources.length} resource(s) added. Add at least one user type in Section A to configure permissions.`,
                  })
                : pick({
                    ko: `이용자 종류 ${roles.length}개가 추가되었습니다. 아래 입력창에서 기능/데이터 항목을 1개 이상 추가하면 권한 체크 매트릭스가 표시됩니다.`,
                    en: `${roles.length} user type(s) added. Add at least one feature/resource row below to configure permissions.`,
                  })}
            </p>
            <div className="flex flex-wrap justify-center gap-2.5">
              {!isLocked && (
                <div
                  role="button"
                  tabIndex={isAnalyzingAi ? -1 : 0}
                  aria-disabled={isAnalyzingAi}
                  onClick={() => !isAnalyzingAi && handleAnalyzeWithAi()}
                  onKeyDown={(e) => {
                    if (!isAnalyzingAi && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      handleAnalyzeWithAi();
                    }
                  }}
                  className={`inline-flex items-center gap-2 pl-3.5 pr-1.5 py-1.5 border border-[var(--theme-ink-strong)] bg-[var(--theme-btn-bg)] text-xs font-extrabold text-[var(--theme-btn-text)] transition-opacity ${
                    isAnalyzingAi ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:opacity-90'
                  }`}
                >
                  <span>
                    {isAnalyzingAi
                      ? pick({ ko: 'AI 분석 중...', en: 'Analyzing...', ja: 'AI分析中...', id: 'Menganalisis...' })
                      : pick({ ko: 'AI 유형 추천 받기', en: 'Recommend Type with AI', ja: 'AIでタイプを推薦', id: 'Rekomendasi AI' })}
                  </span>
                  <Tooltip content={aiRecommendTip} position="top">
                    <button
                      type="button"
                      disabled={isAnalyzingAi}
                      aria-label={aiRecommendTip}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAnalyzeWithAi();
                      }}
                      className="w-6 h-6 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] rounded-none cursor-pointer disabled:opacity-50"
                    >
                      {isAnalyzingAi ? <RefreshCw size={12} className="animate-spin" /> : <Sparkles size={12} />}
                    </button>
                  </Tooltip>
                </div>
              )}

              {!isSamplePickerOpen && (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setIsSamplePickerOpen(true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setIsSamplePickerOpen(true);
                    }
                  }}
                  className="inline-flex items-center gap-2 pl-3.5 pr-1.5 py-1.5 border border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)] text-xs font-extrabold text-[var(--theme-ink-strong)] transition-colors cursor-pointer"
                >
                  <span>
                    {pick({
                      ko: '샘플 불러오기',
                      en: 'Load Sample',
                      ja: 'サンプル読込',
                      id: 'Muat Sampel',
                    })}
                  </span>
                  <Tooltip content={sampleTriggerTip} position="top">
                    <button
                      type="button"
                      aria-label={sampleTriggerTip}
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsSamplePickerOpen(true);
                      }}
                      className="w-6 h-6 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] text-[var(--theme-ink-strong)] rounded-none cursor-pointer"
                    >
                      <FolderDown size={12} />
                    </button>
                  </Tooltip>
                </div>
              )}
            </div>
          </div>
        ) : (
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
                      const rolePerms = res.perms[role.id] || emptyRbacActionSet();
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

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

      {/* Section D: Access & Authentication Policy */}
      <div className="space-y-3 pt-4 border-t border-[var(--theme-border-hairline)]">
        <h3 className="text-[16px] font-extrabold text-[var(--theme-ink-strong)] flex items-center gap-2">
          <KeyRound size={16} />
          <span>
            {pick({
              ko: 'D. 로그인 및 접근 보안 정책',
              en: 'D. Authentication & Access Policy',
              ja: 'D. 認証・アクセス方針',
              id: 'D. Kebijakan Login & Akses',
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
