import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Plus,
  Trash2,
  CalendarRange,
  ShieldCheck,
  Layers,
  Rocket,
  SlidersHorizontal,
  Check,
  Lock,
  Users,
  AlertTriangle,
  Circle,
  Wrench,
  MessageSquare,
  Eye,
  Minus,
  X,
  Sparkles,
} from 'lucide-react';
import {
  SitePlan,
  FormInputEntity,
  WorkstreamRaciConfig,
  RaciRoleCode,
} from '../../types';
import { useLanguage } from '../../contexts/LanguageContext';
import { stripHtmlToPlainText } from '../../lib/documentAttachmentParser';
import { TermBadge } from '../guide/TermBadge';
import { Tooltip } from '../guide/Tooltip';
import RoadmapChart from '../preview/RoadmapChart';
import {
  DEFAULT_WORKSTREAM_AREAS,
  DEFAULT_RACI_CONFIG,
  COMPACT_SOLO_RACI_CONFIG,
  parseScheduleToGroupedTasks,
  resolveRaciConfig,
  serializeRaciMatrixToMarkdown,
  nextRaciCycle,
  validateRaciRow,
} from '../../lib/roadmapScheduleSerializer';

interface RoadmapInteractiveWidgetProps {
  plan: SitePlan;
  setPlan: (plan: SitePlan) => void;
  formInputs?: Record<string, FormInputEntity>;
  onInputChange: (chapterId: number, sectionKey: string, text: string) => void;
  largeTextMode?: boolean;
  isLocked?: boolean;
}

interface MilestoneRow {
  id: string;
  phaseCode: string;
  category: string;
  title: string;
  priority: 'P0' | 'P1' | 'P2';
  startMonth: number;
  endMonth: number;
  owner: string;
  deliverables: string;
  exitGate: string;
}

interface ReadinessGate {
  id: string;
  label: string;
  target: string;
  checked: boolean;
}

function cloneRaciConfig(cfg: WorkstreamRaciConfig): WorkstreamRaciConfig {
  return {
    roles: [...cfg.roles],
    rows: cfg.rows.map((r) => ({
      ...r,
      assignments: { ...r.assignments },
    })),
  };
}

