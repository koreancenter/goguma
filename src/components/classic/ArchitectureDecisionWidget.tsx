import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Check, Cpu, Database, Lock, Plug, ShieldAlert, Circle } from 'lucide-react';
import { SitePlan, FormInputEntity } from '../../types';
import { useLanguage } from '../../contexts/LanguageContext';
import { stripHtmlToPlainText } from '../../lib/documentAttachmentParser';
import { TermBadge } from '../guide/TermBadge';
import { Tooltip } from '../guide/Tooltip';

interface ArchitectureDecisionWidgetProps {
  plan: SitePlan;
  setPlan: (plan: SitePlan) => void;
  formInputs?: Record<string, FormInputEntity>;
  onInputChange: (chapterId: number, sectionKey: string, text: string) => void;
  largeTextMode?: boolean;
  isLocked?: boolean;
}

type SyncMode = 'local_only' | 'managed_baas' | 'custom_backend';
type BudgetScale = 'free_mvp' | 'growth_saas' | 'enterprise_sla';
type SensitivityId = 'public_only' | 'pii_contact' | 'payments' | 'regulated_high';
type IntegrationId = 'social_auth' | 'pg_payment' | 'notifications' | 'maps_geo' | 'ai_proxy' | 'file_upload';

interface DecisionState {
  syncMode: SyncMode;
  budgetScale: BudgetScale;
  sensitivities: SensitivityId[];
  integrations: IntegrationId[];
}

