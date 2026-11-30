import { Language } from '../types';

export type TechGlossaryId =
  | 'RBAC'
  | 'Enum'
  | 'PK_FK'
  | 'Zod'
  | 'PWA'
  | 'LocalFirst'
  | 'REST_API'
  | 'TLS'
  | 'XSS'
  | 'CI_CD'
  | 'Canary'
  | 'SLO'
  | 'KillSwitch'
  | 'LCP'
  | 'OWASP'
  | 'RFC'
  | 'CRUD'
  | 'IndexedDB'
  | 'PostgreSQL';

export interface LocalizedGlossaryCopy {
  title: string;
  analogy: string;
  roleInApp: string;
  tradeoff: string;
}

export interface TechGlossaryEntry {
  id: TechGlossaryId;
  term: string;
  aliases: string[];
  copy: Record<Language, LocalizedGlossaryCopy>;
}

export const TECH_GLOSSARY: Record<TechGlossaryId, TechGlossaryEntry> = {
  RBAC: {
    id: 'RBAC',
    term: 'RBAC',
    aliases: ['RBAC', '역할 기반 접근 제어', 'Role-Based Access Control'],
    copy: {
      ko: {
        title: '역할 기반 접근 제어 (Role-Based Access Control)',
        analogy: '건물 출입카드처럼 “직급·역할”별로 들어갈 수 있는 방과 누를 수 있는 버튼을 나누는 규칙입니다.',
        roleInApp: '일반 손님은 내 예약만 보고, 사장님은 전체 주문을 승인하고, 관리자는 시스템을 설정하도록 권한을 잠급니다.',
        tradeoff: '역할이 많아질수록 화면마다 권한 검사를 챙겨야 하지만, 개인정보 유출과 실수 삭제를 원천 차단합니다.',
      },
      en: {
        title: 'Role-Based Access Control',
        analogy: 'Like building keycards: each role (Customer, Staff, Admin) unlocks only specific rooms and actions.',
        roleInApp: 'Prevents customers from seeing other people’s orders while letting operators approve or refund safely.',
        tradeoff: 'Requires checking permissions on every API/screen, but eliminates accidental data leaks.',
      },
      ja: {
        title: 'ロールベースアクセス制御',
        analogy: 'ビルの入館証のように、役職や役割ごとに入れる部屋と操作できるボタンを分ける仕組みです。',
        roleInApp: '一般ユーザーは自分の履歴のみ、店舗責任者は承認、管理者は全体設定だけを行えるように制御します。',
        tradeoff: '役割が増えると判定箇所が増えますが、誤操作や情報漏洩を根本から防げます。',
      },
      id: {
        title: 'Kontrol Akses Berbasis Peran',
        analogy: 'Seperti kartu akses gedung: setiap peran hanya bisa membuka ruangan dan tombol tertentu.',
        roleInApp: 'Menjaga agar pelanggan hanya melihat datanya sendiri sementara admin dapat mengelola sistem.',
        tradeoff: 'Membutuhkan pengecekan izin di setiap fitur, namun mencegah kebocoran data.',
      },
    },
  },
  Enum: {
    id: 'Enum',
    term: 'Enum',
    aliases: ['Enum', '열거형'],
    copy: {
      ko: {
        title: '고정 선택지 목록 (Enumeration)',
        analogy: '신호등의 “빨강·노랑·초록”처럼 정해진 몇 가지 값만 입력받도록 제한한 드롭다운 목록입니다.',
        roleInApp: '주문 상태가 “대기 / 확정 / 취소” 외의 오타나 엉뚱한 글자로 저장되지 않게 지켜줍니다.',
        tradeoff: '새 상태를 추가하려면 코드 수정이 필요할 수 있지만, 통계 집계와 조건 분기가 100% 정확해집니다.',
      },
      en: {
        title: 'Fixed Choice List (Enumeration)',
        analogy: 'Like a traffic light that only allows Red, Yellow, or Green—no free-form typos.',
        roleInApp: 'Keeps statuses such as Pending, Confirmed, or Canceled consistent across screens and reports.',
        tradeoff: 'Adding new choices later needs a schema update, but prevents broken filters and analytics.',
      },
      ja: {
        title: '固定選択肢リスト (列挙型)',
        analogy: '信号機の「赤・黄・青」のように、決められた値だけを受け付ける固定リストです。',
        roleInApp: '注文ステータスが「保留・確定・取消」以外の表記揺れで壊れないように守ります。',
        tradeoff: '後から選択肢を増やすには定義変更が必要ですが、集計や条件分岐が正確になります。',
      },
      id: {
        title: 'Daftar Pilihan Tetap (Enumerasi)',
        analogy: 'Seperti lampu lalu lintas yang hanya mengizinkan Merah, Kuning, atau Hijau tanpa salah ketik.',
        roleInApp: 'Menjaga status seperti Menunggu, Disetujui, atau Dibatalkan selalu konsisten di seluruh sistem.',
        tradeoff: 'Menambah opsi baru perlu pembaruan skema, namun mencegah kesalahan filter dan laporan.',
      },
    },
  },
  PK_FK: {
    id: 'PK_FK',
    term: 'PK/FK',
    aliases: ['PK/FK', 'PK / FK', 'Primary Key', 'Foreign Key'],
    copy: {
      ko: {
        title: '고유 번호(PK)와 연결 고리(FK)',
        analogy: '주민등록번호(PK)로 사람을 구분하고, 주문서에 적힌 “주문자 번호(FK)”로 두 엑셀 시트를 연결하는 방식입니다.',
        roleInApp: '이름이 같은 회원 두 명이 있어도 헷갈리지 않고 각자의 주문·결제 내역을 정확히 연결합니다.',
        tradeoff: '초기 연결 구조를 잡는 품이 들지만, 나중에 데이터가 수만 건으로 늘어나도 엉키지 않습니다.',
      },
      en: {
        title: 'Primary Key & Foreign Key',
        analogy: 'A unique ID badge (PK) per record, plus a reference ID (FK) linking two spreadsheets together.',
        roleInApp: 'Ensures two users with the same name never get each other’s orders or invoices mixed up.',
        tradeoff: 'Takes upfront planning of table links, yet keeps data clean even at massive scale.',
      },
      ja: {
        title: '主キー(PK)と外部キー(FK)',
        analogy: '個人を識別する固有番号(PK)と、注文表に書かれた「顧客番号(FK)」でシート同士を結ぶ仕組みです。',
        roleInApp: '同姓同名の顧客がいても取り違えず、各自の注文や決済履歴を正確に紐づけます。',
        tradeoff: '最初にテーブル関係を設計する手間はありますが、データが増えても破綻しません。',
      },
      id: {
        title: 'Primary Key & Foreign Key',
        analogy: 'Nomor identitas unik (PK) untuk tiap baris dan nomor referensi (FK) untuk menghubungkan antar tabel.',
        roleInApp: 'Memastikan dua pengguna bernama sama tidak akan tertukar riwayat pesanan atau pembayarannya.',
        tradeoff: 'Perlu perancangan relasi di awal, namun menjaga integritas data saat aplikasi membesar.',
      },
    },
  },
  Zod: {
    id: 'Zod',
    term: 'Zod',
    aliases: ['Zod'],
    copy: {
      ko: {
        title: '런타임 입력값 자동 검문소 (Schema Validator)',
        analogy: '택배 물류센터 입구에서 규격 외 상자를 걸러내는 자동 크기·무게 측정기입니다.',
        roleInApp: '이메일 형식이 틀리거나 음수 금액이 들어올 때 데이터베이스 저장 전에 즉시 막고 친절한 안내를 띄웁니다.',
        tradeoff: '규칙 정의 코드가 조금 늘어나지만, 백엔드·프론트엔드가 엉뚱한 데이터로 멈추는 버그를 크게 줄입니다.',
      },
      en: {
        title: 'Runtime Input Gatekeeper (Schema Validator)',
        analogy: 'An automated scanner at a warehouse entrance that rejects damaged or oversized parcels before sorting.',
        roleInApp: 'Catches invalid emails, missing required fields, or negative prices before data hits your database.',
        tradeoff: 'Adds a thin validation layer, dramatically reducing unexpected crashes and bad records.',
      },
      ja: {
        title: '実行時入力チェック装置 (スキーマ検証)',
        analogy: '倉庫の入口で規格外の荷物を弾く自動サイズ・重量検査機のような仕組みです。',
        roleInApp: 'メール形式の誤りやマイナスの金額などがDBへ保存される前に即座にブロックします。',
        tradeoff: '定義記述が少し増えますが、不正データによる画面クラッシュを激減させます。',
      },
      id: {
        title: 'Pemeriksa Input Otomatis (Validator Skema)',
        analogy: 'Mesin pemindai di pintu gudang yang menolak paket di luar ukuran sebelum masuk sistem.',
        roleInApp: 'Mencegah format email salah atau harga negatif masuk ke basis data dan menyebabkan galat.',
        tradeoff: 'Menambah sedikit aturan definisi, tetapi sangat menekan bug data rusak.',
      },
    },
  },
  PWA: {
    id: 'PWA',
    term: 'PWA',
    aliases: ['PWA'],
    copy: {
      ko: {
        title: '설치 가능한 웹 앱 (Progressive Web App)',
        analogy: '웹사이트 주소로 접속하지만 스마트폰 홈 화면에 아이콘을 추가해 일반 앱처럼 여는 기술입니다.',
        roleInApp: '앱스토어 심사(1~2주) 없이도 고객 폰에 바로 설치되고, 인터넷이 끊겨도 기본 화면이 열립니다.',
        tradeoff: 'iOS 일부 하드웨어 기능(NFC 등)엔 제약이 있지만, 개발 비용과 배포 속도를 절반 이하로 줄여줍니다.',
      },
      en: {
        title: 'Installable Web App (Progressive Web App)',
        analogy: 'A website you can pin to a phone home screen so it opens full-screen like a native mobile app.',
        roleInApp: 'Bypasses App Store review delays and keeps working smoothly on spotty mobile networks.',
        tradeoff: 'Limited access to niche iOS hardware APIs, yet cuts build and release cost dramatically.',
      },
      ja: {
        title: 'インストール可能なWebアプリ',
        analogy: 'URLから開けますが、スマホのホーム画面にアイコンを追加して専用アプリのように動かせる技術です。',
        roleInApp: 'アプリストア審査なしで即配布でき、通信が不安定な環境でも基本画面を表示できます。',
        tradeoff: '一部のiOS固有機能には制約がありますが、開発費とリリース期間を大幅に抑えられます。',
      },
      id: {
        title: 'Aplikasi Web Dapat Diinstal',
        analogy: 'Situs web yang bisa disematkan ke layar utama ponsel agar terbuka seperti aplikasi asli.',
        roleInApp: 'Tidak perlu menunggu review toko aplikasi dan tetap responsif saat sinyal lemah.',
        tradeoff: 'Akses fitur perangkat keras tertentu terbatas, namun memangkas biaya dan waktu rilis.',
      },
    },
  },
  LocalFirst: {
    id: 'LocalFirst',
    term: 'Local-First',
    aliases: ['Local-First', '로컬 퍼스트'],
    copy: {
      ko: {
        title: '내 기기 우선 저장 구조 (Local-First)',
        analogy: '클라우드에 매번 물어보지 않고 내 노트북·폰 안의 서랍에 먼저 저장해 0초 반응 속도를 내는 방식입니다.',
        roleInApp: '서버 장애나 로그인 없이도 작업 내용이 즉시 저장되며 서버 유지 비용이 거의 들지 않습니다.',
        tradeoff: '여러 기기에서 동시에 협업하려면 별도 동기화 서버가 필요하지만, 개인·보안 중심 툴엔 최적입니다.',
      },
      en: {
        title: 'Device-First Storage Architecture',
        analogy: 'Saving directly in your own desk drawer first instead of mailing every page to a remote warehouse.',
        roleInApp: 'Instant 0ms saving, works 100% offline, and costs virtually zero in server bills.',
        tradeoff: 'Multi-user real-time collaboration needs an extra sync layer, ideal for solo or privacy-first tools.',
      },
      ja: {
        title: 'ローカル優先保存アーキテクチャ',
        analogy: '毎回クラウドへ問い合わせず、まず自分の端末内の引き出しに保存して待機時間ゼロを実現する方式です。',
        roleInApp: 'ネット切断時でも即座に保存され、サーバー維持コストをほぼゼロに抑えられます。',
        tradeoff: '複数人での同時編集には同期サーバーが必要ですが、個人・機密ツールに最適です。',
      },
      id: {
        title: 'Arsitektur Simpan-di-Perangkat Utama',
        analogy: 'Menyimpan catatan di laci meja Anda sendiri terlebih dahulu alih-alih mengirimkannya ke gudang jauh.',
        roleInApp: 'Penyimpanan instan tanpa jeda, tetap jalan saat offline, dan biaya server sangat minimal.',
        tradeoff: 'Kolaborasi tim real-time memerlukan tambahan lapisan sinkronisasi.',
      },
    },
  },
  REST_API: {
    id: 'REST_API',
    term: 'REST API',
    aliases: ['REST API', 'RESTful API', 'API'],
    copy: {
      ko: {
        title: '프론트-백엔드 표준 주문 창구 (REST API)',
        analogy: '식당 홀(화면)에서 주방(서버·DB)으로 주문서를 전달하고 요리를 받아오는 표준화된 서빙 규칙입니다.',
        roleInApp: '화면에서 “예약 저장” 버튼을 누르면 안전하게 서버 DB에 기록하고 결과를 돌려받습니다.',
        tradeoff: '엔드포인트(창구) 수를 설계해야 하지만, 웹·모바일·외부 파트너 모두 같은 창구를 재사용할 수 있습니다.',
      },
      en: {
        title: 'Standard Client-Server Request Protocol',
        analogy: 'The waiter taking structured orders from your table (UI) to the kitchen (Database) and bringing back dishes.',
        roleInApp: 'Connects your buttons and forms reliably to database reads, writes, and third-party services.',
        tradeoff: 'Requires defining clean URL contracts, yet lets web and mobile apps share one backend.',
      },
      ja: {
        title: '画面とサーバーを繋ぐ標準窓口',
        analogy: 'レストランの客席(画面)から厨房(サーバー・DB)へ注文票を渡し、料理を受け取る共通ルールです。',
        roleInApp: '保存ボタンを押したとき、安全にデータを記録して最新の状態を受け取ります。',
        tradeoff: '窓口の設計が必要ですが、Webとスマホアプリの両方から同じ仕組みを再利用できます。',
      },
      id: {
        title: 'Protokol Pertukaran Data Standar',
        analogy: 'Pelayan restoran yang mengantar pesanan dari meja (layar UI) ke dapur (server/database) secara terstruktur.',
        roleInApp: 'Menghubungkan tombol di aplikasi Anda ke penyimpanan basis data secara aman dan konsisten.',
        tradeoff: 'Perlu merancang daftar rute permintaan, namun dapat dipakai ulang oleh web maupun aplikasi seluler.',
      },
    },
  },
  TLS: {
    id: 'TLS',
    term: 'TLS',
    aliases: ['TLS', 'TLS 1.3', 'HTTPS'],
    copy: {
      ko: {
        title: '전송 구간 암호화 잠금 (HTTPS / TLS)',
        analogy: '내용물을 엽서 대신 밀봉된 금고 가방에 넣어 배송해 중간에서 누구도 훔쳐보지 못하게 하는 잠금장치입니다.',
        roleInApp: '사용자의 비밀번호, 전화번호, 결제 정보가 카페 와이파이 같은 공용망에서도 안전하게 오갑니다.',
        tradeoff: '모던 호스팅에서는 무료로 자동 적용되며, 사실상 모든 상용 서비스의 필수 기본값입니다.',
      },
      en: {
        title: 'Encrypted Network Tunnel (HTTPS / TLS)',
        analogy: 'Sending valuables inside a locked armored pouch instead of an open postcard.',
        roleInApp: 'Protects logins, customer contacts, and payments from eavesdropping on public Wi-Fi.',
        tradeoff: 'Included free on modern hosting platforms; strictly mandatory for any live product.',
      },
      ja: {
        title: '通信経路の暗号化ロック (HTTPS / TLS)',
        analogy: 'ハガキではなく鍵付きの頑丈なケースで荷物を運び、途中で盗み見られないようにする技術です。',
        roleInApp: 'ログイン情報や個人情報が公共Wi-Fi上でも安全にやり取りされます。',
        tradeoff: '現代のクラウドでは無料・自動で有効になり、商用サービスでは必須の基本要件です。',
      },
      id: {
        title: 'Enkripsi Jalur Komunikasi (HTTPS / TLS)',
        analogy: 'Mengirim surat di dalam brankas terkunci alih-alih kartu pos terbuka agar tidak disadap di jalan.',
        roleInApp: 'Melindungi kata sandi, kontak pelanggan, dan transaksi pembayaran di jaringan publik.',
        tradeoff: 'Sudah tersedia gratis dan otomatis di hosting modern; wajib untuk layanan produksi.',
      },
    },
  },
  XSS: {
    id: 'XSS',
    term: 'XSS',
    aliases: ['XSS'],
    copy: {
      ko: {
        title: '악성 스크립트 삽입 공격 방어 (Cross-Site Scripting)',
        analogy: '게시판 글에 몰래 숨긴 가짜 실행 명령어를 자동으로 무력화해 일반 글자로만 보이게 만드는 필터입니다.',
        roleInApp: '악의적인 사용자가 댓글이나 입력창에 해킹 코드를 넣어도 다른 사용자 화면에서 실행되지 않습니다.',
        tradeoff: '서식 있는 HTML을 직접 그릴 때 정제(Sanitization) 과정이 필요하지만, 계정 탈취 사고를 막아줍니다.',
      },
      en: {
        title: 'Malicious Script Injection Defense',
        analogy: 'Disarming hidden executable traps inside user comments so they render harmlessly as plain text.',
        roleInApp: 'Stops attackers from hijacking user sessions through crafted inputs or imported notes.',
        tradeoff: 'Requires escaping/sanitizing raw HTML, which modern React bindings handle cleanly by default.',
      },
      ja: {
        title: '悪意あるスクリプト混入の防御',
        analogy: '投稿文に紛れ込んだ不正な実行命令を無害化し、ただの文字として表示する安全フィルターです。',
        roleInApp: '入力欄に攻撃コードが入力されても、他の利用者の画面で実行されるのを防ぎます。',
        tradeoff: 'HTMLを直接描画する箇所の無害化が必要ですが、アカウント乗っ取りを防止します。',
      },
      id: {
        title: 'Perlindungan Injeksi Skrip Berbahaya',
        analogy: 'Menjinakkan perintah tersembunyi di dalam komentar pengguna agar hanya tampil sebagai teks biasa.',
        roleInApp: 'Mencegah peretas mencuri sesi pengguna lain melalui isian formulir atau teks catatan.',
        tradeoff: 'Membutuhkan pembersihan (sanitasi) sebelum menampilkan HTML mentah.',
      },
    },
  },
  CI_CD: {
    id: 'CI_CD',
    term: 'CI/CD',
    aliases: ['CI/CD'],
    copy: {
      ko: {
        title: '자동 검사 및 배포 파이프라인',
        analogy: '공장 컨베이어 벨트처럼 코드가 수정될 때마다 자동으로 불량 검사를 돌리고 통과 시에만 사이트에 반영하는 체계입니다.',
        roleInApp: '개발자(또는 AI)가 코드를 고쳤을 때 기존 기능이 망가지지 않았는지 자동 테스트 후 안전하게 배포합니다.',
        tradeoff: '초기 설정에 1~2시간이 들지만, 수동 업로드 실수와 야간 장애를 획기적으로 줄여줍니다.',
      },
      en: {
        title: 'Automated Build, Test & Deploy Pipeline',
        analogy: 'An automated factory inspection belt that tests every change before shipping it to customers.',
        roleInApp: 'Verifies TypeScript builds and automated checks automatically whenever new code is merged.',
        tradeoff: 'Takes brief initial setup, then eliminates manual deployment mistakes permanently.',
      },
      ja: {
        title: '自動テスト・自動デプロイ基盤',
        analogy: '工場の検査ラインのように、コード変更ごとに自動チェックを行い合格したものだけを公開する仕組みです。',
        roleInApp: 'AIや開発者が修正を加えても既存機能が壊れていないか確認し、安全に反映します。',
        tradeoff: '初期設定に少し手間がかかりますが、手作業による公開ミスをなくせます。',
      },
      id: {
        title: 'Otomatisasi Pengujian & Rilis Kode',
        analogy: 'Sabuk inspeksi pabrik otomatis yang menguji setiap perubahan kode sebelum diterbitkan ke pengguna.',
        roleInApp: 'Memastikan pembaruan tidak merusak fitur lama sebelum tayang secara otomatis.',
        tradeoff: 'Butuh penyiapan awal singkat, lalu menghilangkan kesalahan rilis manual.',
      },
    },
  },
  Canary: {
    id: 'Canary',
    term: 'Canary',
    aliases: ['Canary', '카나리'],
    copy: {
      ko: {
        title: '소수 사용자 먼저 점진적 오픈 (카나리 배포)',
        analogy: '새 레시피를 전체 매장에 한꺼번에 내지 않고 1% → 10% 손님에게 먼저 선보여 반응을 살피는 방식입니다.',
        roleInApp: '신규 기능에 예상치 못한 오류가 있어도 전체 고객 100%가 동시에 피해를 보지 않도록 방어합니다.',
        tradeoff: '피처 플래그 도구가 필요하지만, 대규모 장애 위험 없이 안심하고 배포할 수 있습니다.',
      },
      en: {
        title: 'Gradual Phased Rollout (1% → 100%)',
        analogy: 'Testing a new menu item at 1% of tables first before rolling it out across every branch.',
        roleInApp: 'Limits blast radius if an unexpected bug slips into production after launch.',
        tradeoff: 'Needs feature flags or staged routing, but makes releases dramatically safer.',
      },
      ja: {
        title: '段階的ロールアウト (カナリア公開)',
        analogy: '新メニューを全店一斉に出すのではなく、1% → 10%のお客さまに先行提供して様子を見る方法です。',
        roleInApp: '万が一不具合があっても全ユーザーへの影響を最小限に食い止められます。',
        tradeoff: 'Feature Flag等の制御が必要ですが、大規模障害のリスクを抑えられます。',
      },
      id: {
        title: 'Rilis Bertahap (Canary Rollout)',
        analogy: 'Menguji menu baru ke 1% pelanggan terlebih dahulu sebelum diluncurkan ke seluruh cabang.',
        roleInApp: 'Membatasi dampak gangguan jika ada bug tak terduga setelah pembaruan tayang.',
        tradeoff: 'Memerlukan pengatur fitur (feature flag), namun rilis jauh lebih aman.',
      },
    },
  },
  SLO: {
    id: 'SLO',
    term: 'SLO',
    aliases: ['SLO', 'SLA'],
    copy: {
      ko: {
        title: '서비스 신뢰도 목표 수치 (Service Level Objective)',
        analogy: '“배달은 30분 이내, 오배송률 0.5% 미만”처럼 우리 서비스가 반드시 지켜야 할 품질 약속입니다.',
        roleInApp: '화면 응답 속도(예: 0.2초 이내)나 오류율 기준을 정해두고 기준을 벗어나면 즉시 경보를 울립니다.',
        tradeoff: '지표 수집 장치가 필요하지만, 사용자 불만이 터지기 전에 문제를 수치로 먼저 포착할 수 있습니다.',
      },
      en: {
        title: 'Reliability & Speed Target (SLO)',
        analogy: 'A clear kitchen promise like “99% of orders served in under 10 minutes with under 0.5% mistakes.”',
        roleInApp: 'Sets concrete uptime and response-time thresholds that trigger alerts before users complain.',
        tradeoff: 'Needs basic monitoring telemetry, turning vague “feels slow” into measurable engineering goals.',
      },
      ja: {
        title: 'サービス品質目標 (SLO)',
        analogy: '「注文から10分以内提供、ミス率0.5%未満」のような、守るべき品質の約束数値です。',
        roleInApp: '応答速度や稼働率の基準を定め、閾値を下回ったら即座に通知を受け取ります。',
        tradeoff: '計測基盤が必要ですが、ユーザーからの苦情前に異変を検知できます。',
      },
      id: {
        title: 'Target Kualitas Layanan (SLO)',
        analogy: 'Janji mutu terukur seperti “99% pesanan tiba di bawah 30 menit dengan tingkat kesalahan < 0.5%”.',
        roleInApp: 'Menetapkan ambang batas kecepatan dan kestabilan agar masalah terdeteksi lebih awal.',
        tradeoff: 'Memerlukan pemantauan dasar, mengubah keluhan abstrak menjadi metrik yang jelas.',
      },
    },
  },
  KillSwitch: {
    id: 'KillSwitch',
    term: 'Kill-Switch',
    aliases: ['Kill-Switch', 'Kill Switch'],
    copy: {
      ko: {
        title: '비상 기능 즉시 차단 스위치 (Kill-Switch)',
        analogy: '에스컬레이터나 기계에 문제가 생겼을 때 1초 만에 멈추는 빨간 비상 정지 버튼입니다.',
        roleInApp: '방금 올린 신규 기능에서 결제 오류가 나면 코드를 다시 배포하지 않고 스위치 하나로 즉시 예전 상태로 되돌립니다.',
        tradeoff: '설정에 약간의 작업이 들지만, 장애 복구 시간을 몇 시간에서 60초 이내로 단축합니다.',
      },
      en: {
        title: 'Instant Emergency Off-Switch',
        analogy: 'A big red emergency stop button that halts a faulty new feature in seconds without redeploying code.',
        roleInApp: 'Lets operators disable a broken flow or revert within 60 seconds during an incident.',
        tradeoff: 'Adds a simple feature-toggle check, slashing outage recovery from hours to seconds.',
      },
      ja: {
        title: '緊急機能停止スイッチ',
        analogy: '機械の異常時にコード再配布なしで1秒で機能を止められる非常停止ボタンです。',
        roleInApp: '新機能で障害が起きた際、スイッチ一つで60秒以内に安全な状態へ切り戻します。',
        tradeoff: 'フラグ判定の実装が少し増えますが、障害復旧時間を劇的に短縮できます。',
      },
      id: {
        title: 'Sakelar Pemutus Darurat (Kill-Switch)',
        analogy: 'Tombol berhenti darurat yang langsung mematikan fitur bermasalah dalam hitungan detik tanpa deploy ulang.',
        roleInApp: 'Memungkinkan pengelola mematikan fitur yang error dalam 60 detik saat terjadi insiden.',
        tradeoff: 'Menambah pemeriksaan toggle sederhana, memangkas waktu pemulihan secara drastis.',
      },
    },
  },
  LCP: {
    id: 'LCP',
    term: 'LCP',
    aliases: ['LCP', 'Core Web Vitals'],
    copy: {
      ko: {
        title: '첫 화면 주요 콘텐츠 표시 속도 (Largest Contentful Paint)',
        analogy: '가게 문을 열고 들어갔을 때 메뉴판이 눈앞에 완전히 펼쳐지기까지 걸리는 시간입니다.',
        roleInApp: '사용자가 기다리다 이탈하지 않도록 보통 1.8초~2.5초 이내에 핵심 화면이 뜨게 관리합니다.',
        tradeoff: '이미지 압축과 코드 분할에 신경 써야 하지만, 모바일 이탈률 감소와 검색 노출(SEO)에 직결됩니다.',
      },
      en: {
        title: 'Main Screen Load Speed (Core Web Vitals)',
        analogy: 'How many seconds pass between opening a shop door and seeing the main display ready.',
        roleInApp: 'Targets under 1.8s–2.5s so mobile visitors don’t bounce before the app renders.',
        tradeoff: 'Requires optimizing images and bundle splitting, directly boosting retention and SEO.',
      },
      ja: {
        title: 'メイン画面の表示完了速度',
        analogy: 'お店のドアを開けてから主役のメニューや画面が目の前に完全に表示されるまでの時間です。',
        roleInApp: '利用者が待たずに離脱しないよう、1.8秒〜2.5秒以内の表示を目安に最適化します。',
        tradeoff: '画像圧縮やコード分割の手間はありますが、離脱率低下とSEOに直結します。',
      },
      id: {
        title: 'Kecepatan Muat Konten Utama (LCP)',
        analogy: 'Berapa detik yang dibutuhkan sejak membuka pintu toko hingga etalase utama terlihat jelas.',
        roleInApp: 'Menjaga layar utama muncul di bawah 1,8–2,5 detik agar pengunjung tidak langsung pergi.',
        tradeoff: 'Perlu optimasi gambar dan ukuran bundel kode, berdampak langsung pada retensi & SEO.',
      },
    },
  },
  OWASP: {
    id: 'OWASP',
    term: 'OWASP',
    aliases: ['OWASP'],
    copy: {
      ko: {
        title: '국제 웹 보안 표준 점검표 (OWASP Top 10)',
        analogy: '소방청에서 정한 “건물 화재 예방 10대 필수 점검표” 같은 국제 보안 체크리스트입니다.',
        roleInApp: '권한 우회, SQL 인젝션, 취약한 비밀번호 저장 등 가장 흔한 해킹 경로 10가지를 사전에 점검합니다.',
        tradeoff: '출시 전 체크 항목이 늘어나지만, 치명적인 보안 사고와 법적 책임을 예방합니다.',
      },
      en: {
        title: 'Global Web Security Checklist (OWASP Top 10)',
        analogy: 'An international fire-safety inspection checklist covering the 10 most common building hazards.',
        roleInApp: 'Guides security audits against broken access control, injection flaws, and exposed secrets.',
        tradeoff: 'Adds pre-launch QA verification, protecting customer trust and legal compliance.',
      },
      ja: {
        title: '国際Webセキュリティ標準チェックリスト',
        analogy: '消防署の「建物防災10大点検項目」にあたる、世界標準のセキュリティ確認基準です。',
        roleInApp: '権限回避やインジェクション攻撃など、最も多い脆弱性10項目を事前に点検します。',
        tradeoff: '公開前の確認工数は増えますが、重大な情報漏洩事故を未然に防ぎます。',
      },
      id: {
        title: 'Standar Keamanan Web Global (OWASP)',
        analogy: 'Daftar periksa keselamatan kebakaran internasional untuk mencegah 10 celah keamanan paling umum.',
        roleInApp: 'Memandu audit keamanan sebelum rilis dari celah akses tidak sah maupun kebocoran data.',
        tradeoff: 'Menambah langkah pengujian pra-rilis, namun melindungi kepercayaan pengguna.',
      },
    },
  },
  RFC: {
    id: 'RFC',
    term: 'RFC',
    aliases: ['RFC'],
    copy: {
      ko: {
        title: '개발 착수 전 설계 합의서 (Request for Comments)',
        analogy: '집을 짓기 전에 건축주와 시공사가 “방 개수·배관·창문 위치”를 최종 도장에 찍어 확정하는 청사진 합의입니다.',
        roleInApp: '코드를 짠 뒤 “이 기능이 아니었는데”라며 처음부터 다시 뜯어고치는 재작업을 막아줍니다.',
        tradeoff: '기획 초반에 1~2일 논의 시간이 들지만, 전체 개발 기간과 AI 수정 횟수를 대폭 줄입니다.',
      },
      en: {
        title: 'Pre-Build Architecture Sign-Off (RFC)',
        analogy: 'Signing off on house blueprints before pouring concrete so walls aren’t torn down later.',
        roleInApp: 'Locks screen flows, data fields, and rules before coding or AI code-generation starts.',
        tradeoff: 'Requires brief upfront alignment, saving huge rework cycles during implementation.',
      },
      ja: {
        title: '実装前の設計合意書 (RFC)',
        analogy: '家を建てる前に間取りや配線を最終確定し、着工後のやり直しを防ぐ設計図の合意です。',
        roleInApp: 'コード生成後に「イメージと違う」と作り直す手戻りを防ぎます。',
        tradeoff: '最初に合意確認の手間はありますが、全体の開発工数を大幅に削減できます。',
      },
      id: {
        title: 'Dokumen Kesepakatan Desain Awal (RFC)',
        analogy: 'Menyetujui cetak biru bangunan sebelum mengecor beton agar tidak membongkar dinding di tengah jalan.',
        roleInApp: 'Mengunci alur layar dan skema data sebelum penulisan kode atau AI dimulai.',
        tradeoff: 'Butuh waktu review singkat di awal, namun menghemat banyak perbaikan ulang.',
      },
    },
  },
  CRUD: {
    id: 'CRUD',
    term: 'CRUD',
    aliases: ['CRUD'],
    copy: {
      ko: {
        title: '데이터 4대 기본 동작 (생성·조회·수정·삭제)',
        analogy: '수첩에 새 메모를 쓰고(Create), 읽어보고(Read), 고치고(Update), 지우는(Delete) 4가지 기본 행동입니다.',
        roleInApp: '거의 모든 서비스의 핵심 화면은 결국 이 4가지 동작에 누가 무엇을 할 수 있는지(권한)를 정하는 일입니다.',
        tradeoff: '개념은 단순하지만, 삭제 시 완전 삭제 vs 보관(Soft Delete) 여부를 미리 정해야 데이터 복구가 가능합니다.',
      },
      en: {
        title: 'Create, Read, Update, Delete (4 Core Data Actions)',
        analogy: 'Writing a note (Create), reading it (Read), editing it (Update), and erasing it (Delete).',
        roleInApp: 'Defines what each user role is allowed to do with orders, profiles, or posts.',
        tradeoff: 'Simple to grasp; deciding early between hard delete vs. archive prevents accidental data loss.',
      },
      ja: {
        title: 'データ基本4操作 (作成・参照・更新・削除)',
        analogy: 'ノートに書き(Create)、読み(Read)、書き直し(Update)、消す(Delete)という4つの基本操作です。',
        roleInApp: '画面ごとに各役割がどの操作まで許可されるかを決める基礎になります。',
        tradeoff: '論理削除(アーカイブ)にするか完全削除にするかを事前に決めることで誤削除から守れます。',
      },
      id: {
        title: '4 Operasi Dasar Data (Buat, Baca, Ubah, Hapus)',
        analogy: 'Menulis catatan (Create), membacanya (Read), mengedit (Update), dan menghapusnya (Delete).',
        roleInApp: 'Menjadi dasar pengaturan izin peran atas data pesanan, profil, atau konten.',
        tradeoff: 'Menentukan sejak awal apakah hapus bersifat permanen atau arsip mencegah kehilangan data.',
      },
    },
  },
  IndexedDB: {
    id: 'IndexedDB',
    term: 'IndexedDB',
    aliases: ['IndexedDB'],
    copy: {
      ko: {
        title: '브라우저 내장 대용량 데이터베이스',
        analogy: '웹 브라우저 안에 기본 내장된 개인 금고 겸 미니 창고로, 별도 회원가입이나 서버 없이도 데이터를 저장합니다.',
        roleInApp: '고구마 스튜디오처럼 사용자 기기 안에서만 작업물을 안전하게 보관·유지할 때 사용합니다.',
        tradeoff: '서버 비용이 0원이고 개인정보가 밖으로 나가지 않지만, 다른 PC/폰에서 보려면 내보내기나 동기화가 필요합니다.',
      },
      en: {
        title: 'Built-in Browser Database',
        analogy: 'A private storage locker inside your web browser that saves large records without needing a remote server.',
        roleInApp: 'Powers local-first apps and prototypes with zero backend cost and full privacy.',
        tradeoff: 'Data stays on that specific device unless synced to a cloud DB or exported as JSON.',
      },
      ja: {
        title: 'ブラウザ内蔵の大容量データベース',
        analogy: 'Webブラウザの中に標準装備された個人金庫で、サーバー契約なしでもデータを永続保存できます。',
        roleInApp: '端末内だけで完結する高速・高プライバシーなアプリ保存先として使われます。',
        tradeoff: 'サーバー費用ゼロですが、別端末と共有するにはエクスポートやクラウド同期が必要です。',
      },
      id: {
        title: 'Basis Data Bawaan Browser',
        analogy: 'Brankas penyimpanan lokal di dalam browser yang menyimpan data besar tanpa perlu server jarak jauh.',
        roleInApp: 'Mendukung aplikasi local-first dengan biaya server nol dan privasi penuh.',
        tradeoff: 'Data tersimpan di perangkat tersebut saja kecuali diekspor atau disinkronkan ke cloud.',
      },
    },
  },
  PostgreSQL: {
    id: 'PostgreSQL',
    term: 'PostgreSQL',
    aliases: ['PostgreSQL', 'Postgres', 'Supabase', 'SQL DDL'],
    copy: {
      ko: {
        title: '검증된 표준 관계형 데이터베이스 (PostgreSQL / Supabase)',
        analogy: '서로 연결된 수많은 엑셀 장부를 오차 없이 관리하고 수백만 건도 순식간에 찾아주는 대형 금고 시스템입니다.',
        roleInApp: '회원 로그인, 주문, 결제 정산처럼 기기 간 공유와 데이터 정확성이 중요한 서비스의 표준 저장소입니다.',
        tradeoff: '서버/클라우드 계정 설정이 필요하지만, 나중에 서비스가 커져도 데이터 구조를 갈아엎을 필요가 없습니다.',
      },
      en: {
        title: 'Industry-Standard Relational Database',
        analogy: 'An industrial-grade vault managing linked spreadsheets cleanly across millions of records.',
        roleInApp: 'Recommended whenever multiple users log in, pay, or share live data across devices.',
        tradeoff: 'Requires cloud hosting (e.g., Supabase/Cloud SQL), yet scales seamlessly as your product grows.',
      },
      ja: {
        title: '標準的なリレーショナルデータベース',
        analogy: '複数の連携シートを正確に管理し、数百万件のデータも高速に検索できる堅牢な金庫システムです。',
        roleInApp: '会員登録・決済・複数端末同期が必要なWeb/アプリで最も標準的に選ばれます。',
        tradeoff: 'クラウド設定が必要ですが、将来サービスが拡大してもデータ基盤を作り直す必要がありません。',
      },
      id: {
        title: 'Basis Data Relasional Standar Industri',
        analogy: 'Brankas berskala besar yang mengelola tabel saling terhubung dengan akurasi tinggi hingga jutaan baris.',
        roleInApp: 'Pilihan utama saat pengguna perlu login, bertransaksi, dan sinkronisasi lintas perangkat.',
        tradeoff: 'Memerlukan layanan cloud (mis. Supabase/Cloud SQL), namun sangat siap untuk pertumbuhan jangka panjang.',
      },
    },
  },
};

