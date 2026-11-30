import { FormInputEntity, SitePlan } from '../types';
import { stripHtmlToPlainText } from './documentAttachmentParser';

export type EnvVarScope = 'SERVER_ONLY' | 'VITE_PUBLIC';

export interface EnvVarSpecItem {
  key: string;
  scope: EnvVarScope;
  required: boolean;
  category: string;
  purpose: string;
  howToGet: string;
  exampleValue: string;
}

export interface EnvSpecResult {
  detectedIntegrations: string[];
  isLocalFirstOnly: boolean;
  items: EnvVarSpecItem[];
  envExampleText: string;
  envSetupMarkdownSection: string;
}

/**
 * Deterministically analyzes Ch1/Ch2/Ch3/Ch4/Ch7 specifications to infer
 * required external integrations, .env.example keys, issuance paths, and
 * strict Server-Only vs VITE_ Client Public boundary rules.
 */
export function generateEnvSpec(
  plan: SitePlan,
  formInputs?: Record<string, FormInputEntity>
): EnvSpecResult {
  const projectName =
    stripHtmlToPlainText(plan.metadata?.projectName || '') ||
    stripHtmlToPlainText(formInputs?.['1_project_name']?.userRawInput || '') ||
    'goguma-app';

  const ch2Persona = stripHtmlToPlainText(formInputs?.['2_target_persona']?.userRawInput || '');
  const ch3Features = stripHtmlToPlainText(formInputs?.['3_key_features']?.userRawInput || '');
  const ch3HappyPath = stripHtmlToPlainText(formInputs?.['3_happy_path']?.userRawInput || '');
  const ch4Cols = stripHtmlToPlainText(formInputs?.['4_data_columns']?.userRawInput || '');
  const ch4Rules = stripHtmlToPlainText(formInputs?.['4_business_rules']?.userRawInput || '');
  const ch7Stack = stripHtmlToPlainText(formInputs?.['7_stack_requirements']?.userRawInput || '');
  const ch7Security = stripHtmlToPlainText(formInputs?.['7_data_sovereignty']?.userRawInput || '');

  const corpus = [
    ch2Persona,
    ch3Features,
    ch3HappyPath,
    ch4Cols,
    ch4Rules,
    ch7Stack,
    ch7Security,
  ]
    .join('\n')
    .toLowerCase();

  const stackCorpus = `${ch7Stack}\n${ch7Security}`.toLowerCase();

  const items: EnvVarSpecItem[] = [];
  const detectedIntegrations: string[] = [];
  const seenKeys = new Set<string>();

  const pushItem = (item: EnvVarSpecItem) => {
    if (seenKeys.has(item.key)) return;
    seenKeys.add(item.key);
    items.push(item);
  };

  // Base app runtime
  pushItem({
    key: 'PORT',
    scope: 'SERVER_ONLY',
    required: false,
    category: 'Runtime',
    purpose: '로컬 및 프로덕션 서버 리스닝 포트 (기본 3000)',
    howToGet: '로컬 개발 환경 기본값 3000 사용 (호스팅 플랫폼에서 자동 주입)',
    exampleValue: '3000',
  });
  pushItem({
    key: 'VITE_APP_NAME',
    scope: 'VITE_PUBLIC',
    required: false,
    category: 'Runtime',
    purpose: '브라우저 타이틀 및 UI 헤더에 노출되는 서비스명',
    howToGet: '직접 입력 (공개 문자열이므로 노출 가능)',
    exampleValue: `"${projectName.replace(/"/g, '\\"')}"`,
  });

  // 1. Database & Cloud Sync detection
  const usesSupabase = stackCorpus.includes('supabase');
  const usesFirebase = stackCorpus.includes('firebase') || stackCorpus.includes('firestore');
  const usesPostgresOrSql =
    stackCorpus.includes('postgres') ||
    stackCorpus.includes('drizzle') ||
    stackCorpus.includes('prisma') ||
    stackCorpus.includes('cloud sql') ||
    stackCorpus.includes('mysql') ||
    stackCorpus.includes('neon') ||
    stackCorpus.includes('클라우드') ||
    stackCorpus.includes('동기화') ||
    stackCorpus.includes('서버 저장');
  const explicitlyLocalOnly =
    (stackCorpus.includes('indexeddb') || stackCorpus.includes('로컬 우선') || stackCorpus.includes('local-first')) &&
    !usesSupabase &&
    !usesFirebase &&
    !stackCorpus.includes('postgres') &&
    !stackCorpus.includes('cloud sql');

  if (usesSupabase) {
    detectedIntegrations.push('Supabase (PostgreSQL + Auth)');
    pushItem({
      key: 'VITE_SUPABASE_URL',
      scope: 'VITE_PUBLIC',
      required: true,
      category: 'Database & Auth',
      purpose: 'Supabase 프로젝트 엔드포인트 URL',
      howToGet: 'Supabase Dashboard → Project Settings → API → Project URL',
      exampleValue: 'https://your-project-ref.supabase.co',
    });
    pushItem({
      key: 'VITE_SUPABASE_ANON_KEY',
      scope: 'VITE_PUBLIC',
      required: true,
      category: 'Database & Auth',
      purpose: 'RLS 정책이 적용된 브라우저용 익명 공개 키',
      howToGet: 'Supabase Dashboard → Project Settings → API → anon public',
      exampleValue: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    });
    pushItem({
      key: 'SUPABASE_SERVICE_ROLE_KEY',
      scope: 'SERVER_ONLY',
      required: true,
      category: 'Database & Auth',
      purpose: 'RLS를 우회하는 관리자 서버 전용 마스터 키 (절대 브라우저 노출 금지)',
      howToGet: 'Supabase Dashboard → Project Settings → API → service_role secret',
      exampleValue: 'your-supabase-service-role-secret',
    });
  } else if (usesFirebase) {
    detectedIntegrations.push('Firebase (Firestore + Auth)');
    pushItem({
      key: 'VITE_FIREBASE_API_KEY',
      scope: 'VITE_PUBLIC',
      required: true,
      category: 'Database & Auth',
      purpose: 'Firebase 클라이언트 SDK 초기화용 공개 API 키',
      howToGet: 'Firebase Console → 프로젝트 설정 → 내 앱(웹) → firebaseConfig',
      exampleValue: 'AIzaSyYourPublicFirebaseWebApiKey',
    });
    pushItem({
      key: 'VITE_FIREBASE_PROJECT_ID',
      scope: 'VITE_PUBLIC',
      required: true,
      category: 'Database & Auth',
      purpose: 'Firebase 프로젝트 식별자',
      howToGet: 'Firebase Console → 프로젝트 설정 → 일반 → 프로젝트 ID',
      exampleValue: 'your-firebase-project-id',
    });
  } else if (usesPostgresOrSql) {
    detectedIntegrations.push('Relational Database (PostgreSQL)');
    pushItem({
      key: 'DATABASE_URL',
      scope: 'SERVER_ONLY',
      required: true,
      category: 'Database',
      purpose: 'PostgreSQL 데이터베이스 접속 문자열 (SSL 모드 포함)',
      howToGet: 'Neon / Supabase / Cloud SQL / 로컬 PostgreSQL 콘솔에서 발급',
      exampleValue: 'postgresql://postgres:password@localhost:5432/app_db?sslmode=require',
    });
  }

  // 2. Authentication & Social OAuth
  const needsAuth =
    corpus.includes('로그인') ||
    corpus.includes('회원') ||
    corpus.includes('인증') ||
    corpus.includes('auth') ||
    corpus.includes('rbac') ||
    corpus.includes('세션') ||
    corpus.includes('oauth') ||
    corpus.includes('소셜');

  if (needsAuth && !usesSupabase && !usesFirebase) {
    detectedIntegrations.push('Session / JWT Authentication');
    pushItem({
      key: 'SESSION_SECRET',
      scope: 'SERVER_ONLY',
      required: true,
      category: 'Authentication',
      purpose: '세션 쿠키 또는 JWT 서명에 사용하는 32바이트 이상 난수 시크릿',
      howToGet: '터미널에서 `openssl rand -hex 32` 명령으로 생성',
      exampleValue: 'replace-with-32-byte-random-hex-secret',
    });
  }

  const needsGoogleOAuth = corpus.includes('google') || corpus.includes('구글') || corpus.includes('소셜 로그인') || corpus.includes('oauth');
  const needsKakaoOAuth = corpus.includes('카카오') || corpus.includes('kakao');
  if (needsGoogleOAuth) {
    detectedIntegrations.push('Google OAuth 2.0');
    pushItem({
      key: 'GOOGLE_CLIENT_ID',
      scope: 'SERVER_ONLY',
      required: true,
      category: 'OAuth',
      purpose: 'Google Cloud OAuth 2.0 클라이언트 ID',
      howToGet: 'Google Cloud Console → API 및 서비스 → 사용자 인증 정보',
      exampleValue: '1234567890-abcdef.apps.googleusercontent.com',
    });
    pushItem({
      key: 'GOOGLE_CLIENT_SECRET',
      scope: 'SERVER_ONLY',
      required: true,
      category: 'OAuth',
      purpose: 'Google OAuth 토큰 교환용 비밀 키 (서버 라우트 전용)',
      howToGet: 'Google Cloud Console → OAuth 2.0 클라이언트 상세 페이지',
      exampleValue: 'GOCSPX-your-google-client-secret',
    });
  }
  if (needsKakaoOAuth) {
    detectedIntegrations.push('Kakao OAuth');
    pushItem({
      key: 'KAKAO_REST_API_KEY',
      scope: 'SERVER_ONLY',
      required: true,
      category: 'OAuth',
      purpose: '카카오 소셜 로그인 REST API 키',
      howToGet: 'Kakao Developers → 내 애플리케이션 → 앱 키 → REST API 키',
      exampleValue: 'your-kakao-rest-api-key',
    });
    pushItem({
      key: 'KAKAO_CLIENT_SECRET',
      scope: 'SERVER_ONLY',
      required: false,
      category: 'OAuth',
      purpose: '카카오 OAuth 보안 강화를 위한 Client Secret',
      howToGet: 'Kakao Developers → 제품 설정 → 카카오 로그인 → 보안',
      exampleValue: 'your-kakao-client-secret',
    });
  }

  // 3. Payments (PG)
  const needsPayment =
    corpus.includes('결제') ||
    corpus.includes('pg') ||
    corpus.includes('toss') ||
    corpus.includes('토스') ||
    corpus.includes('stripe') ||
    corpus.includes('portone') ||
    corpus.includes('포트원') ||
    corpus.includes('구독') ||
    corpus.includes('빌링') ||
    corpus.includes('payment');

  if (needsPayment) {
    const usesStripe = corpus.includes('stripe');
    if (usesStripe) {
      detectedIntegrations.push('Stripe Payments');
      pushItem({
        key: 'VITE_STRIPE_PUBLISHABLE_KEY',
        scope: 'VITE_PUBLIC',
        required: true,
        category: 'Payments (PG)',
        purpose: 'Stripe Elements 결제 위젯 렌더링용 공개 키',
        howToGet: 'Stripe Dashboard → Developers → API keys → Publishable key',
        exampleValue: 'pk_test_your_stripe_publishable_key',
      });
      pushItem({
        key: 'STRIPE_SECRET_KEY',
        scope: 'SERVER_ONLY',
        required: true,
        category: 'Payments (PG)',
        purpose: '서버에서 결제 승인/취소/환불을 호출하는 비밀 키',
        howToGet: 'Stripe Dashboard → Developers → API keys → Secret key',
        exampleValue: 'sk_test_your_stripe_secret_key',
      });
      pushItem({
        key: 'STRIPE_WEBHOOK_SECRET',
        scope: 'SERVER_ONLY',
        required: true,
        category: 'Payments (PG)',
        purpose: '결제 웹훅 서명 검증용 시크릿 (위변조 방지)',
        howToGet: 'Stripe Dashboard → Developers → Webhooks → Signing secret',
        exampleValue: 'whsec_your_webhook_signing_secret',
      });
    } else {
      detectedIntegrations.push('Toss Payments / PG');
      pushItem({
        key: 'VITE_TOSS_CLIENT_KEY',
        scope: 'VITE_PUBLIC',
        required: true,
        category: 'Payments (PG)',
        purpose: '클라이언트 결제창 위젯 호출용 공개 클라이언트 키',
        howToGet: '토스페이먼츠 개발자센터 → 내 개발정보 → API 키',
        exampleValue: 'test_ck_your_toss_client_key',
      });
      pushItem({
        key: 'TOSS_SECRET_KEY',
        scope: 'SERVER_ONLY',
        required: true,
        category: 'Payments (PG)',
        purpose: '서버 결제 승인(confirm) 및 환불(cancel) API 인증용 시크릿 키',
        howToGet: '토스페이먼츠 개발자센터 → 내 개발정보 → 시크릿 키 (절대 브라우저 노출 금지)',
        exampleValue: 'test_sk_your_toss_secret_key',
      });
    }
  }

  // 4. AI / LLM Features
  const needsAi =
    corpus.includes('gemini') ||
    corpus.includes('openai') ||
    corpus.includes('llm') ||
    corpus.includes('ai ') ||
    corpus.includes('ai추천') ||
    corpus.includes('ai 추천') ||
    corpus.includes('ai 요약') ||
    corpus.includes('생성형') ||
    corpus.includes('챗봇');

  if (needsAi) {
    detectedIntegrations.push('Generative AI (/api/* Proxy)');
    pushItem({
      key: 'GEMINI_API_KEY',
      scope: 'SERVER_ONLY',
      required: true,
      category: 'AI / LLM',
      purpose: '서버 사이드 프록시(/api/gemini/*)에서 Gemini 모델을 호출하는 비밀 키 (VITE_ 접두사 절대 금지)',
      howToGet: 'Google AI Studio → Get API key',
      exampleValue: 'your-gemini-api-key',
    });
  }

  // 5. File / Object Storage
  const needsStorage =
    corpus.includes('이미지 업로드') ||
    corpus.includes('파일 업로드') ||
    corpus.includes('첨부파일') ||
    corpus.includes('s3') ||
    corpus.includes('cloudflare r2') ||
    corpus.includes('object storage');

  if (needsStorage && !usesSupabase && !usesFirebase) {
    detectedIntegrations.push('Object Storage (S3 / R2)');
    pushItem({
      key: 'STORAGE_BUCKET_NAME',
      scope: 'SERVER_ONLY',
      required: true,
      category: 'Storage',
      purpose: '업로드 파일을 보관할 S3/R2 버킷 이름',
      howToGet: 'AWS S3 또는 Cloudflare R2 대시보드에서 버킷 생성',
      exampleValue: 'my-app-uploads-bucket',
    });
    pushItem({
      key: 'STORAGE_ACCESS_KEY_ID',
      scope: 'SERVER_ONLY',
      required: true,
      category: 'Storage',
      purpose: 'Presigned URL 발급용 스토리지 액세스 키 ID',
      howToGet: 'AWS IAM 또는 Cloudflare R2 API 토큰 관리',
      exampleValue: 'your-storage-access-key-id',
    });
    pushItem({
      key: 'STORAGE_SECRET_ACCESS_KEY',
      scope: 'SERVER_ONLY',
      required: true,
      category: 'Storage',
      purpose: '스토리지 서명용 비밀 액세스 키',
      howToGet: 'AWS IAM 또는 Cloudflare R2 API 토큰 관리',
      exampleValue: 'your-storage-secret-access-key',
    });
  }

  // 6. Email / Notifications / Alimtalk
  const needsNotifications =
    corpus.includes('알림톡') ||
    corpus.includes('문자') ||
    corpus.includes('sms') ||
    corpus.includes('이메일 발송') ||
    corpus.includes('이메일 알림') ||
    corpus.includes('푸시 알림') ||
    corpus.includes('push notification') ||
    corpus.includes('resend') ||
    corpus.includes('smtp');

  if (needsNotifications) {
    detectedIntegrations.push('Email / Notification Dispatch');
    pushItem({
      key: 'RESEND_API_KEY',
      scope: 'SERVER_ONLY',
      required: false,
      category: 'Notifications',
      purpose: '트랜잭션 이메일(예약 확정·비밀번호 재설정 등) 서버 발송 키',
      howToGet: 'Resend Dashboard → API Keys (또는 SMTP 자격증명으로 대체)',
      exampleValue: 're_your_resend_api_key',
    });
  }

  // 7. Maps / Location
  const needsMaps =
    corpus.includes('지도') ||
    corpus.includes('위치') ||
    corpus.includes('google maps') ||
    corpus.includes('카카오맵') ||
    corpus.includes('gps');

  if (needsMaps) {
    detectedIntegrations.push('Maps & Geolocation');
    pushItem({
      key: 'VITE_MAPS_API_KEY',
      scope: 'VITE_PUBLIC',
      required: true,
      category: 'Maps',
      purpose: '브라우저 지도 SDK 렌더링용 키 (반드시 도메인 HTTP Referrer 제한 설정)',
      howToGet: 'Google Cloud Maps Platform 또는 Kakao Developers Web JavaScript 키',
      exampleValue: 'your-referrer-restricted-maps-key',
    });
  }

  const isLocalFirstOnly = detectedIntegrations.length === 0 || explicitlyLocalOnly;

  // Build .env.example text
  const serverItems = items.filter((i) => i.scope === 'SERVER_ONLY');
  const publicItems = items.filter((i) => i.scope === 'VITE_PUBLIC');

  const envLines: string[] = [
    `# ============================================================================`,
    `# ${projectName} — Environment Variables Template (.env.example)`,
    `# Generated automatically from GOGUMA Specifications (Ch.01 / Ch.03 / Ch.04 / Ch.07)`,
    `# Copy this file to ".env" for local development. NEVER commit real ".env" to Git.`,
    `# ============================================================================`,
    ``,
    `# ----------------------------------------------------------------------------`,
    `# [1] SERVER-ONLY SECRETS (NEVER prefix with VITE_ or expose to browser bundle)`,
    `# ----------------------------------------------------------------------------`,
  ];

  for (const item of serverItems) {
    envLines.push(`# [${item.category}] ${item.purpose}`);
    envLines.push(`# 발급 경로: ${item.howToGet}`);
    envLines.push(`${item.key}=${item.exampleValue}`);
    envLines.push('');
  }

  envLines.push(`# ----------------------------------------------------------------------------`);
  envLines.push(`# [2] CLIENT PUBLIC VARIABLES (Bundled into browser JS — safe only for public IDs)`);
  envLines.push(`# ----------------------------------------------------------------------------`);

  for (const item of publicItems) {
    envLines.push(`# [${item.category}] ${item.purpose}`);
    envLines.push(`# 발급 경로: ${item.howToGet}`);
    envLines.push(`${item.key}=${item.exampleValue}`);
    envLines.push('');
  }

  const envExampleText = envLines.join('\n').trim() + '\n';

  // Build docs/09_ENV_SETUP.md enrichment section
  const renderTableRows = (subset: EnvVarSpecItem[]) =>
    subset
      .map(
        (item) =>
          `| \`${item.key}\` | ${item.category} | ${item.required ? '필수' : '선택'} | ${item.purpose} | ${item.howToGet} |`
      )
      .join('\n');

  const envSetupMarkdownSection = `## 3. 자동 추론된 외부 연동 및 환경변수 명세

${
  detectedIntegrations.length > 0
    ? `- **감지된 연동 기능**: ${detectedIntegrations.join(' · ')}`
    : `- **동작 모드**: **100% Local-First (IndexedDB)** — 외부 DB/결제/인증 연동이 감지되지 않아 별도의 원격 시크릿 없이도 브라우저에서 즉시 실행 가능합니다.`
}

### 🔒 서버 전용 비밀 키 (SERVER_ONLY — 브라우저 노출 절대 금지)
> 아래 키들은 반드시 \`server.ts\` 또는 백엔드 API 라우트(\`/api/*\`)에서만 \`process.env\`로 참조하세요. 절대 \`VITE_\` 접두사를 붙이거나 클라이언트 번들에 포함하지 마세요.

| 변수명 | 분류 | 구분 | 용도 | 발급 경로 |
| :--- | :--- | :---: | :--- | :--- |
${renderTableRows(serverItems)}

### 🌐 클라이언트 공개 키 (VITE_PUBLIC — 브라우저 번들 포함 가능)
> 도메인 제한(HTTP Referrer)이나 RLS 정책으로 보호되는 공개 식별자만 포함합니다.

| 변수명 | 분류 | 구분 | 용도 | 발급 경로 |
| :--- | :--- | :---: | :--- | :--- |
${renderTableRows(publicItems)}

### 📄 \`.env.example\` 템플릿 (복사용)
\`\`\`dotenv
${envExampleText.trim()}
\`\`\``;

  return {
    detectedIntegrations,
    isLocalFirstOnly,
    items,
    envExampleText,
    envSetupMarkdownSection,
  };
}