export const ArchitectureDecisionWidget: React.FC<ArchitectureDecisionWidgetProps> = ({
  plan,
  setPlan,
  formInputs,
  onInputChange,
  largeTextMode = false,
  isLocked = false,
}) => {
  const { pick } = useLanguage();

  const rawStackInput = formInputs?.['7_stack_requirements']?.userRawInput || '';
  const rawSecurityInput = formInputs?.['7_data_sovereignty']?.userRawInput || '';
  const lastEmittedStackRef = useRef<string | null>(null);
  const lastEmittedSecRef = useRef<string | null>(null);

  const inferInitialState = (): DecisionState => {
    const combined = `${stripHtmlToPlainText(rawStackInput)}\n${stripHtmlToPlainText(rawSecurityInput)}`.toLowerCase();

    let syncMode: SyncMode = 'managed_baas';
    if (combined.includes('indexeddb') || combined.includes('local-first') || combined.includes('로컬 전용')) {
      syncMode = 'local_only';
    } else if (combined.includes('custom backend') || combined.includes('자체 백엔드') || combined.includes('사내망')) {
      syncMode = 'custom_backend';
    }

    let budgetScale: BudgetScale = 'free_mvp';
    if (combined.includes('enterprise') || combined.includes('엔터프라이즈') || combined.includes('멀티 리전')) {
      budgetScale = 'enterprise_sla';
    } else if (combined.includes('growth') || combined.includes('성장기') || combined.includes('자동 확장')) {
      budgetScale = 'growth_saas';
    }

    const sensitivities: SensitivityId[] = [];
    if (combined.includes('pii') || combined.includes('연락처') || combined.includes('이메일')) sensitivities.push('pii_contact');
    if (combined.includes('결제') || combined.includes('payment') || combined.includes('환불')) sensitivities.push('payments');
    if (combined.includes('고위험') || combined.includes('의료') || combined.includes('계약서') || combined.includes('regulated')) {
      sensitivities.push('regulated_high');
    }
    if (sensitivities.length === 0) sensitivities.push('pii_contact');

    const integrations: IntegrationId[] = [];
    if (combined.includes('oauth') || combined.includes('소셜 로그인')) integrations.push('social_auth');
    if (combined.includes('pg') || combined.includes('stripe') || combined.includes('toss') || combined.includes('간편 결제')) {
      integrations.push('pg_payment');
    }
    if (combined.includes('fcm') || combined.includes('알림') || combined.includes('notification')) integrations.push('notifications');
    if (combined.includes('maps') || combined.includes('지도')) integrations.push('maps_geo');
    if (combined.includes('gemini') || combined.includes('ai')) integrations.push('ai_proxy');
    if (combined.includes('storage') || combined.includes('파일') || combined.includes('s3')) integrations.push('file_upload');

    return { syncMode, budgetScale, sensitivities, integrations };
  };

  const [decision, setDecision] = useState<DecisionState>(inferInitialState);

  useEffect(() => {
    if (rawStackInput === lastEmittedStackRef.current && rawSecurityInput === lastEmittedSecRef.current) {
      return;
    }
    if (rawStackInput || rawSecurityInput) {
      setDecision(inferInitialState());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawStackInput, rawSecurityInput]);

  const formType = plan.metadata?.appProfile?.formType || (plan.metadata?.platform === 'APP' ? 'mobile_hybrid' : 'web_responsive');

  const frontendRecommendation = useMemo(() => {
    switch (formType) {
      case 'mobile_hybrid':
        return 'React Native (Expo) + TypeScript + NativeWind';
      case 'mobile_native':
        return 'SwiftUI (iOS) / Kotlin Jetpack Compose (Android)';
      case 'desktop_app':
        return 'Tauri / Electron + React (TypeScript) + Tailwind CSS';
      case 'web_pwa':
        return 'React (Vite + TypeScript) + Tailwind CSS + Service Worker PWA';
      default:
        return 'React (Vite / Next.js + TypeScript) + Tailwind CSS';
    }
  }, [formType]);

  const syncDecisionToBundle = (next: DecisionState) => {
    const dbLayer =
      next.syncMode === 'local_only'
        ? pick({
            ko: 'Local-First (IndexedDB / 브라우저 내장 저장소, 서버 DB 비용 0원)',
            en: 'Local-First (IndexedDB browser storage, zero DB hosting cost)',
            ja: 'Local-First (IndexedDB ローカル保存・サーバーDB費ゼロ)',
            id: 'Local-First (IndexedDB lokal browser, biaya server nol)',
          })
        : next.syncMode === 'managed_baas'
        ? pick({
            ko: 'Managed BaaS (Supabase PostgreSQL / Firebase Auth + Row-Level Security)',
            en: 'Managed BaaS (Supabase PostgreSQL / Firebase Auth + RLS)',
            ja: 'Managed BaaS (Supabase PostgreSQL / Firebase Auth)',
            id: 'Managed BaaS (Supabase PostgreSQL / Firebase Auth)',
          })
        : pick({
            ko: 'Custom Backend (Node.js Express REST API + PostgreSQL + Drizzle ORM)',
            en: 'Custom Backend (Node.js Express REST API + PostgreSQL + Drizzle ORM)',
            ja: 'Custom Backend (Node.js Express REST API + PostgreSQL)',
            id: 'Custom Backend (Node.js Express REST API + PostgreSQL)',
          });

    const hostingLayer =
      next.budgetScale === 'free_mvp'
        ? pick({
            ko: '서버리스 무료·저비용 티어 (Vercel / Cloud Run Scale-to-Zero)',
            en: 'Serverless Free / Low-Cost Tier (Vercel / Cloud Run Scale-to-Zero)',
            ja: 'サーバーレス無料・低コスト枠 (Vercel / Cloud Run)',
            id: 'Serverless Gratis / Hemat Biaya (Vercel / Cloud Run)',
          })
        : next.budgetScale === 'growth_saas'
        ? pick({
            ko: '성장기 자동 확장 컨테이너 + 관리형 PostgreSQL + 글로벌 CDN',
            en: 'Auto-scaling Containers + Managed PostgreSQL + Global CDN',
            ja: '自動スケールコンテナ + マネージドPostgreSQL + CDN',
            id: 'Kontainer Auto-Scale + PostgreSQL Terkelola + CDN',
          })
        : pick({
            ko: '엔터프라이즈 멀티 리전 가용성 + 전용 DB + APM 모니터링 (SLA 99.95%)',
            en: 'Enterprise Multi-Region HA + Dedicated DB + APM Observability (99.95% SLA)',
            ja: 'エンタープライズ Multi-Region + 専用DB + APM監視 (SLA 99.95%)',
            id: 'Enterprise Multi-Region + DB Khusus + APM (SLA 99.95%)',
          });

    const integrationMap: Record<IntegrationId, string> = {
      social_auth: 'OAuth 2.0 / OIDC (Google, Kakao, Apple Sign-In)',
      pg_payment: 'PG Webhook & Idempotency Key (TossPayments / Stripe)',
      notifications: 'Transactional Email / Kakao Alimtalk / FCM Push',
      maps_geo: 'Maps JavaScript SDK & Geocoding API',
      ai_proxy: 'Server-Side Gemini API Proxy (/api/* SSE Streaming)',
      file_upload: 'Presigned URL Object Storage (Cloudflare R2 / AWS S3)',
    };

    const integrationLines =
      next.integrations.length > 0
        ? next.integrations.map((id) => `- ${integrationMap[id]}`)
        : [
            `- ${pick({
              ko: '외부 SDK 최소화 (기본 내장 웹 표준 API 우선 사용)',
              en: 'Minimal external SDKs (browser-native APIs preferred)',
              ja: '外部SDK最小化（Web標準API優先）',
              id: 'Minimal SDK eksternal (utamakan API standar web)',
            })}`,
          ];

    const stackMarkdown = [
      `- **Frontend UI**: ${frontendRecommendation}`,
      `- **Persistence & Auth**: ${dbLayer}`,
      `- **Hosting & Traffic Scale**: ${hostingLayer}`,
      '',
      `### ${pick({ ko: '연동 예정 외부 SDK · API 목록', en: 'Selected External Integrations', ja: '連携予定の外部SDK・API', id: 'Integrasi SDK Eksternal' })}`,
      ...integrationLines,
    ].join('\n');

    const securityChecklist: string[] = [
      `- **TLS 1.3 전송 암호화**: ${pick({ ko: '모든 클라이언트-서버 통신 HTTPS 강제', en: 'Enforce HTTPS/TLS 1.3 for all requests', ja: '全通信でHTTPS/TLS 1.3強制', id: 'Wajib HTTPS/TLS 1.3 untuk semua rute' })}`,
      `- **XSS 입력값 위생화 & OWASP 기본 점검**: ${pick({ ko: 'HTML 직접 삽입 금지, Zod 스키마 입력 검증 적용', en: 'Sanitize inputs with Zod, ban unsafe raw HTML injection', ja: 'Zod入力検証とサニタイズ徹底', id: 'Validasi input Zod & cegah injeksi HTML' })}`,
    ];

    if (next.sensitivities.includes('pii_contact')) {
      securityChecklist.push(
        `- **개인정보(PII) 최소 수집 · 마스킹**: ${pick({ ko: '연락처·이메일 로그 마스킹 및 탈퇴 시 즉시 파기', en: 'Mask PII in logs & support account deletion', ja: 'PIIのログマスキングおよび退会時削除対応', id: 'Masking PII di log & dukung penghapusan akun' })}`
      );
    }
    if (next.sensitivities.includes('payments')) {
      securityChecklist.push(
        `- **결제 무결성 (Payment Security)**: ${pick({ ko: '클라이언트 금액 조작 금지, 서버 측 PG 웹훅 서명 검증 & 중복 결제 방지', en: 'Server-side PG webhook verification & idempotency keys', ja: 'サーバー側で決済金額・Webhook署名を検証', id: 'Verifikasi webhook PG & harga di sisi server' })}`
      );
    }
    if (next.sensitivities.includes('regulated_high')) {
      securityChecklist.push(
        `- **고위험 민감정보 격리 (Strict Encryption & Audit)**: ${pick({ ko: '필드 단위 암호화 저장, 관리자 접근 감사 로그(Audit Trail) 영구 기록', en: 'Field-level encryption at rest & immutable admin audit trail', ja: 'カラム暗号化および管理者アクセス監査ログ記録', id: 'Enkripsi tingkat kolom & log audit akses admin' })}`
      );
    }
    if (next.integrations.includes('ai_proxy')) {
      securityChecklist.push(
        `- **AI API 키 서버 격리**: ${pick({ ko: 'API 키를 브라우저 코드에 노출하지 않고 서버 프록시(/api/*) 경유', en: 'Keep AI API keys strictly server-side behind /api/* routes', ja: 'AI APIキーはサーバー側プロキシ(/api/*)で保護', id: 'Simpan kunci API AI khusus di rute server /api/*' })}`
      );
    }

    const secMarkdown = securityChecklist.join('\n');

    lastEmittedStackRef.current = stackMarkdown;
    lastEmittedSecRef.current = secMarkdown;

    onInputChange(7, 'stack_requirements', stackMarkdown);
    onInputChange(7, 'data_sovereignty', secMarkdown);

    setPlan({
      ...plan,
      metadata: {
        ...plan.metadata,
        projectOverview: {
          ...plan.metadata.projectOverview,
          techStack: `${frontendRecommendation} · ${dbLayer}`,
        },
      },
      deploymentProfile: {
        mode: next.budgetScale === 'free_mvp' ? 'DEVELOPMENT' : 'PRODUCTION',
        region: plan.deploymentProfile?.region || 'ap-northeast-2',
        infraConfig: {
          provider:
            next.syncMode === 'local_only'
              ? 'Browser IndexedDB (Local-First)'
              : next.syncMode === 'managed_baas'
              ? 'Managed BaaS (Supabase / Firebase)'
              : 'Node.js + PostgreSQL',
          secretManagement: 'Server Environment Variables (.env)',
          budgetLimit:
            next.budgetScale === 'free_mvp'
              ? 'Free Tier / Scale-to-Zero'
              : next.budgetScale === 'growth_saas'
              ? '$20–$100 / mo'
              : 'Enterprise SLA',
        },
        adminAudit: plan.deploymentProfile?.adminAudit || {
          budgetCode: '',
          legalApproval: 'PENDING',
          institutionalSignOff: 'PENDING',
        },
      },
    });
  };

  const updateDecision = (updater: (prev: DecisionState) => DecisionState) => {
    if (isLocked) return;
    setDecision((prev) => {
      const next = updater(prev);
      syncDecisionToBundle(next);
      return next;
    });
  };

  const toggleSensitivity = (id: SensitivityId) => {
    updateDecision((prev) => {
      if (id === 'public_only') {
        return { ...prev, sensitivities: ['public_only'] };
      }
      const withoutPublic = prev.sensitivities.filter((s) => s !== 'public_only');
      const exists = withoutPublic.includes(id);
      const nextList = exists ? withoutPublic.filter((s) => s !== id) : [...withoutPublic, id];
      return {
        ...prev,
        sensitivities: nextList.length > 0 ? nextList : ['public_only'],
      };
    });
  };

  const toggleIntegration = (id: IntegrationId) => {
    updateDecision((prev) => ({
      ...prev,
      integrations: prev.integrations.includes(id)
        ? prev.integrations.filter((i) => i !== id)
        : [...prev.integrations, id],
    }));
  };

  return (
    <div className="space-y-10 text-[var(--theme-ink-primary)] font-sans">
      {/* Header */}
      <div className="space-y-1.5 pb-4 border-b border-[var(--theme-ink-strong)]">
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
              ko: '비개발자용 기술 스택 · 보안 의사결정 트리',
              en: 'Guided Tech Stack & Security Decision Tree',
              ja: '技術スタック・セキュリティ意思決定ツリー',
              id: 'Pohon Keputusan Stack Teknologi & Keamanan',
            })}
          </h2>
          <TermBadge termId="LocalFirst" />
          <TermBadge termId="PostgreSQL" />
          <TermBadge termId="OWASP" />
        </div>
        <p className={`text-[var(--theme-ink-secondary)] pl-9 ${largeTextMode ? 'text-[17px]' : 'text-[15px]'}`}>
          {pick({
            ko: '어려운 개발 프레임워크 이름을 몰라도 아래 4가지 질문에 답하면 내 서비스에 맞는 DB·보안·연동 규격이 자동 완성됩니다.',
            en: 'Answer 4 plain-language questions—no framework jargon needed—to generate the right database, hosting, and security spec.',
            ja: '専門用語を知らなくても4つの質問に答えるだけで、最適なDB・セキュリティ・連携仕様が自動確定します。',
            id: 'Jawab 4 pertanyaan sederhana untuk menentukan database, hosting, dan standar keamanan secara otomatis.',
          })}
        </p>
      </div>

      {isLocked && (
        <div className="px-4 py-3 border border-[var(--theme-border-strong)] bg-[var(--theme-stage)] text-xs font-bold text-[var(--theme-ink-secondary)] flex items-center gap-2">
          <Lock size={14} className="shrink-0" />
          <span>
            {pick({
              ko: 'Chapter 7이 Spec Lock 상태입니다. 잠금을 해제하면 데이터 저장소·예산 규모·보안·외부 연동 선택을 변경할 수 있습니다.',
              en: 'Chapter 7 is locked via Spec Lock. Unlock to modify persistence, hosting scale, security, or integration choices.',
            })}
          </span>
        </div>
      )}

      {/* Q1: Data Persistence & Multi-device Sync */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-[16px] font-extrabold text-[var(--theme-ink-strong)]">
          <Database size={16} />
          <span>
            {pick({
              ko: 'Q1. 사용자 로그인과 여러 기기 간 데이터 동기화가 필요한가요?',
              en: 'Q1. Do users need accounts & cross-device data sync?',
              ja: 'Q1. ログインと複数端末間のデータ同期が必要ですか？',
              id: 'Q1. Apakah perlu login & sinkronisasi antar perangkat?',
            })}
          </span>
          <TermBadge termId="IndexedDB" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              {
                id: 'local_only' as const,
                title: pick({ ko: '내 기기에서만 저장 (로그인 없음)', en: 'Device-Only (No Sign-In)', ja: '端末内のみ保存 (ログイン不要)', id: 'Lokal Perangkat (Tanpa Login)' }),
                desc: pick({ ko: 'IndexedDB 로컬 저장 · 서버 유지비 0원 · 오프라인 완벽 작동', en: 'IndexedDB local storage · $0 server cost · works offline', ja: 'IndexedDB保存・サーバー費ゼロ・オフライン対応', id: 'IndexedDB lokal · Biaya server nol · Offline penuh' }),
              },
              {
                id: 'managed_baas' as const,
                title: pick({ ko: '회원 로그인 + 클라우드 동기화 (표준)', en: 'User Accounts + Cloud DB (Recommended)', ja: '会員登録 + クラウド同期 (標準)', id: 'Akun Pengguna + Cloud DB (Disarankan)' }),
                desc: pick({ ko: 'Supabase/Firebase 기반 빠른 구축 · 소셜 로그인 · 기기 간 실시간 공유', en: 'Fast setup with Supabase/Firebase · social auth · live sync', ja: 'Supabase/Firebaseで高速構築・SNSログイン標準対応', id: 'Cepat dengan Supabase/Firebase · sinkronisasi real-time' }),
              },
              {
                id: 'custom_backend' as const,
                title: pick({ ko: '자체 서버 API + 전용 DB 구축', en: 'Custom Backend API + Dedicated DB', ja: '独自APIサーバー + 専用DB', id: 'Backend Kustom + DB Khusus' }),
                desc: pick({ ko: 'Node.js REST API + PostgreSQL · 사내망/특수 비즈니스 로직 완전 통제', en: 'Node.js REST API + PostgreSQL · full control for complex rules', ja: 'Node.js REST API + PostgreSQL・複雑ロジックに最適', id: 'Node.js REST API + PostgreSQL · kontrol penuh aturan bisnis' }),
              },
            ]
          ).map((opt) => {
            const active = decision.syncMode === opt.id;
            const optTip = active
              ? pick({ ko: `${opt.title} 선택됨`, en: `${opt.title} selected` })
              : pick({ ko: `${opt.title} 선택`, en: `Select ${opt.title}` });
            return (
              <div
                key={opt.id}
                role="radio"
                aria-checked={active}
                aria-disabled={isLocked}
                tabIndex={isLocked ? -1 : 0}
                onClick={() => !isLocked && updateDecision((p) => ({ ...p, syncMode: opt.id }))}
                onKeyDown={(e) => {
                  if (!isLocked && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    updateDecision((p) => ({ ...p, syncMode: opt.id }));
                  }
                }}
                className={`p-4 rounded-none border text-left space-y-1.5 transition-colors outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                  isLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                } ${
                  active
                    ? 'bg-[var(--theme-canvas)] border-2 border-[var(--theme-ink-strong)]'
                    : 'bg-[var(--theme-stage)] border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-extrabold text-[var(--theme-ink-strong)]">{opt.title}</span>
                  <Tooltip content={optTip} position="top">
                    <button
                      type="button"
                      disabled={isLocked}
                      aria-label={optTip}
                      aria-pressed={active}
                      onClick={(e) => {
                        e.stopPropagation();
                        updateDecision((p) => ({ ...p, syncMode: opt.id }));
                      }}
                      className={`w-6 h-6 rounded-none flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
                        active
                          ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border border-[var(--theme-ink-strong)]'
                          : 'bg-[var(--theme-canvas)] text-[var(--theme-ink-muted)] border border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)]'
                      }`}
                    >
                      {active ? <Check size={12} /> : <Circle size={10} />}
                    </button>
                  </Tooltip>
                </div>
                <p className="text-[11.5px] text-[var(--theme-ink-secondary)] leading-relaxed">{opt.desc}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Q2: Budget & Scale */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-[16px] font-extrabold text-[var(--theme-ink-strong)]">
          <Cpu size={16} />
          <span>
            {pick({
              ko: 'Q2. 초기 트래픽과 월간 서버 운영 예산 규모는 어느 정도인가요?',
              en: 'Q2. What is your expected traffic & monthly hosting budget?',
              ja: 'Q2. 初期トラフィックと月額運用予算の規模は？',
              id: 'Q2. Berapa skala trafik awal & anggaran hosting bulanan?',
            })}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              {
                id: 'free_mvp' as const,
                title: pick({ ko: 'MVP · 개인 (월 0원~저비용)', en: 'MVP / Early ($0–Low Tier)', ja: 'MVP・個人 (無料〜低予算)', id: 'MVP / Awal (Gratis–Hemat)' }),
                desc: pick({ ko: '사용량이 없을 때 비용이 0원으로 줄어드는 서버리스 무료 티어 우선 구성', en: 'Scale-to-zero serverless hosting with zero idle cost', ja: '待機コストゼロのサーバーレス無料枠を優先', id: 'Serverless hemat biaya tanpa beban saat sepi' }),
              },
              {
                id: 'growth_saas' as const,
                title: pick({ ko: '상용 비즈니스 (월 $20~$100)', en: 'Growth Business ($20–$100/mo)', ja: '商用成長期 (月$20〜$100)', id: 'Bisnis Tumbuh ($20–$100/bln)' }),
                desc: pick({ ko: '동시 접속자 증가에 맞춘 자동 확장 컨테이너, CDN 캐시 및 매일 자동 백업', en: 'Auto-scaling containers, global CDN & automated daily backups', ja: '自動スケール・CDN・日次自動バックアップ構成', id: 'Auto-scaling, CDN global & cadangan harian otomatis' }),
              },
              {
                id: 'enterprise_sla' as const,
                title: pick({ ko: '엔터프라이즈 · 대규모 SLA', en: 'Enterprise High-Availability SLA', ja: 'エンタープライズ SLA 99.95%', id: 'Enterprise SLA Ketersediaan Tinggi' }),
                desc: pick({ ko: '다중 리전 무중단 구성, 전용 데이터베이스 및 24/7 장애 경보 관제', en: 'Multi-region HA, dedicated DB clusters & 24/7 SLO alerting', ja: 'マルチリージョン無停止・専用DB・常時監視', id: 'Multi-region tanpa henti, DB khusus & pemantauan 24/7' }),
              },
            ]
          ).map((opt) => {
            const active = decision.budgetScale === opt.id;
            const optTip = active
              ? pick({ ko: `${opt.title} 선택됨`, en: `${opt.title} selected` })
              : pick({ ko: `${opt.title} 선택`, en: `Select ${opt.title}` });
            return (
              <div
                key={opt.id}
                role="radio"
                aria-checked={active}
                aria-disabled={isLocked}
                tabIndex={isLocked ? -1 : 0}
                onClick={() => !isLocked && updateDecision((p) => ({ ...p, budgetScale: opt.id }))}
                onKeyDown={(e) => {
                  if (!isLocked && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    updateDecision((p) => ({ ...p, budgetScale: opt.id }));
                  }
                }}
                className={`p-4 rounded-none border text-left space-y-1.5 transition-colors outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                  isLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                } ${
                  active
                    ? 'bg-[var(--theme-canvas)] border-2 border-[var(--theme-ink-strong)]'
                    : 'bg-[var(--theme-stage)] border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-extrabold text-[var(--theme-ink-strong)]">{opt.title}</span>
                  <Tooltip content={optTip} position="top">
                    <button
                      type="button"
                      disabled={isLocked}
                      aria-label={optTip}
                      aria-pressed={active}
                      onClick={(e) => {
                        e.stopPropagation();
                        updateDecision((p) => ({ ...p, budgetScale: opt.id }));
                      }}
                      className={`w-6 h-6 rounded-none flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
                        active
                          ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border border-[var(--theme-ink-strong)]'
                          : 'bg-[var(--theme-canvas)] text-[var(--theme-ink-muted)] border border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)]'
                      }`}
                    >
                      {active ? <Check size={12} /> : <Circle size={10} />}
                    </button>
                  </Tooltip>
                </div>
                <p className="text-[11.5px] text-[var(--theme-ink-secondary)] leading-relaxed">{opt.desc}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Q3: Data Sensitivity -> Auto-Security Checklist */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 flex-wrap text-[16px] font-extrabold text-[var(--theme-ink-strong)]">
          <ShieldAlert size={16} />
          <span>
            {pick({
              ko: 'Q3. 어떤 민감 데이터를 다루나요? (선택 시 07_SECURITY.md 보안 규칙 자동 활성화)',
              en: 'Q3. What sensitive data does your app handle? (Auto-configures 07_SECURITY.md)',
              ja: 'Q3. 扱う機密データの種類は？（07_SECURITY.md 要件を自動設定）',
              id: 'Q3. Data sensitif apa yang diproses? (Mengaktifkan aturan 07_SECURITY.md)',
            })}
          </span>
          <TermBadge termId="TLS" />
          <TermBadge termId="XSS" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {(
            [
              {
                id: 'public_only' as const,
                label: pick({ ko: '공개 콘텐츠 · 비민감 정보만 다룸', en: 'Public / non-sensitive content only', ja: '公開コンテンツのみ', id: 'Konten publik non-sensitif' }),
              },
              {
                id: 'pii_contact' as const,
                label: pick({ ko: '회원 이메일 · 전화번호 · 주소 등 개인정보(PII)', en: 'User email, phone number & address (PII)', ja: 'メール・電話番号等の個人情報 (PII)', id: 'Email, telepon & alamat pengguna (PII)' }),
              },
              {
                id: 'payments' as const,
                label: pick({ ko: '결제 · 정산 · 환불 금액 내역 포함', en: 'Payments, billing & refund records', ja: '決済・請求・返金履歴を含む', id: 'Mencakup pembayaran, tagihan & refund' }),
              },
              {
                id: 'regulated_high' as const,
                label: pick({ ko: '고위험 민감정보 (의료 · 금융 · 계약서류)', en: 'Highly regulated data (Health / Finance / Legal)', ja: '高機密データ (医療・金融・契約書)', id: 'Data sensitif tinggi (Kesehatan / Keuangan / Kontrak)' }),
              },
            ]
          ).map((item) => {
            const active = decision.sensitivities.includes(item.id);
            const itemTip = active
              ? pick({ ko: `${item.label} 해제`, en: `Disable: ${item.label}` })
              : pick({ ko: `${item.label} 선택`, en: `Enable: ${item.label}` });
            return (
              <div
                key={item.id}
                role="checkbox"
                aria-checked={active}
                aria-disabled={isLocked}
                tabIndex={isLocked ? -1 : 0}
                onClick={() => !isLocked && toggleSensitivity(item.id)}
                onKeyDown={(e) => {
                  if (!isLocked && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    toggleSensitivity(item.id);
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
                <Tooltip content={itemTip} position="top">
                  <button
                    type="button"
                    disabled={isLocked}
                    aria-label={itemTip}
                    aria-pressed={active}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSensitivity(item.id);
                    }}
                    className={`w-6 h-6 flex items-center justify-center border shrink-0 rounded-none cursor-pointer disabled:opacity-50 ${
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

      {/* Q4: External Integrations -> Auto SDK List */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 flex-wrap text-[16px] font-extrabold text-[var(--theme-ink-strong)]">
          <Plug size={16} />
          <span>
            {pick({
              ko: 'Q4. 필요한 외부 서비스 연동 기능을 모두 선택하세요 (SDK 자동 매핑)',
              en: 'Q4. Select required external integrations (auto-maps SDKs & APIs)',
              ja: 'Q4. 必要な外部連携を選択してください（SDK自動マッピング）',
              id: 'Q4. Pilih integrasi eksternal yang dibutuhkan (pemetaan SDK otomatis)',
            })}
          </span>
          <TermBadge termId="REST_API" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {(
            [
              {
                id: 'social_auth' as const,
                label: pick({ ko: '소셜 로그인 (구글/카카오/애플)', en: 'Social Login (OAuth)', ja: 'ソーシャルログイン', id: 'Login Sosial (OAuth)' }),
              },
              {
                id: 'pg_payment' as const,
                label: pick({ ko: '카드 · 간편 결제 (PG)', en: 'Card & Payment Gateway', ja: 'カード・オンライン決済', id: 'Gerbang Pembayaran' }),
              },
              {
                id: 'notifications' as const,
                label: pick({ ko: '알림톡 · 이메일 · 푸시 알림', en: 'Email / Push Alerts', ja: 'メール・プッシュ通知', id: 'Notifikasi Email / Push' }),
              },
              {
                id: 'maps_geo' as const,
                label: pick({ ko: '지도 · 위치 · 주소 검색', en: 'Maps & Address Search', ja: '地図・住所検索', id: 'Peta & Pencarian Alamat' }),
              },
              {
                id: 'ai_proxy' as const,
                label: pick({ ko: 'AI 요약 · 추천 · 이미지 생성', en: 'AI Summary / Generation', ja: 'AI要約・生成機能', id: 'Fitur Ringkasan / AI' }),
              },
              {
                id: 'file_upload' as const,
                label: pick({ ko: '사진 · 문서 파일 업로드', en: 'Image & File Uploads', ja: '画像・ファイル保存', id: 'Unggah File & Gambar' }),
              },
            ]
          ).map((item) => {
            const active = decision.integrations.includes(item.id);
            const itemTip = active
              ? pick({ ko: `${item.label} 해제`, en: `Remove: ${item.label}` })
              : pick({ ko: `${item.label} 추가`, en: `Add: ${item.label}` });
            return (
              <div
                key={item.id}
                role="checkbox"
                aria-checked={active}
                aria-disabled={isLocked}
                tabIndex={isLocked ? -1 : 0}
                onClick={() => !isLocked && toggleIntegration(item.id)}
                onKeyDown={(e) => {
                  if (!isLocked && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    toggleIntegration(item.id);
                  }
                }}
                className={`p-3 rounded-none border text-left text-xs font-bold flex items-center justify-between gap-2 transition-colors outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                  isLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                } ${
                  active
                    ? 'border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)]'
                    : 'border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] text-[var(--theme-ink-secondary)]'
                }`}
              >
                <span>{item.label}</span>
                <Tooltip content={itemTip} position="top">
                  <button
                    type="button"
                    disabled={isLocked}
                    aria-label={itemTip}
                    aria-pressed={active}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleIntegration(item.id);
                    }}
                    className={`w-5 h-5 flex items-center justify-center border shrink-0 rounded-none cursor-pointer disabled:opacity-50 ${
                      active
                        ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border-[var(--theme-ink-strong)]'
                        : 'bg-[var(--theme-canvas)] text-[var(--theme-ink-muted)] border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)]'
                    }`}
                  >
                    {active ? <Check size={11} /> : <Circle size={9} />}
                  </button>
                </Tooltip>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Deterministic Stack Summary */}
      <div className="p-4 sm:p-5 border border-[var(--theme-ink-strong)] bg-[var(--theme-stage)] space-y-2">
        <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--theme-ink-strong)]">
          <Lock size={13} />
          <span>
            {pick({
              ko: '현재 선택으로 자동 확정된 아키텍처 요약 (05_ARCH_CONSTITUTION · 07_SECURITY 반영)',
              en: 'Compiled Architecture Summary (synced to 05_ARCH_CONSTITUTION & 07_SECURITY)',
              ja: '選択に基づく確定アーキテクチャ要約（仕様書に自動反映）',
              id: 'Ringkasan Arsitektur Terkompilasi (tersinkron ke dokumen spesifikasi)',
            })}
          </span>
        </div>
        <div className="text-xs text-[var(--theme-ink-secondary)] leading-relaxed space-y-1">
          <div>
            <span className="font-bold text-[var(--theme-ink-strong)]">UI / Platform:</span> {frontendRecommendation}
          </div>
          <div>
            <span className="font-bold text-[var(--theme-ink-strong)]">Integrations:</span>{' '}
            {decision.integrations.length > 0
              ? decision.integrations.join(', ')
              : pick({ ko: '없음 (웹 표준 API 중심)', en: 'None (Standard Web APIs)', ja: 'なし', id: 'Tidak ada' })}
          </div>
        </div>
      </div>
    </div>
  );
};