export const CHAPTER_GLOSSARY_IDS: Record<number, TechGlossaryId[]> = {
  1: ['PWA', 'LocalFirst'],
  2: ['RBAC', 'CRUD'],
  3: ['CRUD', 'REST_API'],
  4: ['PK_FK', 'Enum', 'Zod'],
  5: [],
  6: ['REST_API'],
  7: ['LocalFirst', 'IndexedDB', 'PostgreSQL', 'REST_API', 'TLS', 'XSS', 'OWASP'],
  8: ['RFC', 'CI_CD', 'Canary', 'SLO', 'KillSwitch', 'LCP', 'OWASP'],
  9: ['RFC', 'CI_CD', 'OWASP'],
};

const ALIAS_LOOKUP: Array<{ pattern: string; termId: TechGlossaryId }> = Object.values(TECH_GLOSSARY)
  .flatMap((entry) =>
    entry.aliases.map((alias) => ({ pattern: alias, termId: entry.id }))
  )
  .sort((a, b) => b.pattern.length - a.pattern.length);

export type GlossaryToken =
  | { type: 'text'; value: string }
  | { type: 'term'; value: string; termId: TechGlossaryId };

/**
 * Safely splits plain text into ordinary runs and recognized technical term matches
 * (each term matched at most once per block to keep UI calm and readable).
 */
export function tokenizeGlossaryTerms(text: string): GlossaryToken[] {
  if (!text) return [];
  const escaped = ALIAS_LOOKUP.map((item) =>
    item.pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  );
  const regex = new RegExp(`\\b(${escaped.join('|')})\\b`, 'g');
  const seenTerms = new Set<TechGlossaryId>();
  const tokens: GlossaryToken[] = [];

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const matchedStr = match[0];
    const found = ALIAS_LOOKUP.find((a) => a.pattern === matchedStr);
    if (!found || seenTerms.has(found.termId)) {
      continue;
    }
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }
    tokens.push({ type: 'term', value: matchedStr, termId: found.termId });
    seenTerms.add(found.termId);
    lastIndex = match.index + matchedStr.length;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return tokens.length > 0 ? tokens : [{ type: 'text', value: text }];
}