export const RoadmapInteractiveWidget: React.FC<RoadmapInteractiveWidgetProps> = ({
  plan,
  setPlan,
  formInputs,
  onInputChange,
  largeTextMode = false,
  isLocked = false,
}) => {
  const { pick } = useLanguage();

  const presets = useMemo(
    () => [
      {
        id: 'workstream-5',
        label: pick({
          ko: '5대 영역별 병렬 개발 일정 (기획 · 디자인 · FE · BE · QA)',
          en: '5-Workstream Parallel Schedule (PM · Design · FE · BE · QA)',
          ja: '5大領域別並行開発スケジュール (企画・デザイン・FE・BE・QA)',
          id: 'Jadwal Paralel 5 Alur Kerja (PM · Desain · FE · BE · QA)',
        }),
        milestones: [
          {
            id: 'ws_pm',
            phaseCode: 'W1',
            category: '기획·PM',
            title: pick({
              ko: '요구사항 정의, RFC 승인 & API/DB 스펙 동결',
              en: 'PRD Sign-off, Tech RFC & API/Schema Freeze',
              ja: '要件定義・RFC承認＆API/DB仕様凍結',
              id: 'Persetujuan PRD, Tech RFC & Bekukan Skema',
            }),
            priority: 'P0' as const,
            startMonth: 1,
            endMonth: 2,
            owner: 'PM / Architect',
            deliverables: pick({
              ko: 'PRD 1.0, OpenAPI 3.1 계약, 우선순위 백로그',
              en: 'PRD 1.0, OpenAPI 3.1 contract, P0–P2 backlog',
              ja: 'PRD 1.0、OpenAPI 3.1契約、優先度バックログ',
              id: 'PRD 1.0, kontrak OpenAPI 3.1, backlog prioritas',
            }),
            exitGate: pick({
              ko: '아키텍처·보안 리뷰 100% 승인',
              en: '100% Arch & Security RFC Sign-off',
              ja: 'アーキテクチャ・セキュリティ承認完了',
              id: '100% Persetujuan RFC Arsitektur & Keamanan',
            }),
          },
          {
            id: 'ws_design',
            phaseCode: 'W2',
            category: 'UI·UX 디자인',
            title: pick({
              ko: '디자인 토큰 확정, 핵심 와이어프레임 & 접근성 시안',
              en: 'Design Tokens, Core Wireframes & WCAG AA Specs',
              ja: 'デザイントークン確定・主要ワイヤーフレーム設計',
              id: 'Token Desain, Wireframe Inti & Spesifikasi WCAG AA',
            }),
            priority: 'P0' as const,
            startMonth: 2,
            endMonth: 3,
            owner: 'Design Lead',
            deliverables: pick({
              ko: 'Figma 토큰셋, 첫 화면/내비게이션 프로토타입',
              en: 'Figma design tokens, first-screen & navigation kit',
              ja: 'Figmaトークン、トップ・ナビゲーション設計',
              id: 'Token desain Figma, kit layar utama & navigasi',
            }),
            exitGate: pick({
              ko: '디자인 시스템 핸드오프 & 대비비율 검증',
              en: 'Design System Hand-off & Contrast Verified',
              ja: 'デザインハンドオフ＆コントラスト検証完了',
              id: 'Serah Terima Sistem Desain & Kontras Terverifikasi',
            }),
          },
          {
            id: 'ws_fe',
            phaseCode: 'W3',
            category: '프론트엔드',
            title: pick({
              ko: '라우팅·상태 아키텍처, P0 화면 구현 & 반응형 UI',
              en: 'Routing, State Management, P0 Screens & Responsive UI',
              ja: 'ルーティング・状態管理・P0画面実装＆レスポンシブUI',
              id: 'Routing, Manajemen State, Layar P0 & UI Responsif',
            }),
            priority: 'P0' as const,
            startMonth: 3,
            endMonth: 6,
            owner: 'FE Lead',
            deliverables: pick({
              ko: '인증 플로우, 핵심 작업 화면, 빈/오류 상태 처리',
              en: 'Auth flow, core interactive views, empty/error states',
              ja: '認証フロー、主要画面、例外状態ハンドリング',
              id: 'Alur autentikasi, tampilan inti, state kosong/galat',
            }),
            exitGate: pick({
              ko: 'Core Web Vitals LCP < 1.8s · 빌드 에러 0건',
              en: 'Core Web Vitals LCP < 1.8s · 0 Build Errors',
              ja: 'LCP < 1.8s・ビルドエラー0件',
              id: 'LCP < 1.8s · 0 Galat Build',
            }),
          },
          {
            id: 'ws_be',
            phaseCode: 'W4',
            category: '백엔드·DB',
            title: pick({
              ko: '데이터 모델 마이그레이션, 인증·RBAC & 핵심 API',
              en: 'Schema Migration, Auth/RBAC & Core Business APIs',
              ja: 'DBマイグレーション・認証/RBAC・主要API実装',
              id: 'Migrasi Skema, Auth/RBAC & API Inti',
            }),
            priority: 'P0' as const,
            startMonth: 3,
            endMonth: 7,
            owner: 'BE Lead',
            deliverables: pick({
              ko: 'DB 스키마, JWT/세션 가드, 감사 로그 파이프라인',
              en: 'Database schema, session guards, audit logging',
              ja: 'DBスキーマ、セッション制御、監査ログ基盤',
              id: 'Skema DB, penjaga sesi, log audit',
            }),
            exitGate: pick({
              ko: 'P95 API 응답 < 200ms · 권한 격리 테스트 통과',
              en: 'P95 API < 200ms · RBAC Isolation Passed',
              ja: 'P95 API < 200ms・権限分離テスト合格',
              id: 'API P95 < 200ms · Isolasi RBAC Lulus',
            }),
          },
          {
            id: 'ws_qa',
            phaseCode: 'W5',
            category: 'QA·보안·배포',
            title: pick({
              ko: 'E2E/부하·보안 감사, Feature Flag 카나리 및 정식 오픈',
              en: 'E2E/Load/Security Audit, Canary Flag & GA Launch',
              ja: 'E2E/負荷/セキュリティ監査・カナリア公開・正式ローンチ',
              id: 'Audit E2E/Beban/Keamanan, Canary Flag & Rilis GA',
            }),
            priority: 'P0' as const,
            startMonth: 7,
            endMonth: 9,
            owner: 'QA / SRE',
            deliverables: pick({
              ko: 'E2E 스위트, OWASP 점검 리포트, Kill-Switch 롤백 런북',
              en: 'E2E suite, OWASP report, Kill-Switch rollback runbook',
              ja: 'E2Eテスト、OWASP診断、自動切り戻し手順書',
              id: 'Suite E2E, laporan OWASP, runbook rollback',
            }),
            exitGate: pick({
              ko: 'Sev-0/1 결함 0건 · 가용성 ≥ 99.9%',
              en: '0 Sev-0/1 Bugs · Availability >= 99.9%',
              ja: 'Sev-0/1不具合0件・稼働率 ≥ 99.9%',
              id: '0 Bug Sev-0/1 · Ketersediaan >= 99.9%',
            }),
          },
        ],
      },
      {
        id: 'web-saas',
        label: pick({
          ko: 'Web SaaS 단계별 마일스톤 (M0–M4)',
          en: 'Web SaaS Phased Milestones (M0–M4)',
          ja: 'Web SaaS 段階別 (M0–M4)',
          id: 'Tonggak Bertahap SaaS Web (M0–M4)',
        }),
        milestones: [
          {
            id: 'ms_0',
            phaseCode: 'M0',
            category: '기획·PM',
            title: pick({
              ko: 'PRD·Tech RFC 승인 & API/DB 스키마 동결',
              en: 'PRD & Tech RFC Sign-off · API/Schema Freeze',
              ja: 'PRD・Tech RFC承認 ＆ API/DBスキーマ凍結',
              id: 'Persetujuan PRD & RFC · Bekukan API/Skema',
            }),
            priority: 'P0' as const,
            startMonth: 1,
            endMonth: 2,
            owner: 'PM / Architect',
            deliverables: pick({
              ko: '시스템 RFC, OpenAPI 3.1 스펙, Figma 디자인 토큰 동결',
              en: 'System RFC, OpenAPI 3.1 contract, Figma token freeze',
              ja: 'システムRFC、OpenAPI 3.1契約、Figmaトークン確定',
              id: 'RFC Sistem, kontrak OpenAPI 3.1, penguncian token Figma',
            }),
            exitGate: pick({
              ko: '아키텍처·보안 리뷰 100% 승인',
              en: '100% Arch & Security RFC Sign-off',
              ja: 'アーキテクチャ・セキュリティレビュー承認完了',
              id: '100% Persetujuan RFC Arsitektur & Keamanan',
            }),
          },
          {
            id: 'ms_1',
            phaseCode: 'M1',
            category: '프론트엔드',
            title: pick({
              ko: '인증·RBAC 및 P0 핵심 워크플로우 (사내 도그푸딩)',
              en: 'Auth/RBAC & Core P0 Flows (Internal Dogfood)',
              ja: '認証/RBAC・P0主要フロー (社内ドッグフーディング)',
              id: 'Auth/RBAC & Alur Inti P0 (Dogfood Internal)',
            }),
            priority: 'P0' as const,
            startMonth: 3,
            endMonth: 5,
            owner: 'FE / BE Lead',
            deliverables: pick({
              ko: 'SSO 인증, 메인 CRUD 파이프라인, CI/CD 및 OpenTelemetry 수집',
              en: 'SSO auth, core CRUD pipeline, CI/CD & OpenTelemetry baseline',
              ja: 'SSO認証、主要CRUDパイプライン、CI/CD・計装基盤',
              id: 'SSO, pipeline CRUD inti, CI/CD & dasar telemetri',
            }),
            exitGate: pick({
              ko: 'E2E 해피패스 통과 · 빌드 에러 0건',
              en: 'Happy-Path E2E Passing · 0 Build Errors',
              ja: 'ハッピーパスE2E合格・ビルドエラー0件',
              id: 'E2E Happy-Path Lulus · 0 Error Build',
            }),
          },
          {
            id: 'ms_2',
            phaseCode: 'M2',
            category: '백엔드·DB',
            title: pick({
              ko: 'Feature Complete · 부하/보안 감사 & 접근성',
              en: 'Feature Complete · Load/Security Audit & WCAG AA',
              ja: 'Feature Complete・負荷/セキュリティ監査＆WCAG AA',
              id: 'Fitur Lengkap · Audit Beban/Keamanan & WCAG AA',
            }),
            priority: 'P0' as const,
            startMonth: 6,
            endMonth: 7,
            owner: 'QA / SecOps',
            deliverables: pick({
              ko: '에러/빈 상태 처리, k6 부하 테스트, OWASP 점검 및 WCAG AA 준수',
              en: 'Edge-case states, k6 load testing, OWASP & WCAG AA audit',
              ja: '例外状態処理、負荷テスト、OWASP診断・WCAG AA対応',
              id: 'Kasus tepi, uji beban k6, audit OWASP & WCAG AA',
            }),
            exitGate: pick({
              ko: 'Sev-0/1 결함 0건 · Web LCP < 1.8s',
              en: '0 Sev-0/1 Bugs · Web LCP < 1.8s',
              ja: 'Sev-0/1不具合0件・Web LCP < 1.8s',
              id: '0 Bug Sev-0/1 · Web LCP < 1.8s',
            }),
          },
          {
            id: 'ms_3',
            phaseCode: 'M3',
            category: 'QA·보안·배포',
            title: pick({
              ko: 'Feature Flag 점진 롤아웃 (1%→10%→50%→100%)',
              en: 'Feature-Flagged Canary Rollout (1%→10%→50%→100%)',
              ja: 'Feature Flag段階公開 (1%→10%→50%→100%)',
              id: 'Peluncuran Kenari Feature Flag (1%→10%→50%→100%)',
            }),
            priority: 'P0' as const,
            startMonth: 8,
            endMonth: 9,
            owner: 'SRE / Release',
            deliverables: pick({
              ko: '카나리 배포 게이트, Kill-Switch 자동 롤백, 온콜 SLO 대시보드',
              en: 'Canary rollout gates, Kill-Switch auto-rollback, on-call SLO alerts',
              ja: 'カナリアゲート、Kill-Switch自動切り戻し、オンコールSLO監視',
              id: 'Gerbang rilis kenari, Kill-Switch rollback otomatis, alarm SLO',
            }),
            exitGate: pick({
              ko: '가용성 ≥ 99.9% · 5xx 오류율 < 0.1%',
              en: 'Availability >= 99.9% · 5xx Rate < 0.1%',
              ja: '稼働率 ≥ 99.9%・5xxエラー率 < 0.1%',
              id: 'Ketersediaan >= 99.9% · Rasio 5xx < 0.1%',
            }),
          },
          {
            id: 'ms_4',
            phaseCode: 'M4',
            category: 'UI·UX 디자인',
            title: pick({
              ko: 'A/B 퍼널 실험 · P1/P2 기능 확장 & 성능 튜닝',
              en: 'A/B Funnel Experiments · P1/P2 Expansion',
              ja: 'A/B実験・P1/P2機能拡張＆パフォーマンス最適化',
              id: 'Eksperimen A/B · Perluasan Fitur P1/P2',
            }),
            priority: 'P1' as const,
            startMonth: 10,
            endMonth: 12,
            owner: 'Growth / Eng',
            deliverables: pick({
              ko: '전환율 A/B 테스트, 고급 분석/내보내기(P1), 엔터프라이즈 API(P2)',
              en: 'Conversion A/B tests, P1 advanced analytics/export, P2 webhooks',
              ja: '転換率A/Bテスト、P1高度分析/出力、P2外部Webhook拡張',
              id: 'Uji A/B konversi, analitik/ekspor P1, webhook P2',
            }),
            exitGate: pick({
              ko: '북극성 KPI 목표 +20% 달성',
              en: 'North Star KPI +20% Target Met',
              ja: 'North Star KPI 目標 +20% 達成',
              id: 'Target North Star KPI +20% Tercapai',
            }),
          },
        ],
      },
      {
        id: 'mobile-app',
        label: pick({
          ko: '모바일 앱 스토어 출시 (iOS/Android)',
          en: 'Mobile App Store Release (iOS/Android)',
          ja: 'モバイルアプリ公開 (iOS/Android)',
          id: 'Rilis Aplikasi Seluler (iOS/Android)',
        }),
        milestones: [
          {
            id: 'mb_0',
            phaseCode: 'M0',
            category: '기획·PM',
            title: pick({
              ko: '딥링크·오프라인 캐시 RFC 및 디자인 시스템 토큰 확정',
              en: 'Deep-Link, Offline Cache RFC & Mobile Design Tokens',
              ja: 'ディープリンク・オフラインRFC＆モバイルトークン確定',
              id: 'RFC Deep-Link, Cache Luring & Token Desain Seluler',
            }),
            priority: 'P0' as const,
            startMonth: 1,
            endMonth: 2,
            owner: 'Mobile Architect',
            deliverables: pick({
              ko: 'Universal Link 명세, 푸시 알림 토픽 구조, 네이티브 브릿지 규약',
              en: 'Universal Links spec, APNs/FCM payload schema, local persistence',
              ja: 'Universal Link仕様、APNs/FCMスキーマ、ローカルDB設計',
              id: 'Spesifikasi Universal Link, skema APNs/FCM, cache lokal',
            }),
            exitGate: pick({
              ko: '모바일 Tech RFC 승인 완료',
              en: 'Mobile Tech RFC Approved',
              ja: 'モバイルTech RFC承認完了',
              id: 'RFC Teknis Seluler Disetujui',
            }),
          },
          {
            id: 'mb_1',
            phaseCode: 'M1',
            category: '프론트엔드',
            title: pick({
              ko: '코어 네비게이션·생체인증 & 사내 TestFlight/Internal 트랙',
              en: 'Core Navigation, Biometrics & TestFlight/Play Internal',
              ja: 'コア画面遷移・生体認証 ＆ TestFlight社内配布',
              id: 'Navigasi Inti, Biometrik & TestFlight Internal',
            }),
            priority: 'P0' as const,
            startMonth: 3,
            endMonth: 5,
            owner: 'iOS / Android Lead',
            deliverables: pick({
              ko: '생체인증 온보딩, 주요 P0 탭 플로우, Crashlytics/Sentry 연동',
              en: 'Biometric onboarding, P0 tab flows, Crashlytics/Sentry telemetry',
              ja: '生体認証オンボディング、P0主要タブ、クラッシュ計測連携',
              id: 'Onboarding biometrik, alur P0, telemetri Crashlytics/Sentry',
            }),
            exitGate: pick({
              ko: 'Cold Start < 1.5s · 60fps 스크롤 유지',
              en: 'Cold Start < 1.5s · Sustained 60fps',
              ja: 'コールドスタート < 1.5s・60fps維持',
              id: 'Cold Start < 1.5s · Stabil 60fps',
            }),
          },
          {
            id: 'mb_2',
            phaseCode: 'M2',
            category: 'QA·보안·배포',
            title: pick({
              ko: '외부 Closed Beta(1,000명) & App Store/Play 심사 통과',
              en: 'Closed Beta (1k Users) & App Store / Play Review Pass',
              ja: 'クローズドBeta(1,000名) ＆ ストア審査通過',
              id: 'Beta Tertutup (1rb Pengguna) & Lolos Tinjauan Toko',
            }),
            priority: 'P0' as const,
            startMonth: 6,
            endMonth: 8,
            owner: 'Mobile QA / Privacy',
            deliverables: pick({
              ko: '프라이버시 매니페스트, 계정 삭제 플로우, 저속 네트워크/오프라인 복구 QA',
              en: 'Privacy nutrition labels, account deletion compliance, offline QA',
              ja: 'プライバシーラベル対応、アカウント削除義務対応、オフラインQA',
              id: 'Label privasi toko, alur hapus akun, QA koneksi lambat',
            }),
            exitGate: pick({
              ko: 'Crash-Free Users ≥ 99.8% · ANR < 0.1%',
              en: 'Crash-Free >= 99.8% · ANR < 0.1%',
              ja: 'Crash-Free率 ≥ 99.8%・ANR < 0.1%',
              id: 'Crash-Free >= 99.8% · ANR < 0.1%',
            }),
          },
          {
            id: 'mb_3',
            phaseCode: 'M3',
            category: '백엔드·DB',
            title: pick({
              ko: '스토어 단계 배포 (1%→5%→20%→100%) & Remote Config',
              en: 'Phased Store Rollout (1%→5%→20%→100%) & Remote Config',
              ja: 'ストア段階リリース (1%→5%→20%→100%)',
              id: 'Rilis Bertahap Toko (1%→5%→20%→100%) & Remote Config',
            }),
            priority: 'P0' as const,
            startMonth: 9,
            endMonth: 10,
            owner: 'Release Manager',
            deliverables: pick({
              ko: '강제 업데이트(Force Update) 게이트, 실시간 크래시 알람, 핫픽스 파이프라인',
              en: 'Force-update kill switch, crash spike halt rule, hotfix pipeline',
              ja: '強制アップデート機構、異常停止トリガー、ホットフィックス手順',
              id: 'Gerbang update paksa, aturan henti otomatis, pipeline hotfix',
            }),
            exitGate: pick({
              ko: '스토어 평점 ≥ 4.6 · 리텐션 D7 목표 충족',
              en: 'Store Rating >= 4.6 · D7 Retention Met',
              ja: 'ストア評価 ≥ 4.6・D7リテンション達成',
              id: 'Rating Toko >= 4.6 · Retensi D7 Tercapai',
            }),
          },
        ],
      },
    ],
    [pick]
  );

  const defaultGates = useMemo<ReadinessGate[]>(
    () => [
      {
        id: 'g_rfc',
        label: pick({
          ko: '아키텍처 RFC & 스키마 동결 승인',
          en: 'Architecture RFC & Schema Freeze',
          ja: '設計RFC＆スキーマ凍結承認',
          id: 'Persetujuan RFC & Bekukan Skema',
        }),
        target: 'M0 Exit Gate',
        checked: true,
      },
      {
        id: 'g_perf',
        label: pick({
          ko: 'Core Web Vitals / Crash-Free SLA 통과',
          en: 'Core Web Vitals / Crash-Free SLA',
          ja: 'Core Web Vitals / Crash-Free SLA',
          id: 'Core Web Vitals / SLA Crash-Free',
        }),
        target: 'LCP < 1.8s · P95 < 200ms',
        checked: true,
      },
      {
        id: 'g_sec',
        label: pick({
          ko: 'OWASP 보안·RBAC 권한 격리·WCAG AA 검증',
          en: 'OWASP Security, RBAC & WCAG AA Audit',
          ja: 'OWASP診断・RBAC権限・WCAG監査',
          id: 'Audit OWASP, Isolasi RBAC & WCAG AA',
        }),
        target: '0 Sev-0/1 Bugs',
        checked: true,
      },
      {
        id: 'g_canary',
        label: pick({
          ko: 'Feature Flag 카나리 & 60초 자동 롤백 런북',
          en: 'Canary Feature Flag & 60s Kill-Switch',
          ja: 'カナリア公開＆60秒自動ロールバック',
          id: 'Canary Feature Flag & Kill-Switch 60dtk',
        }),
        target: '5xx > 0.5% Auto-Revert',
        checked: true,
      },
    ],
    [pick]
  );

  const parseMilestonesFromInput = (rawHtml: string | undefined): MilestoneRow[] | null => {
    const plain = stripHtmlToPlainText(rawHtml || '');
    if (!plain) return null;

    const blocks = plain
      .split(/\n(?=\[[^\]:]+:)/)
      .map((b) => b.trim())
      .filter(Boolean);
    const parsed: MilestoneRow[] = [];

    for (const block of blocks) {
      const headerMatch = block.match(
        /^\[([^\]:]+):\s*([^\]]+)\]\s*(?:\(([^)]+)\))?\s*(.*?)\s*(?:\[([^\]]+)\])?\s*(?:\{([^}]*)\})?$/m
      );
      if (!headerMatch) continue;
      const phaseCode = headerMatch[1].trim();
      const title = headerMatch[2].trim();
      const metaParen = headerMatch[3]?.trim() || '';
      const inlineDeliverables = headerMatch[4]?.trim() || '';
      const rangeStr = headerMatch[5]?.trim() || '';
      const owner = headerMatch[6]?.trim() || 'Eng Lead';

      let priority: 'P0' | 'P1' | 'P2' = 'P0';
      let category = '기획·PM';
      if (metaParen) {
        if (metaParen.includes('P1')) priority = 'P1';
        else if (metaParen.includes('P2')) priority = 'P2';
        const cleaned = metaParen.replace(/^P[012](?:\s*[·|]\s*|\s+|$)/, '').trim();
        category = cleaned || category;
      }

      const monthNums = rangeStr.match(/\d+/g);
      const startMonth = monthNums?.[0]
        ? Math.max(1, Math.min(12, Number(monthNums[0])))
        : Math.min(12, parsed.length * 2 + 1);
      const endMonth = monthNums?.[1]
        ? Math.max(startMonth, Math.min(12, Number(monthNums[1])))
        : Math.min(12, startMonth + 1);

      const delivMatch = block.match(/-\s*Deliverables:\s*(.+)/i);
      const gateMatch = block.match(/-\s*Exit Gate:\s*(.+)/i);

      parsed.push({
        id: `ms_hyd_${parsed.length}`,
        phaseCode,
        category,
        title,
        priority,
        startMonth,
        endMonth,
        owner,
        deliverables: delivMatch?.[1]?.trim() || inlineDeliverables || '',
        exitGate: gateMatch?.[1]?.trim() || '',
      });
    }

    if (parsed.length > 0) return parsed;
    return null;
  };

  const parseMilestonesFromScheduleText = (scheduleText: string | undefined): MilestoneRow[] | null => {
    const grouped = parseScheduleToGroupedTasks(scheduleText || '');
    const entries = Object.entries(grouped);
    if (entries.length === 0) return null;

    const rows: MilestoneRow[] = [];
    entries.forEach(([category, tasks]) => {
      tasks.forEach((task) => {
        const idx = rows.length;
        const prefixMatch = task.name.match(/^([A-Za-z0-9_-]+)\s*·\s*(.+)$/);
        rows.push({
          id: `ms_sch_${idx}`,
          phaseCode: prefixMatch ? prefixMatch[1].trim() : `W${idx + 1}`,
          category,
          title: prefixMatch ? prefixMatch[2].trim() : task.name,
          priority: idx >= 4 ? 'P1' : 'P0',
          startMonth: Math.max(1, Math.min(12, task.startMonth + 1)),
          endMonth: Math.max(1, Math.min(12, task.endMonth + 1)),
          owner: task.owner || 'Core Team',
          deliverables: '',
          exitGate: '',
        });
      });
    });

    return rows.length > 0 ? rows : null;
  };

  const parseGatesFromInput = (rawHtml: string | undefined): ReadinessGate[] | null => {
    const plain = stripHtmlToPlainText(rawHtml || '');
    if (!plain) return null;

    const gateRegex =
      /^-\s*\[([xX ])\]\s*\*{0,2}([^*\n—]+?)\*{0,2}\s*(?:—\s*Target:\s*`?([^`\n]+)`?)?$/gm;
    const parsed: ReadinessGate[] = [];
    let match: RegExpExecArray | null;
    while ((match = gateRegex.exec(plain)) !== null) {
      parsed.push({
        id: `g_hyd_${parsed.length}`,
        label: match[2].trim(),
        target: match[3]?.trim() || 'Verified',
        checked: match[1].toLowerCase() === 'x',
      });
    }
    return parsed.length > 0 ? parsed : null;
  };

  const rawMilestonesInput = formInputs?.['8_milestone_phases']?.userRawInput || '';
  const rawRolloutInput = formInputs?.['8_rollout_readiness']?.userRawInput || '';
  const planScheduleText = plan.metadata?.projectOverview?.schedule || '';

  const [viewMode, setViewMode] = useState<'simple' | 'engineering'>('simple');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(() => {
    if (parseMilestonesFromInput(rawMilestonesInput) || parseMilestonesFromScheduleText(planScheduleText)) {
      return 'custom';
    }
    return 'workstream-5';
  });
  const [milestones, setMilestones] = useState<MilestoneRow[]>(() => {
    return (
      parseMilestonesFromInput(rawMilestonesInput) ||
      parseMilestonesFromScheduleText(planScheduleText) ||
      presets[0].milestones
    );
  });
  const [gates, setGates] = useState<ReadinessGate[]>(() => {
    return parseGatesFromInput(rawRolloutInput) || defaultGates;
  });
  const [raciConfig, setRaciConfig] = useState<WorkstreamRaciConfig>(() =>
    cloneRaciConfig(resolveRaciConfig(plan, rawRolloutInput))
  );
  const [newRoleInput, setNewRoleInput] = useState('');

  const lastEmittedMilestonesRef = useRef<string | null>(null);
  const lastEmittedRolloutRef = useRef<string | null>(null);
  const lastEmittedScheduleRef = useRef<string | null>(null);
  const lastEmittedRaciSigRef = useRef<string | null>(null);

  useEffect(() => {
    if (rawMilestonesInput === lastEmittedMilestonesRef.current) return;
    const parsed = parseMilestonesFromInput(rawMilestonesInput);
    if (parsed && parsed.length > 0) {
      setMilestones(parsed);
      setSelectedPresetId('custom');
    } else if (!rawMilestonesInput && planScheduleText && planScheduleText !== lastEmittedScheduleRef.current) {
      const fromSched = parseMilestonesFromScheduleText(planScheduleText);
      if (fromSched && fromSched.length > 0) {
        setMilestones(fromSched);
        setSelectedPresetId('custom');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawMilestonesInput, planScheduleText]);

  useEffect(() => {
    if (rawRolloutInput === lastEmittedRolloutRef.current) return;
    const parsed = parseGatesFromInput(rawRolloutInput);
    if (parsed && parsed.length > 0) {
      setGates(parsed);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawRolloutInput]);

  useEffect(() => {
    const resolved = resolveRaciConfig(plan, rawRolloutInput);
    const sig = JSON.stringify(resolved);
    if (sig === lastEmittedRaciSigRef.current) return;
    setRaciConfig(cloneRaciConfig(resolved));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan.metadata?.projectOverview?.workstreamRaci, rawRolloutInput]);

  const buildScheduleString = (rows: MilestoneRow[]): string =>
    rows
      .map((r) => {
        const cleanTitle = `${r.phaseCode} · ${r.title}`.replace(/[\[\]{}]/g, '').trim();
        const cleanCategory = r.category.replace(/:/g, ' ').trim() || '기타 영역';
        const cleanOwner = r.owner.replace(/[\[\]{}]/g, '').trim() || '담당 미정';
        return `${cleanCategory}: ${cleanTitle} [${r.startMonth} - ${r.endMonth}] {${cleanOwner}}`;
      })
      .join('\n');

  const syncRoadmapToBundle = (
    nextMilestones: MilestoneRow[],
    nextGates: ReadinessGate[],
    nextRaci: WorkstreamRaciConfig = raciConfig
  ) => {
    if (isLocked) return;
    const scheduleStr = buildScheduleString(nextMilestones);

    const phasesMarkdown = nextMilestones
      .map(
        (m) =>
          `[${m.phaseCode}: ${m.title}] (${m.priority} · ${m.category}) [${m.startMonth} - ${m.endMonth}] {${m.owner}}\n  - Deliverables: ${m.deliverables}\n  - Exit Gate: ${m.exitGate}`
      )
      .join('\n\n');

    const p0Items = nextMilestones.filter((m) => m.priority === 'P0').map((m) => `${m.phaseCode} ${m.title}`);
    const p1Items = nextMilestones.filter((m) => m.priority === 'P1').map((m) => `${m.phaseCode} ${m.title}`);
    const p2Items = nextMilestones.filter((m) => m.priority === 'P2').map((m) => `${m.phaseCode} ${m.title}`);

    const raciMd = serializeRaciMatrixToMarkdown(nextRaci);

    const readinessMarkdown = [
      '## Scope Tiering (Now / Next / Later)',
      `- P0 (Must-Ship Blocker): ${p0Items.join(', ') || 'Core Auth, P0 Flows, Rollback Guard'}`,
      `- P1 (Fast-Follow): ${p1Items.join(', ') || 'Analytics, Funnel Optimization, Localization'}`,
      `- P2 (Backlog): ${p2Items.join(', ') || 'Ecosystem Webhooks, AI Automation'}`,
      '',
      '## Launch Readiness Review (Go / No-Go Exit Criteria)',
      ...nextGates.map((g) => `- [${g.checked ? 'x' : ' '}] **${g.label}** — Target: \`${g.target}\``),
      ...(raciMd ? ['', raciMd] : []),
    ].join('\n');

    lastEmittedMilestonesRef.current = phasesMarkdown;
    lastEmittedRolloutRef.current = readinessMarkdown;
    lastEmittedScheduleRef.current = scheduleStr;
    lastEmittedRaciSigRef.current = JSON.stringify(nextRaci);

    onInputChange(8, 'milestone_phases', phasesMarkdown);
    onInputChange(8, 'rollout_readiness', readinessMarkdown);

    setPlan({
      ...plan,
      metadata: {
        ...plan.metadata,
        projectOverview: {
          ...plan.metadata.projectOverview,
          schedule: scheduleStr,
          workstreamRaci: cloneRaciConfig(nextRaci),
        },
      },
    });
  };

  const handleSelectPreset = (presetId: string) => {
    if (isLocked) return;
    const found = presets.find((p) => p.id === presetId);
    if (!found) return;
    setSelectedPresetId(presetId);
    setMilestones(found.milestones);
    syncRoadmapToBundle(found.milestones, gates, raciConfig);
  };

  const handleAddMilestone = (areaOverride?: string) => {
    if (isLocked) return;
    const nextIdx = milestones.length;
    const defaultArea =
      areaOverride ||
      DEFAULT_WORKSTREAM_AREAS[nextIdx % DEFAULT_WORKSTREAM_AREAS.length] ||
      '확장 단계';
    const ownerMap: Record<string, string> = {
      '기획·PM': 'PM / Architect',
      'UI·UX 디자인': 'UI/UX Designer',
      프론트엔드: 'FE Lead',
      '백엔드·DB': 'BE Lead',
      'QA·보안·배포': 'QA / SRE',
    };
    const newRow: MilestoneRow = {
      id: `ms_${Date.now()}`,
      phaseCode: areaOverride ? `W${nextIdx + 1}` : `M${nextIdx}`,
      category: defaultArea,
      title: areaOverride
        ? pick({
            ko: `${defaultArea} 핵심 구현 및 산출물 완료`,
            en: `${defaultArea} Core Execution & Deliverables`,
            ja: `${defaultArea} 主要実装・成果物完了`,
            id: `Eksekusi Inti ${defaultArea}`,
          })
        : pick({
            ko: `신규 마일스톤 ${nextIdx + 1}`,
            en: `New Milestone ${nextIdx + 1}`,
            ja: `新規マイルストーン ${nextIdx + 1}`,
            id: `Tonggak Baru ${nextIdx + 1}`,
          }),
      priority: 'P1',
      startMonth: Math.min(12, Math.max(1, (nextIdx % 5) * 2 + 1)),
      endMonth: Math.min(12, Math.max(2, (nextIdx % 5) * 2 + 3)),
      owner: ownerMap[defaultArea] || 'Eng Lead',
      deliverables: pick({
        ko: '핵심 산출물 및 테스트 커버리지 확보',
        en: 'Core deliverables and automated test coverage',
        ja: '主要成果物およびテストカバレッジ確保',
        id: 'Hasil utama dan cakupan pengujian otomatis',
      }),
      exitGate: pick({
        ko: '성능 SLA 및 QA 체크리스트 100% 통과',
        en: 'Performance SLA & QA Checklist 100% Passed',
        ja: '性能SLA・QAチェックリスト100%合格',
        id: 'SLA Performa & Daftar Periksa QA 100% Lulus',
      }),
    };
    const updated = [...milestones, newRow];
    setMilestones(updated);
    setSelectedPresetId('custom');
    syncRoadmapToBundle(updated, gates, raciConfig);
  };

  const handleUpdateMilestone = <K extends keyof MilestoneRow>(id: string, field: K, value: MilestoneRow[K]) => {
    if (isLocked) return;
    const updated = milestones.map((m) => (m.id === id ? { ...m, [field]: value } : m));
    setMilestones(updated);
    setSelectedPresetId('custom');
    syncRoadmapToBundle(updated, gates, raciConfig);
  };

  const handleDeleteMilestone = (id: string) => {
    if (isLocked || milestones.length <= 1) return;
    const updated = milestones.filter((m) => m.id !== id);
    setMilestones(updated);
    setSelectedPresetId('custom');
    syncRoadmapToBundle(updated, gates, raciConfig);
  };

  const handleToggleGate = (id: string) => {
    if (isLocked) return;
    const updated = gates.map((g) => (g.id === id ? { ...g, checked: !g.checked } : g));
    setGates(updated);
    syncRoadmapToBundle(milestones, updated, raciConfig);
  };

  const handleApplySimpleLaunchPreset = () => {
    if (isLocked) return;
    const simpleRows: MilestoneRow[] = [
      {
        id: 'simple_mvp',
        phaseCode: 'MVP',
        category: '기획·PM',
        title: pick({
          ko: '핵심 기능 1~2개만 담은 첫 번째 동작 버전 완성',
          en: 'Build working first version with 1–2 essential flows',
          ja: '中核機能に絞った最初の動くバージョンを完成',
          id: 'Bangun versi pertama dengan 1–2 alur utama',
        }),
        priority: 'P0',
        startMonth: 1,
        endMonth: 4,
        owner: 'Product Owner / Builder',
        deliverables: pick({
          ko: '로그인·핵심 화면·데이터 저장 연결',
          en: 'Sign-in, core screen, and working persistence',
          ja: 'ログイン・主要画面・データ保存連携',
          id: 'Login, layar inti & penyimpanan data',
        }),
        exitGate: pick({
          ko: '혼자서 처음부터 끝까지 막힘없이 테스트 통과',
          en: 'Full happy-path flow works end-to-end',
          ja: '最初から最後までエラーなく動作確認',
          id: 'Alur utama berjalan mulus dari awal ke akhir',
        }),
      },
      {
        id: 'simple_test',
        phaseCode: 'TEST',
        category: '프론트엔드',
        title: pick({
          ko: '실제 사용자 5~20명 초대 테스트 & 불편한 점 수정',
          en: 'Test with 5–20 real users & polish edge cases',
          ja: '実ユーザー5〜20名でのテスト・不具合改善',
          id: 'Uji coba dengan 5–20 pengguna & perbaikan',
        }),
        priority: 'P0',
        startMonth: 5,
        endMonth: 7,
        owner: 'Product Owner / QA',
        deliverables: pick({
          ko: '모바일 화면 점검, 안내 문구 개선, 개인정보·보안 확인',
          en: 'Mobile layout check, clearer copy, security check',
          ja: 'スマホ表示確認・文言改善・セキュリティ点検',
          id: 'Cek tampilan seluler, perbaikan teks & keamanan',
        }),
        exitGate: pick({
          ko: '치명적 오류 0건 및 테스터 만족도 확인',
          en: 'Zero blocking bugs & positive tester feedback',
          ja: '重大不具合0件・テスター承認完了',
          id: '0 bug kritikal & umpan balik positif',
        }),
      },
      {
        id: 'simple_open',
        phaseCode: 'LAUNCH',
        category: 'QA·보안·배포',
        title: pick({
          ko: '정식 서비스 공개 및 오류 모니터링 · 부가 기능 확장',
          en: 'Public launch, reliability alerts & P1 expansion',
          ja: '正式公開・監視体制稼働＆追加機能拡張',
          id: 'Rilis publik, pemantauan & ekspansi fitur',
        }),
        priority: 'P1',
        startMonth: 8,
        endMonth: 12,
        owner: 'Operations / Growth',
        deliverables: pick({
          ko: '실제 도메인 연결, 오류 즉시 알림, 사용량 통계 확인',
          en: 'Custom domain live, error alerts & usage analytics',
          ja: '独自ドメイン公開・障害通知・利用分析',
          id: 'Domain aktif, notifikasi galat & analitik penggunaan',
        }),
        exitGate: pick({
          ko: '문제 발생 시 즉시 이전 버전 복구 가능 상태 유지',
          en: 'Instant rollback safety net active',
          ja: '問題発生時に即時切り戻し可能な状態を維持',
          id: 'Jaring pengaman rollback instan aktif',
        }),
      },
    ];
    setSelectedPresetId('simple-3step');
    setMilestones(simpleRows);
    syncRoadmapToBundle(simpleRows, gates, raciConfig);
  };

  // --- RACI / RCI Handlers ---
  const handleApplyRaciPreset = (preset: 'standard' | 'compact') => {
    if (isLocked) return;
    const nextRaci = cloneRaciConfig(
      preset === 'compact' ? COMPACT_SOLO_RACI_CONFIG : DEFAULT_RACI_CONFIG
    );
    setRaciConfig(nextRaci);
    syncRoadmapToBundle(milestones, gates, nextRaci);
  };

  const handleCycleRaciCell = (rowId: string, role: string) => {
    if (isLocked) return;
    const nextRaci: WorkstreamRaciConfig = {
      ...raciConfig,
      rows: raciConfig.rows.map((r) => {
        if (r.id !== rowId) return r;
        const current = (r.assignments[role] || '-') as RaciRoleCode;
        return {
          ...r,
          assignments: {
            ...r.assignments,
            [role]: nextRaciCycle(current),
          },
        };
      }),
    };
    setRaciConfig(nextRaci);
    syncRoadmapToBundle(milestones, gates, nextRaci);
  };

  const handleUpdateRaciRowField = (
    rowId: string,
    field: 'workstream' | 'taskSummary',
    value: string
  ) => {
    if (isLocked) return;
    const nextRaci: WorkstreamRaciConfig = {
      ...raciConfig,
      rows: raciConfig.rows.map((r) => (r.id === rowId ? { ...r, [field]: value } : r)),
    };
    setRaciConfig(nextRaci);
    syncRoadmapToBundle(milestones, gates, nextRaci);
  };

  const handleAddRaciRow = () => {
    if (isLocked) return;
    const nextIdx = raciConfig.rows.length;
    const defaultStream =
      DEFAULT_WORKSTREAM_AREAS[nextIdx % DEFAULT_WORKSTREAM_AREAS.length] || `영역 ${nextIdx + 1}`;
    const assignments: Record<string, RaciRoleCode> = {};
    raciConfig.roles.forEach((role, rIdx) => {
      assignments[role] = rIdx === 0 ? 'A' : rIdx === nextIdx % raciConfig.roles.length ? 'R' : 'I';
    });
    const nextRaci: WorkstreamRaciConfig = {
      ...raciConfig,
      rows: [
        ...raciConfig.rows,
        {
          id: `raci_${Date.now()}`,
          workstream: defaultStream,
          taskSummary: pick({
            ko: '주요 산출물 및 검수 기준 입력',
            en: 'Key deliverables and acceptance criteria',
            ja: '主要成果物および検収基準',
            id: 'Hasil utama dan kriteria penerimaan',
          }),
          assignments,
        },
      ],
    };
    setRaciConfig(nextRaci);
    syncRoadmapToBundle(milestones, gates, nextRaci);
  };

  const handleDeleteRaciRow = (rowId: string) => {
    if (isLocked || raciConfig.rows.length <= 1) return;
    const nextRaci: WorkstreamRaciConfig = {
      ...raciConfig,
      rows: raciConfig.rows.filter((r) => r.id !== rowId),
    };
    setRaciConfig(nextRaci);
    syncRoadmapToBundle(milestones, gates, nextRaci);
  };

  const handleAddRaciRole = () => {
    if (isLocked) return;
    const trimmed = newRoleInput.trim();
    if (!trimmed || raciConfig.roles.includes(trimmed)) return;
    const nextRaci: WorkstreamRaciConfig = {
      roles: [...raciConfig.roles, trimmed],
      rows: raciConfig.rows.map((r) => ({
        ...r,
        assignments: {
          ...r.assignments,
          [trimmed]: 'I',
        },
      })),
    };
    setNewRoleInput('');
    setRaciConfig(nextRaci);
    syncRoadmapToBundle(milestones, gates, nextRaci);
  };

  const handleRemoveRaciRole = (roleToRemove: string) => {
    if (isLocked || raciConfig.roles.length <= 1) return;
    const nextRaci: WorkstreamRaciConfig = {
      roles: raciConfig.roles.filter((r) => r !== roleToRemove),
      rows: raciConfig.rows.map((r) => {
        const nextAssignments = { ...r.assignments };
        delete nextAssignments[roleToRemove];
        return { ...r, assignments: nextAssignments };
      }),
    };
    setRaciConfig(nextRaci);
    syncRoadmapToBundle(milestones, gates, nextRaci);
  };

  const currentSchedulePreview = useMemo(() => buildScheduleString(milestones), [milestones]);

  const raciCellBadgeClass = (code: RaciRoleCode) => {
    switch (code) {
      case 'R':
        return 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border-[var(--theme-ink-strong)] font-extrabold';
      case 'A':
        return 'bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] border-2 border-[var(--theme-ink-strong)] font-extrabold';
      case 'C':
        return 'bg-[var(--theme-subtle)] text-[var(--theme-ink-strong)] border border-[var(--theme-border-strong)] font-bold';
      case 'I':
        return 'bg-[var(--theme-canvas)] text-[var(--theme-ink-secondary)] border border-[var(--theme-border-hairline)] font-semibold';
      default:
        return 'bg-[var(--theme-stage)] text-[var(--theme-ink-muted)] border border-dashed border-[var(--theme-border-hairline)] font-mono';
    }
  };

  return (
    <div className="space-y-12 text-[var(--theme-ink-primary)] font-sans">
      <datalist id="workstream-area-options">
        {DEFAULT_WORKSTREAM_AREAS.map((area) => (
          <option key={area} value={area} />
        ))}
      </datalist>

      {isLocked && (
        <div className="p-4 bg-[var(--theme-stage)] border-2 border-[var(--theme-ink-strong)] flex items-center gap-3 text-xs sm:text-sm font-bold text-[var(--theme-ink-strong)]">
          <Lock size={16} className="shrink-0" />
          <span>
            {pick({
              ko: '사양 고정(Spec Lock) 상태입니다. 영역별 개발 일정표와 RACI 역할 분담표는 읽기 전용이며, 잠금을 해제하면 수정할 수 있습니다.',
              en: 'Spec Lock is active. Workstream schedule and RACI matrix are read-only until unlocked.',
              ja: '仕様固定（Spec Lock）中です。スケジュールとRACI表は読み取り専用です。',
              id: 'Spec Lock aktif. Jadwal & matriks RACI hanya-baca hingga dibuka kembali.',
            })}
          </span>
        </div>
      )}

      {/* Header + Dual View Toggle */}
      <div className="space-y-5 pb-5 border-b border-[var(--theme-ink-strong)]">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-[16px] sm:text-[18px] font-extrabold tabular-nums text-[var(--theme-ink-secondary)] tracking-[0.08em] shrink-0">
                03
              </span>
              <h2
                className={`font-extrabold text-[var(--theme-ink-strong)] tracking-[-0.02em] leading-snug ${
                  largeTextMode ? 'text-[26px] sm:text-[30px]' : 'text-[22px] sm:text-[26px]'
                }`}
              >
                {viewMode === 'simple'
                  ? pick({
                      ko: '영역별 개발 일정 & 3단계 출시 플래너',
                      en: 'Workstream Schedule & Simple Launch Planner',
                      ja: '領域別開発日程 ＆ 3段階公開プランナー',
                      id: 'Jadwal Alur Kerja & Perencana Rilis Sederhana',
                    })
                  : pick({
                      ko: '빅테크 표준 영역별 일정 · 마일스톤 · RACI 빌더',
                      en: 'Big-Tech Workstream Roadmap & RACI Builder',
                      ja: 'ビッグテック標準ロードマップ・RACIビルダー',
                      id: 'Penyusun Peta Jalan & RACI Standar Big-Tech',
                    })}
              </h2>
              <span className="text-[14px] font-bold font-mono text-[var(--theme-ink-secondary)]">
                02_roadmap.md
              </span>
            </div>
            <p className={`text-[var(--theme-ink-secondary)] pl-9 ${largeTextMode ? 'text-[17px]' : 'text-[15px]'}`}>
              {viewMode === 'simple'
                ? pick({
                    ko: '기획·디자인·프론트·백엔드·QA 영역별 일정과 담당자(DRI), RACI 역할 분담을 설정하면 02_roadmap.md와 간트 차트에 즉시 반영됩니다.',
                    en: 'Define workstream schedules, DRI owners, and RACI responsibilities to sync 02_roadmap.md and Gantt charts live.',
                    ja: '領域別スケジュール・担当者・RACI役割分担を設定すると、02_roadmap.mdとガントチャートに即時反映されます。',
                    id: 'Atur jadwal alur kerja, pemilik DRI, dan matriks RACI untuk sinkronisasi otomatis ke 02_roadmap.md dan bagan Gantt.',
                  })
                : pick({
                    ko: '표준 아키타입을 선택하거나 마일스톤(M0–M4), 영역별 일정, RACI 책임 매트릭스 및 출시 게이트를 편집하면 02_roadmap.md가 즉시 갱신됩니다.',
                    en: 'Customize M0–M4 milestones, workstream schedules, RACI assignments, and Launch Readiness Gates to sync 02_roadmap.md live.',
                    ja: 'M0–M4マイルストーン・領域別工程・RACI表・公開ゲートを編集すると02_roadmap.mdが即時同期されます。',
                    id: 'Sesuaikan tonggak M0–M4, jadwal alur kerja, RACI, dan gerbang rilis untuk sinkronisasi langsung ke 02_roadmap.md.',
                  })}
            </p>
          </div>

          <Tooltip content={pick({ ko: '영역별 일정 추가', en: 'Add Workstream', ja: '工程追加', id: 'Tambah Alur' })} position="left">
            <button
              type="button"
              disabled={isLocked}
              onClick={() => handleAddMilestone()}
              aria-label={pick({ ko: '영역별 일정 추가', en: 'Add Workstream', ja: '工程追加', id: 'Tambah Alur' })}
              className="inline-flex items-center justify-center w-10 h-10 rounded-none bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] disabled:opacity-45 disabled:cursor-not-allowed text-[var(--theme-btn-text)] transition-colors cursor-pointer self-start shrink-0"
            >
              <Plus size={18} />
            </button>
          </Tooltip>
        </div>

        {/* Dual View Switcher + Key Engineering Glossary Terms */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="inline-flex items-center p-1 gap-1 bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)]">
            <Tooltip
              content={pick({
                ko: '심플 출시 뷰 (비개발자 권장)',
                en: 'Simple Launch View',
                ja: 'シンプル公開ビュー',
                id: 'Tampilan Rilis Sederhana',
              })}
              position="bottom"
            >
              <button
                type="button"
                onClick={() => setViewMode('simple')}
                aria-label={pick({
                  ko: '심플 출시 뷰 (비개발자 권장)',
                  en: 'Simple Launch View',
                  ja: 'シンプル公開ビュー',
                  id: 'Tampilan Rilis Sederhana',
                })}
                aria-pressed={viewMode === 'simple'}
                className={`w-9 h-9 inline-flex items-center justify-center transition-colors cursor-pointer rounded-none ${
                  viewMode === 'simple'
                    ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                    : 'text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)]'
                }`}
              >
                <Rocket size={15} />
              </button>
            </Tooltip>
            <Tooltip
              content={pick({
                ko: '빅테크 표준 뷰 (M0–M4 · LRR)',
                en: 'Big-Tech Eng View (M0–M4)',
                ja: 'エンジニア標準ビュー (M0–M4)',
                id: 'Tampilan Teknis (M0–M4)',
              })}
              position="bottom"
            >
              <button
                type="button"
                onClick={() => setViewMode('engineering')}
                aria-label={pick({
                  ko: '빅테크 표준 뷰 (M0–M4 · LRR)',
                  en: 'Big-Tech Eng View (M0–M4)',
                  ja: 'エンジニア標準ビュー (M0–M4)',
                  id: 'Tampilan Teknis (M0–M4)',
                })}
                aria-pressed={viewMode === 'engineering'}
                className={`w-9 h-9 inline-flex items-center justify-center transition-colors cursor-pointer rounded-none ${
                  viewMode === 'engineering'
                    ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                    : 'text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)]'
                }`}
              >
                <SlidersHorizontal size={15} />
              </button>
            </Tooltip>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <TermBadge termId="RFC" />
            <TermBadge termId="CI_CD" />
            <TermBadge termId="Canary" />
            <TermBadge termId="SLO" />
            <TermBadge termId="KillSwitch" />
          </div>
        </div>
      </div>

      {/* Quick Workstream Adder Strip (Shared across both views) */}
      <div className="p-4 bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-extrabold text-[var(--theme-ink-strong)]">
          {pick({
            ko: '빠른 영역별 일정 추가:',
            en: 'Quick Add Workstream Task:',
            ja: '領域別クイック追加:',
            id: 'Tambah Cepat Alur Kerja:',
          })}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {DEFAULT_WORKSTREAM_AREAS.map((area) => {
            const areaTip = pick({ ko: `${area} 일정 행 추가`, en: `Add ${area} task` });
            return (
              <div
                key={area}
                role="button"
                aria-disabled={isLocked}
                tabIndex={isLocked ? -1 : 0}
                onClick={() => !isLocked && handleAddMilestone(area)}
                onKeyDown={(e) => {
                  if (!isLocked && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    handleAddMilestone(area);
                  }
                }}
                className={`inline-flex items-center gap-1.5 pl-2.5 pr-1 py-1 rounded-none border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] hover:border-[var(--theme-ink-strong)] text-xs font-bold transition-colors whitespace-nowrap outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                  isLocked ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
                }`}
              >
                <span>{area}</span>
                <Tooltip content={areaTip} position="top">
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAddMilestone(area);
                    }}
                    aria-label={areaTip}
                    className="w-5 h-5 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)] hover:border-[var(--theme-ink-strong)] rounded-none cursor-pointer disabled:opacity-45"
                  >
                    <Plus size={11} />
                  </button>
                </Tooltip>
              </div>
            );
          })}
        </div>
      </div>

      {viewMode === 'simple' ? (
        <div className="space-y-8">
          <div className="p-4 sm:p-5 bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-sm font-extrabold text-[var(--theme-ink-strong)]">
                {pick({
                  ko: '비개발자 맞춤 3단계 출시 로드맵 & 5대 영역 프리셋',
                  en: '3-Step Launch & 5-Workstream Schedule Presets',
                  ja: '3段階公開ロードマップ ＆ 5大領域プリセット',
                  id: 'Preset 3-Tahap Rilis & 5 Alur Kerja',
                })}
              </div>
              <p className="text-xs text-[var(--theme-ink-secondary)]">
                {pick({
                  ko: '3단계 간단 일정 또는 5대 영역(기획·디자인·FE·BE·QA) 병렬 일정 중 하나를 1초 만에 채울 수 있습니다.',
                  en: 'Populate a 3-stage launch roadmap or a 5-workstream parallel schedule in one click.',
                  ja: '3段階シンプル工程または5大領域別並行スケジュールをワンクリックで設定できます。',
                  id: 'Isi peta jalan 3 tahap atau jadwal paralel 5 alur kerja dalam satu klik.',
                })}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div
                role="button"
                aria-disabled={isLocked}
                tabIndex={isLocked ? -1 : 0}
                onClick={() => !isLocked && handleApplySimpleLaunchPreset()}
                onKeyDown={(e) => {
                  if (!isLocked && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    handleApplySimpleLaunchPreset();
                  }
                }}
                className={`inline-flex items-center gap-2 pl-3 pr-1.5 py-1.5 border border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] hover:border-[var(--theme-ink-strong)] text-xs font-bold transition-colors whitespace-nowrap outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                  isLocked ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
                }`}
              >
                <span>
                  {pick({
                    ko: '3단계 심플 적용',
                    en: '3-Stage Preset',
                    ja: '3段階適用',
                    id: 'Paket 3-Tahap',
                  })}
                </span>
                <Tooltip content={pick({ ko: '3단계 심플 로드맵 적용', en: 'Apply 3-Stage Preset' })} position="top">
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleApplySimpleLaunchPreset();
                    }}
                    aria-label={pick({ ko: '3단계 심플 적용', en: '3-Stage Preset' })}
                    className="w-6 h-6 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)] rounded-none cursor-pointer"
                  >
                    <Sparkles size={12} />
                  </button>
                </Tooltip>
              </div>

              <div
                role="button"
                aria-disabled={isLocked}
                tabIndex={isLocked ? -1 : 0}
                onClick={() => !isLocked && handleSelectPreset('workstream-5')}
                onKeyDown={(e) => {
                  if (!isLocked && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    handleSelectPreset('workstream-5');
                  }
                }}
                className={`inline-flex items-center gap-2 pl-3 pr-1.5 py-1.5 border border-[var(--theme-border-strong)] bg-[var(--theme-canvas)] hover:border-[var(--theme-ink-strong)] text-xs font-bold transition-colors whitespace-nowrap outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                  isLocked ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
                }`}
              >
                <span>
                  {pick({
                    ko: '5대 영역 일정 적용',
                    en: '5-Workstream Preset',
                    ja: '5大領域適用',
                    id: 'Paket 5-Alur',
                  })}
                </span>
                <Tooltip content={pick({ ko: '5대 영역 병렬 일정 적용', en: 'Apply 5-Workstream Preset' })} position="top">
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectPreset('workstream-5');
                    }}
                    aria-label={pick({ ko: '5대 영역 일정 적용', en: '5-Workstream Preset' })}
                    className="w-6 h-6 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)] rounded-none cursor-pointer"
                  >
                    <Layers size={12} />
                  </button>
                </Tooltip>
              </div>
            </div>
          </div>

          {/* Simple Editable Milestone Cards */}
          <div className="space-y-4">
            {milestones.map((m, idx) => (
              <div
                key={m.id}
                className="p-5 bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[200px]">
                    <span className="font-mono text-xs font-extrabold text-[var(--theme-ink-strong)] tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="text-xs font-bold text-[var(--theme-ink-muted)]">·</span>
                    <input
                      type="text"
                      list="workstream-area-options"
                      disabled={isLocked}
                      value={m.category}
                      onChange={(e) => handleUpdateMilestone(m.id, 'category', e.target.value)}
                      placeholder={pick({ ko: '영역(예: 프론트엔드)', en: 'Workstream', ja: '領域', id: 'Alur Kerja' })}
                      className="text-xs font-extrabold text-[var(--theme-ink-strong)] bg-[var(--theme-stage)] px-2.5 py-1 border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] outline-none w-36"
                    />
                    <input
                      type="text"
                      disabled={isLocked}
                      value={m.owner}
                      onChange={(e) => handleUpdateMilestone(m.id, 'owner', e.target.value)}
                      placeholder={pick({ ko: '담당자(DRI)', en: 'Owner/DRI', ja: '担当者', id: 'Penanggung Jawab' })}
                      className="text-xs font-mono text-[var(--theme-ink-secondary)] bg-[var(--theme-stage)] px-2.5 py-1 border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] outline-none w-32"
                    />
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[var(--theme-ink-muted)] font-semibold">
                      {pick({ ko: '기간(월):', en: 'Months:', ja: '期間(月):', id: 'Bulan:' })}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      disabled={isLocked}
                      value={m.startMonth}
                      onChange={(e) =>
                        handleUpdateMilestone(m.id, 'startMonth', Math.max(1, Math.min(12, Number(e.target.value) || 1)))
                      }
                      className="w-12 px-1.5 py-1 text-center font-mono font-bold bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] tabular-nums"
                    />
                    <span>~</span>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      disabled={isLocked}
                      value={m.endMonth}
                      onChange={(e) =>
                        handleUpdateMilestone(
                          m.id,
                          'endMonth',
                          Math.max(m.startMonth, Math.min(12, Number(e.target.value) || 12))
                        )
                      }
                      className="w-12 px-1.5 py-1 text-center font-mono font-bold bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] tabular-nums"
                    />
                    {milestones.length > 1 && (
                      <Tooltip content={pick({ ko: '단계 삭제', en: 'Delete stage' })} position="left">
                        <button
                          type="button"
                          disabled={isLocked}
                          onClick={() => handleDeleteMilestone(m.id)}
                          className="p-1 text-[var(--theme-ink-muted)] hover:text-[var(--theme-danger)] disabled:opacity-40 cursor-pointer"
                          aria-label={pick({ ko: '단계 삭제', en: 'Delete stage' })}
                        >
                          <Trash2 size={14} />
                        </button>
                      </Tooltip>
                    )}
                  </div>
                </div>

                <input
                  type="text"
                  disabled={isLocked}
                  value={m.title}
                  onChange={(e) => handleUpdateMilestone(m.id, 'title', e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-extrabold bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] text-[var(--theme-ink-strong)] outline-none"
                  placeholder={pick({ ko: '이 단계에서 완성할 목표', en: 'Goal for this stage', ja: 'この段階の目標', id: 'Tujuan tahap ini' })}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--theme-ink-muted)] mb-1">
                      {pick({ ko: '만들어지는 결과물', en: 'What gets built', ja: '完成するもの', id: 'Hasil yang dibuat' })}
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={m.deliverables}
                      onChange={(e) => handleUpdateMilestone(m.id, 'deliverables', e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--theme-ink-muted)] mb-1">
                      {pick({ ko: '다음 단계로 넘어가기 위한 확인 기준', en: 'Pass check before moving on', ja: '完了判断基準', id: 'Syarat selesai tahap' })}
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={m.exitGate}
                      onChange={(e) => handleUpdateMilestone(m.id, 'exitGate', e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] outline-none"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Simple Launch Check */}
          <div className="space-y-3 pt-4 border-t border-[var(--theme-border-hairline)]">
            <div className="text-sm font-extrabold text-[var(--theme-ink-strong)] flex items-center gap-2">
              <ShieldCheck size={16} />
              <span>
                {pick({
                  ko: '정식 오픈 전 필수 안전 확인 항목',
                  en: 'Pre-Launch Safety Checklist',
                  ja: '公開前の必須安全チェック',
                  id: 'Daftar Periksa Keamanan Sebelum Rilis',
                })}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {gates.map((gate) => {
                const gateTip = gate.checked
                  ? pick({ ko: `${gate.label} 확인 완료 (클릭해 해제)`, en: `Checked: ${gate.label}` })
                  : pick({ ko: `${gate.label} 확인 체크`, en: `Check: ${gate.label}` });
                return (
                  <div
                    key={gate.id}
                    role="checkbox"
                    aria-checked={gate.checked}
                    aria-disabled={isLocked}
                    tabIndex={isLocked ? -1 : 0}
                    onClick={() => !isLocked && handleToggleGate(gate.id)}
                    onKeyDown={(e) => {
                      if (!isLocked && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        handleToggleGate(gate.id);
                      }
                    }}
                    className={`p-3.5 border text-left text-xs font-bold flex items-center justify-between gap-2 transition-colors outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                      isLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                    } ${
                      gate.checked
                        ? 'bg-[var(--theme-canvas)] border-[var(--theme-ink-strong)] text-[var(--theme-ink-strong)]'
                        : 'bg-[var(--theme-stage)] border-[var(--theme-border-hairline)] text-[var(--theme-ink-muted)]'
                    }`}
                  >
                    <span>{gate.label}</span>
                    <Tooltip content={gateTip} position="top">
                      <button
                        type="button"
                        disabled={isLocked}
                        aria-label={gateTip}
                        aria-pressed={gate.checked}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleGate(gate.id);
                        }}
                        className={`w-6 h-6 flex items-center justify-center border shrink-0 rounded-none cursor-pointer disabled:opacity-50 ${
                          gate.checked
                            ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border-[var(--theme-ink-strong)]'
                            : 'bg-[var(--theme-canvas)] text-[var(--theme-ink-muted)] border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)]'
                        }`}
                      >
                        {gate.checked ? <Check size={12} /> : <Circle size={10} />}
                      </button>
                    </Tooltip>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* A. Big-Tech Archetype Presets */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                className={`font-extrabold text-[var(--theme-ink-strong)] tracking-[-0.015em] leading-snug flex items-center gap-2.5 ${
                  largeTextMode ? 'text-[20px] sm:text-[22px]' : 'text-[18px] sm:text-[20px]'
                }`}
              >
                <Layers size={18} className="shrink-0" />
                <span className="font-mono text-[var(--theme-ink-secondary)]">A.</span>
                <span>
                  {pick({
                    ko: '표준 로드맵 아키타입 적용',
                    en: 'Apply Standard Roadmap Archetype',
                    ja: '標準ロードマップテンプレート適用',
                    id: 'Terapkan Arketipe Peta Jalan Standar',
                  })}
                </span>
              </h3>
              <span className="text-[14px] text-[var(--theme-ink-muted)] font-medium">
                {pick({
                  ko: '클릭 시 양식 전체 자동 반영',
                  en: 'Click to populate full spec format',
                  ja: 'クリックで標準フォーマットを一括適用',
                  id: 'Klik untuk menerapkan format lengkap',
                })}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3">
              {presets.map((preset) => {
                const isSelected = selectedPresetId === preset.id;
                const archTip = isSelected
                  ? pick({ ko: `${preset.label} 적용 중`, en: `${preset.label} active` })
                  : pick({ ko: `${preset.label} 적용`, en: `Apply ${preset.label}` });
                return (
                  <div
                    key={preset.id}
                    role="radio"
                    aria-checked={isSelected}
                    aria-disabled={isLocked}
                    tabIndex={isLocked ? -1 : 0}
                    onClick={() => !isLocked && handleSelectPreset(preset.id)}
                    onKeyDown={(e) => {
                      if (!isLocked && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        handleSelectPreset(preset.id);
                      }
                    }}
                    className={`w-full px-5 py-4 rounded-none text-left text-[16px] font-bold transition-colors flex items-center justify-between gap-3 outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                      isLocked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                    } ${
                      isSelected
                        ? 'bg-[var(--theme-canvas)] border-2 border-[var(--theme-ink-strong)] text-[var(--theme-ink-strong)]'
                        : 'bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] text-[var(--theme-ink-primary)] hover:border-[var(--theme-ink-strong)]'
                    }`}
                  >
                    <span>{preset.label}</span>
                    <Tooltip content={archTip} position="left">
                      <button
                        type="button"
                        disabled={isLocked}
                        aria-label={archTip}
                        aria-pressed={isSelected}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectPreset(preset.id);
                        }}
                        className={`w-7 h-7 flex items-center justify-center border shrink-0 rounded-none cursor-pointer disabled:opacity-50 ${
                          isSelected
                            ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border-[var(--theme-ink-strong)]'
                            : 'bg-[var(--theme-canvas)] text-[var(--theme-ink-muted)] border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)]'
                        }`}
                      >
                        {isSelected ? <Check size={14} strokeWidth={3} /> : <Circle size={12} />}
                      </button>
                    </Tooltip>
                  </div>
                );
              })}
            </div>
          </div>

          {/* B. Milestone Rows Editor */}
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3
                className={`font-extrabold text-[var(--theme-ink-strong)] tracking-[-0.015em] leading-snug flex items-center gap-2.5 ${
                  largeTextMode ? 'text-[20px] sm:text-[22px]' : 'text-[18px] sm:text-[20px]'
                }`}
              >
                <CalendarRange size={18} className="shrink-0" />
                <span className="font-mono text-[var(--theme-ink-secondary)]">B.</span>
                <span>
                  {pick({
                    ko: '단계별 · 영역별 엔지니어링 마일스톤',
                    en: 'Phased & Workstream Milestones',
                    ja: '段階別・領域別エンジニアリングマイルストーン',
                    id: 'Tonggak Bertahap & Alur Kerja',
                  })}
                </span>
              </h3>
              <span className="text-[14px] text-[var(--theme-ink-muted)] tabular-nums font-bold">
                {milestones.length}{' '}
                {pick({ ko: '단계 활성', en: 'Phases Active', ja: 'フェーズ設定済', id: 'Fase Aktif' })}
              </span>
            </div>

            <div className="space-y-4">
              {milestones.map((m) => (
                <div
                  key={m.id}
                  className="p-5 sm:p-6 rounded-none bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] space-y-4"
                >
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                    <input
                      type="text"
                      disabled={isLocked}
                      value={m.phaseCode}
                      onChange={(e) => handleUpdateMilestone(m.id, 'phaseCode', e.target.value)}
                      className="w-16 bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] rounded-none px-2.5 py-2.5 text-center font-mono text-[15px] font-extrabold text-[var(--theme-ink-strong)] outline-none shrink-0"
                      aria-label="Phase code"
                    />

                    <input
                      type="text"
                      disabled={isLocked}
                      value={m.title}
                      onChange={(e) => handleUpdateMilestone(m.id, 'title', e.target.value)}
                      className="flex-1 min-w-[200px] bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] rounded-none px-3.5 py-2.5 text-[16px] font-bold text-[var(--theme-ink-strong)] outline-none"
                      placeholder={pick({ ko: '마일스톤 제목', en: 'Milestone title', ja: 'マイルストーン名', id: 'Judul tonggak' })}
                    />

                    <select
                      disabled={isLocked}
                      value={m.priority}
                      onChange={(e) => handleUpdateMilestone(m.id, 'priority', e.target.value as 'P0' | 'P1' | 'P2')}
                      className="bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] rounded-none px-3 py-2.5 text-[15px] font-bold text-[var(--theme-ink-strong)] outline-none cursor-pointer shrink-0"
                    >
                      <option value="P0">P0 Blocker</option>
                      <option value="P1">P1 High</option>
                      <option value="P2">P2 Next</option>
                    </select>

                    <Tooltip content={pick({ ko: '마일스톤 삭제', en: 'Delete milestone', ja: 'マイルストーン削除', id: 'Hapus tonggak' })} position="left">
                      <button
                        type="button"
                        disabled={isLocked || milestones.length <= 1}
                        onClick={() => handleDeleteMilestone(m.id)}
                        aria-label={pick({ ko: '마일스톤 삭제', en: 'Delete milestone', ja: 'マイルストーン削除', id: 'Hapus tonggak' })}
                        className="inline-flex items-center justify-center h-10 w-10 text-[var(--theme-ink-secondary)] bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] hover:text-[var(--theme-hover-text)] hover:bg-[var(--theme-hover-bg)] hover:border-[var(--theme-hover-bg)] disabled:opacity-40 disabled:cursor-not-allowed rounded-none transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 size={15} />
                      </button>
                    </Tooltip>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <input
                      type="text"
                      list="workstream-area-options"
                      disabled={isLocked}
                      value={m.category}
                      onChange={(e) => handleUpdateMilestone(m.id, 'category', e.target.value)}
                      className="bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] rounded-none px-3 py-2 text-[14px] text-[var(--theme-ink-primary)] outline-none"
                      placeholder={pick({ ko: '영역(워크스트림)', en: 'Workstream', ja: '領域', id: 'Alur Kerja' })}
                    />
                    <input
                      type="text"
                      disabled={isLocked}
                      value={m.owner}
                      onChange={(e) => handleUpdateMilestone(m.id, 'owner', e.target.value)}
                      className="bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] rounded-none px-3 py-2 text-[14px] text-[var(--theme-ink-primary)] outline-none"
                      placeholder={pick({ ko: '담당 오너 (DRI)', en: 'DRI / Owner', ja: '担当オーナー', id: 'Penanggung Jawab' })}
                    />
                    <div className="flex items-center gap-2 bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] px-3 py-2 text-[14px]">
                      <span className="text-[var(--theme-ink-muted)] text-xs font-bold shrink-0">
                        {pick({ ko: '시작월', en: 'Start', ja: '開始月', id: 'Mulai' })}
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        disabled={isLocked}
                        value={m.startMonth}
                        onChange={(e) =>
                          handleUpdateMilestone(m.id, 'startMonth', Math.max(1, Math.min(12, Number(e.target.value) || 1)))
                        }
                        className="w-full bg-transparent font-mono font-bold text-[var(--theme-ink-strong)] outline-none"
                      />
                    </div>
                    <div className="flex items-center gap-2 bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] px-3 py-2 text-[14px]">
                      <span className="text-[var(--theme-ink-muted)] text-xs font-bold shrink-0">
                        {pick({ ko: '종료월', en: 'End', ja: '終了月', id: 'Selesai' })}
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        disabled={isLocked}
                        value={m.endMonth}
                        onChange={(e) =>
                          handleUpdateMilestone(
                            m.id,
                            'endMonth',
                            Math.max(m.startMonth, Math.min(12, Number(e.target.value) || 12))
                          )
                        }
                        className="w-full bg-transparent font-mono font-bold text-[var(--theme-ink-strong)] outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      disabled={isLocked}
                      value={m.deliverables}
                      onChange={(e) => handleUpdateMilestone(m.id, 'deliverables', e.target.value)}
                      className="w-full bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] rounded-none px-3.5 py-2.5 text-[14px] text-[var(--theme-ink-body)] outline-none"
                      placeholder={pick({ ko: '핵심 산출물 (Deliverables)', en: 'Key Deliverables', ja: '主要成果物', id: 'Hasil Utama' })}
                    />
                    <input
                      type="text"
                      disabled={isLocked}
                      value={m.exitGate}
                      onChange={(e) => handleUpdateMilestone(m.id, 'exitGate', e.target.value)}
                      className="w-full bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] rounded-none px-3.5 py-2.5 text-[14px] font-semibold text-[var(--theme-ink-strong)] outline-none"
                      placeholder={pick({ ko: '출시 게이트 (Go/No-Go Exit Gate)', en: 'Exit Gate Criteria', ja: 'リリースゲート基準', id: 'Kriteria Gerbang Keluar' })}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* C. Launch Readiness Review (LRR) Go / No-Go Gates */}
          <div className="space-y-4 pt-8 border-t border-[var(--theme-border-hairline)]">
            <h3
              className={`font-extrabold text-[var(--theme-ink-strong)] tracking-[-0.015em] leading-snug flex items-center gap-2.5 ${
                largeTextMode ? 'text-[20px] sm:text-[22px]' : 'text-[18px] sm:text-[20px]'
              }`}
            >
              <ShieldCheck size={18} className="shrink-0" />
              <span className="font-mono text-[var(--theme-ink-secondary)]">C.</span>
              <span>
                {pick({
                  ko: '출시 준비 점검 게이트 (Launch Readiness Review)',
                  en: 'Launch Readiness Review (Go / No-Go Gates)',
                  ja: 'リリース準備承認ゲート (Launch Readiness Review)',
                  id: 'Tinjauan Kesiapan Rilis (Gerbang Go / No-Go)',
                })}
              </span>
            </h3>

            <div className="grid grid-cols-1 gap-3">
              {gates.map((gate) => {
                const lrrTip = gate.checked
                  ? pick({ ko: `${gate.label} · GO 승인됨 (클릭해 해제)`, en: `${gate.label}: GO` })
                  : pick({ ko: `${gate.label} · PENDING (클릭해 승인)`, en: `${gate.label}: PENDING` });
                return (
                  <div
                    key={gate.id}
                    role="checkbox"
                    aria-checked={gate.checked}
                    aria-disabled={isLocked}
                    tabIndex={isLocked ? -1 : 0}
                    onClick={() => !isLocked && handleToggleGate(gate.id)}
                    onKeyDown={(e) => {
                      if (!isLocked && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        handleToggleGate(gate.id);
                      }
                    }}
                    className={`p-4 rounded-none border text-left transition-colors flex items-start justify-between gap-3 outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                      isLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                    } ${
                      gate.checked
                        ? 'bg-[var(--theme-canvas)] border-[var(--theme-ink-strong)]'
                        : 'bg-[var(--theme-stage)] border-[var(--theme-border-hairline)] opacity-75'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="text-[15px] font-bold text-[var(--theme-ink-strong)]">{gate.label}</div>
                      <div className="text-[13px] font-mono text-[var(--theme-ink-secondary)]">{gate.target}</div>
                    </div>
                    <Tooltip content={lrrTip} position="left">
                      <button
                        type="button"
                        disabled={isLocked}
                        aria-label={lrrTip}
                        aria-pressed={gate.checked}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleGate(gate.id);
                        }}
                        className={`w-7 h-7 flex items-center justify-center border shrink-0 rounded-none cursor-pointer disabled:opacity-50 ${
                          gate.checked
                            ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border-[var(--theme-ink-strong)]'
                            : 'bg-[var(--theme-stage)] text-[var(--theme-ink-muted)] border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)]'
                        }`}
                      >
                        {gate.checked ? <Check size={14} strokeWidth={3} /> : <Circle size={12} />}
                      </button>
                    </Tooltip>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* D. Interactive RACI / RCI Responsibility Matrix */}
      <div className="space-y-4 pt-8 border-t border-[var(--theme-border-hairline)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h3
              className={`font-extrabold text-[var(--theme-ink-strong)] tracking-[-0.015em] leading-snug flex items-center gap-2.5 ${
                largeTextMode ? 'text-[20px] sm:text-[22px]' : 'text-[18px] sm:text-[20px]'
              }`}
            >
              <Users size={18} className="shrink-0" />
              <span className="font-mono text-[var(--theme-ink-secondary)]">RACI.</span>
              <span>
                {pick({
                  ko: '영역별 RACI · RCI 역할 분담표',
                  en: 'Workstream RACI / RCI Responsibility Matrix',
                  ja: '領域別 RACI・RCI 役割分担表',
                  id: 'Matriks Tanggung Jawab RACI / RCI',
                })}
              </span>
            </h3>
            <p className="text-xs text-[var(--theme-ink-secondary)]">
              {pick({
                ko: '셀을 클릭하면 R(실행담당) → A(최종승인) → C(협의자문) → I(결과공유) → -(해당없음) 순으로 순환하며 02_roadmap.md에 즉시 저장됩니다.',
                en: 'Click any cell to cycle R (Responsible) → A (Accountable) → C (Consulted) → I (Informed) → - and sync directly to 02_roadmap.md.',
                ja: 'セルをクリックすると R → A → C → I → - の順に切り替わり、02_roadmap.mdへ即座に保存されます。',
                id: 'Klik sel untuk beralih R → A → C → I → - dan sinkron langsung ke 02_roadmap.md.',
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              role="button"
              aria-disabled={isLocked}
              tabIndex={isLocked ? -1 : 0}
              onClick={() => !isLocked && handleApplyRaciPreset('standard')}
              onKeyDown={(e) => {
                if (!isLocked && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  handleApplyRaciPreset('standard');
                }
              }}
              className={`inline-flex items-center gap-2 pl-3 pr-1 py-1 rounded-none border border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] text-xs font-bold transition-colors whitespace-nowrap outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                isLocked ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
              }`}
            >
              <span>
                {pick({
                  ko: '표준 5직군 RACI',
                  en: 'Standard 5-Role RACI',
                  ja: '標準5職種RACI',
                  id: 'RACI Standar 5 Peran',
                })}
              </span>
              <Tooltip content={pick({ ko: '표준 5직군 RACI 적용', en: 'Apply Standard 5-Role RACI' })} position="top">
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleApplyRaciPreset('standard');
                  }}
                  aria-label={pick({ ko: '표준 5직군 RACI 적용', en: 'Apply Standard 5-Role RACI' })}
                  className="w-6 h-6 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)] rounded-none cursor-pointer"
                >
                  <Users size={12} />
                </button>
              </Tooltip>
            </div>

            <div
              role="button"
              aria-disabled={isLocked}
              tabIndex={isLocked ? -1 : 0}
              onClick={() => !isLocked && handleApplyRaciPreset('compact')}
              onKeyDown={(e) => {
                if (!isLocked && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  handleApplyRaciPreset('compact');
                }
              }}
              className={`inline-flex items-center gap-2 pl-3 pr-1 py-1 rounded-none border border-[var(--theme-border-strong)] bg-[var(--theme-canvas)] text-xs font-bold transition-colors whitespace-nowrap outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                isLocked ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
              }`}
            >
              <span>
                {pick({
                  ko: '1~2인 스몰팀 RCI',
                  en: 'Lean / Small Team RCI',
                  ja: '小規模チームRCI',
                  id: 'RCI Tim Kecil',
                })}
              </span>
              <Tooltip content={pick({ ko: '1~2인 스몰팀 RCI 적용', en: 'Apply Lean / Small Team RCI' })} position="top">
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleApplyRaciPreset('compact');
                  }}
                  aria-label={pick({ ko: '1~2인 스몰팀 RCI 적용', en: 'Apply Lean / Small Team RCI' })}
                  className="w-6 h-6 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)] rounded-none cursor-pointer"
                >
                  <Sparkles size={12} />
                </button>
              </Tooltip>
            </div>
          </div>
        </div>

        {/* RACI Icon Legend */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[var(--theme-ink-secondary)]">
          <span className="inline-flex items-center gap-1"><Wrench size={11} /> R ({pick({ ko: '실행담당', en: 'Responsible' })})</span>
          <span className="inline-flex items-center gap-1"><ShieldCheck size={11} /> A ({pick({ ko: '최종승인', en: 'Accountable' })})</span>
          <span className="inline-flex items-center gap-1"><MessageSquare size={11} /> C ({pick({ ko: '협의자문', en: 'Consulted' })})</span>
          <span className="inline-flex items-center gap-1"><Eye size={11} /> I ({pick({ ko: '결과공유', en: 'Informed' })})</span>
          <span className="inline-flex items-center gap-1"><Minus size={11} /> - ({pick({ ko: '해당없음', en: 'None' })})</span>
        </div>

        {/* Add Custom Role & Row Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)]">
          <div className="flex items-center gap-2 flex-1 min-w-[220px]">
            <input
              type="text"
              disabled={isLocked}
              value={newRoleInput}
              onChange={(e) => setNewRoleInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddRaciRole();
                }
              }}
              placeholder={pick({
                ko: '새 역할 열 추가 (예: 보안담당, AI엔지니어)',
                en: 'Add role column (e.g. Security, AI Eng)',
                ja: '役割列を追加 (例: セキュリティ)',
                id: 'Tambah kolom peran (mis. Keamanan)',
              })}
              className="flex-1 bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] rounded-none px-3 py-1.5 text-xs outline-none"
            />
            <Tooltip content={pick({ ko: '역할 열 추가', en: 'Add Role', ja: '役割追加', id: 'Tambah Peran' })} position="top">
              <button
                type="button"
                disabled={isLocked || !newRoleInput.trim()}
                onClick={handleAddRaciRole}
                aria-label={pick({ ko: '역할 열 추가', en: 'Add Role', ja: '役割追加', id: 'Tambah Peran' })}
                className="w-8 h-8 rounded-none border border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <Plus size={14} />
              </button>
            </Tooltip>
          </div>

          <Tooltip content={pick({ ko: '영역 행 추가', en: 'Add Workstream Row', ja: '領域行追加', id: 'Tambah Baris Alur' })} position="left">
            <button
              type="button"
              disabled={isLocked}
              onClick={handleAddRaciRow}
              aria-label={pick({ ko: '영역 행 추가', en: 'Add Workstream Row', ja: '領域行追加', id: 'Tambah Baris Alur' })}
              className="w-8 h-8 rounded-none bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] text-[var(--theme-btn-text)] hover:text-[var(--theme-hover-text)] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              <Plus size={14} />
            </button>
          </Tooltip>
        </div>

        {/* RACI Table */}
        <div className="overflow-x-auto border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)]">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-[var(--theme-stage)] border-b border-[var(--theme-border-hairline)]">
                <th className="px-3 py-2.5 border-r border-[var(--theme-border-hairline)] text-xs font-bold text-[var(--theme-ink-strong)] min-w-[140px]">
                  {pick({ ko: '개발 영역 (Workstream)', en: 'Workstream', ja: '領域', id: 'Alur Kerja' })}
                </th>
                <th className="px-3 py-2.5 border-r border-[var(--theme-border-hairline)] text-xs font-bold text-[var(--theme-ink-strong)] min-w-[200px]">
                  {pick({ ko: '주요 책임 산출물', en: 'Key Deliverable', ja: '主要成果物', id: 'Hasil Utama' })}
                </th>
                {raciConfig.roles.map((role) => (
                  <th
                    key={role}
                    className="px-2 py-2.5 border-r border-[var(--theme-border-hairline)] text-[11px] font-bold text-[var(--theme-ink-strong)] text-center min-w-[84px]"
                  >
                    <div className="flex items-center justify-center gap-1">
                      <span className="truncate max-w-[78px]" title={role}>
                        {role}
                      </span>
                      {raciConfig.roles.length > 1 && !isLocked && (
                        <Tooltip content={pick({ ko: `${role} 역할 열 삭제`, en: 'Remove role column', ja: '役割削除', id: 'Hapus peran' })} position="top">
                          <button
                            type="button"
                            onClick={() => handleRemoveRaciRole(role)}
                            aria-label={pick({ ko: `${role} 역할 열 삭제`, en: 'Remove role column', ja: '役割削除', id: 'Hapus peran' })}
                            className="p-0.5 text-[var(--theme-ink-muted)] hover:text-[var(--theme-danger)] cursor-pointer rounded-none"
                          >
                            <X size={11} />
                          </button>
                        </Tooltip>
                      )}
                    </div>
                  </th>
                ))}
                <th className="px-2 py-2.5 text-center w-10 text-[11px] font-bold text-[var(--theme-ink-muted)]">
                  ·
                </th>
              </tr>
            </thead>
            <tbody>
              {raciConfig.rows.map((row) => {
                const { hasResponsible, hasAccountable } = validateRaciRow(row, raciConfig.roles);
                return (
                  <tr
                    key={row.id}
                    className="border-b border-[var(--theme-border-hairline)] last:border-b-0 hover:bg-[var(--theme-stage)]/40"
                  >
                    <td className="p-2 border-r border-[var(--theme-border-hairline)] align-top">
                      <input
                        type="text"
                        list="workstream-area-options"
                        disabled={isLocked}
                        value={row.workstream}
                        onChange={(e) => handleUpdateRaciRowField(row.id, 'workstream', e.target.value)}
                        className="w-full bg-transparent text-xs font-bold text-[var(--theme-ink-strong)] outline-none border-b border-transparent focus:border-[var(--theme-ink-strong)] py-0.5"
                      />
                      {(!hasResponsible || !hasAccountable) && (
                        <div className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-[var(--theme-warning)]">
                          <AlertTriangle size={10} className="shrink-0" />
                          <span>
                            {!hasResponsible
                              ? pick({ ko: 'R(실행담당) 미지정', en: 'Missing R owner', ja: 'R未設定', id: 'Belum ada R' })
                              : pick({ ko: 'A(승인자) 권장', en: 'Recommend A', ja: 'A推奨', id: 'Disarankan A' })}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="p-2 border-r border-[var(--theme-border-hairline)] align-top">
                      <input
                        type="text"
                        disabled={isLocked}
                        value={row.taskSummary}
                        onChange={(e) => handleUpdateRaciRowField(row.id, 'taskSummary', e.target.value)}
                        className="w-full bg-transparent text-xs text-[var(--theme-ink-secondary)] outline-none border-b border-transparent focus:border-[var(--theme-ink-strong)] py-0.5"
                      />
                    </td>
                    {raciConfig.roles.map((role) => {
                      const code = (row.assignments[role] || '-') as RaciRoleCode;
                      const raciIcon =
                        code === 'R' ? (
                          <Wrench size={13} />
                        ) : code === 'A' ? (
                          <ShieldCheck size={13} />
                        ) : code === 'C' ? (
                          <MessageSquare size={13} />
                        ) : code === 'I' ? (
                          <Eye size={13} />
                        ) : (
                          <Minus size={13} />
                        );
                      const raciMeaning =
                        code === 'R'
                          ? pick({ ko: 'R · 실행담당 (클릭해 전환)', en: 'R · Responsible (click to cycle)' })
                          : code === 'A'
                          ? pick({ ko: 'A · 최종승인 (클릭해 전환)', en: 'A · Accountable (click to cycle)' })
                          : code === 'C'
                          ? pick({ ko: 'C · 협의자문 (클릭해 전환)', en: 'C · Consulted (click to cycle)' })
                          : code === 'I'
                          ? pick({ ko: 'I · 결과공유 (클릭해 전환)', en: 'I · Informed (click to cycle)' })
                          : pick({ ko: '- · 해당없음 (클릭해 전환)', en: '- · None (click to cycle)' });
                      const raciTip = `${row.workstream} · ${role}: ${raciMeaning}`;
                      return (
                        <td key={role} className="p-1.5 border-r border-[var(--theme-border-hairline)] text-center">
                          <Tooltip content={raciTip} position="top">
                            <button
                              type="button"
                              disabled={isLocked}
                              onClick={() => handleCycleRaciCell(row.id, role)}
                              aria-label={raciTip}
                              className={`w-9 h-8 mx-auto rounded-none flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed ${raciCellBadgeClass(
                                code
                              )}`}
                            >
                              {raciIcon}
                            </button>
                          </Tooltip>
                        </td>
                      );
                    })}
                    <td className="p-1.5 text-center">
                      {raciConfig.rows.length > 1 && (
                        <Tooltip content={pick({ ko: '영역 행 삭제', en: 'Delete RACI row' })} position="left">
                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => handleDeleteRaciRow(row.id)}
                            className="p-1 text-[var(--theme-ink-muted)] hover:text-[var(--theme-danger)] disabled:opacity-40 cursor-pointer"
                            aria-label={pick({ ko: '영역 행 삭제', en: 'Delete RACI row' })}
                          >
                            <Trash2 size={13} />
                          </button>
                        </Tooltip>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Embedded Gantt Timeline Visualization */}
      <div className="pt-4">
        <RoadmapChart schedule={plan.metadata?.projectOverview?.schedule || currentSchedulePreview} />
      </div>
    </div>
  );
};
