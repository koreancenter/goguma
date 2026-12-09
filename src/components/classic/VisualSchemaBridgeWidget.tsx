import React, { useState, useMemo } from 'react';
import {
  Table,
  Sparkles,
  Check,
  Calendar,
  ToggleLeft,
  Hash,
  AlignLeft,
  Mail,
  Phone,
  FileText,
  Eye,
  Plus,
  Trash2,
  Link2,
  Lock,
  FileCode,
  Circle,
} from 'lucide-react';
import {
  DomainEntitySpec,
  EntityRelationType,
  SitePlan,
} from '../../types';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  compileMultiEntitySqlDdl,
  compileMultiEntityTypeScript,
  resolveMultiEntitySchemas,
  serializeEntitiesToDataColumnsText,
  toPascalCaseEntity,
  toSnakePluralTable,
} from '../../lib/schemaTranslator';
import { TermBadge } from '../guide/TermBadge';
import { Tooltip } from '../guide/Tooltip';

export interface SchemaFieldMapping {
  id: string;
  domainName: string;
  fieldName: string;
  snakeName: string;
  uiComponent: string;
  uiIcon: React.ElementType;
  tsType: string;
  sqlType: string;
  sampleValue: string;
  validationRule: string;
  isRequired: boolean;
}

interface VisualSchemaBridgeWidgetProps {
  rawInput: string;
  plan: SitePlan;
  setPlan?: (plan: SitePlan) => void;
  onInputChange: (chapterId: number, sectionKey: string, text: string) => void;
  largeTextMode?: boolean;
  isLocked?: boolean;
}

interface MultiEntityPreset {
  name: string;
  summary: string;
  entities: DomainEntitySpec[];
}

export const VisualSchemaBridgeWidget: React.FC<VisualSchemaBridgeWidgetProps> = ({
  rawInput,
  plan,
  setPlan,
  onInputChange,
  largeTextMode = false,
  isLocked = false,
}) => {
  const { pick } = useLanguage();
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);
  const [copiedNotification, setCopiedNotification] = useState<string | null>(null);
  const [newRelTargetId, setNewRelTargetId] = useState<string>('');
  const [newRelType, setNewRelType] = useState<EntityRelationType>('1:N');

  const resolvedEntities = useMemo(
    () =>
      resolveMultiEntitySchemas(plan, rawInput, {
        reservedCamelKeys: ['id', 'createdAt', 'updatedAt', 'status'],
        reservedSnakeKeys: ['id', 'created_at', 'updated_at', 'status'],
      }),
    [plan, rawInput]
  );

  // If no entity exists yet, expose a virtual placeholder entity for editing UI
  const entitiesForUi: DomainEntitySpec[] = useMemo(() => {
    if (resolvedEntities.length > 0) {
      return resolvedEntities.map((ent) => ({
        id: ent.id,
        name: ent.name,
        tableName: ent.tableName,
        description: ent.description || '',
        fieldsRaw: ent.fieldsRaw,
        relations: ent.relations.map((r) => ({
          id: r.id,
          targetEntityId: r.targetEntityId,
          targetEntityName: r.targetEntityName,
          type: r.type,
          foreignKey: r.foreignKeyCamel,
          description: r.description,
        })),
      }));
    }
    return [
      {
        id: 'entity_1',
        name: 'MainRecord',
        tableName: 'main_records',
        description: '',
        fieldsRaw: '',
        relations: [],
      },
    ];
  }, [resolvedEntities]);

  const activeEntitySpec = useMemo(() => {
    return (
      entitiesForUi.find((e) => e.id === selectedEntityId) || entitiesForUi[0]
    );
  }, [entitiesForUi, selectedEntityId]);

  const activeResolvedEntity = useMemo(() => {
    return (
      resolvedEntities.find((e) => e.id === activeEntitySpec.id) ||
      resolvedEntities[0] ||
      null
    );
  }, [resolvedEntities, activeEntitySpec.id]);

  const siblingTargets = useMemo(
    () => entitiesForUi.filter((e) => e.id !== activeEntitySpec.id),
    [entitiesForUi, activeEntitySpec.id]
  );

  const effectiveTargetId = useMemo(() => {
    if (siblingTargets.some((t) => t.id === newRelTargetId)) {
      return newRelTargetId;
    }
    return siblingTargets[0]?.id || '';
  }, [siblingTargets, newRelTargetId]);

  const commitEntities = (nextEntities: DomainEntitySpec[]) => {
    if (isLocked) return;
    if (setPlan) {
      setPlan({
        ...plan,
        dataModel: {
          entities: nextEntities,
        },
      });
    }
    const serialized = serializeEntitiesToDataColumnsText(nextEntities);
    onInputChange(4, 'data_columns', serialized);
  };

  const presetDomainTemplates: MultiEntityPreset[] = useMemo(
    () => [
      {
        name: pick({
          ko: '예약 · 결제 3종 모델',
          en: 'Booking + User + Payment',
          ja: '予約・決済 3種モデル',
          id: 'Model Booking + User + Payment',
        }),
        summary: 'User 1:N Booking 1:1 Payment',
        entities: [
          {
            id: 'ent_user',
            name: 'User',
            tableName: 'users',
            description: '서비스 회원 및 권한 주체',
            fieldsRaw: pick({
              ko: '고객명, 이메일, 연락처, 권한',
              en: 'Customer Name, Email, Phone, Role',
              ja: '顧客名, メール, 連絡先, 権限',
              id: 'Nama Pelanggan, Email, Telepon, Peran',
            }),
            relations: [],
          },
          {
            id: 'ent_booking',
            name: 'Booking',
            tableName: 'bookings',
            description: '일정 예약 주문 내역',
            fieldsRaw: pick({
              ko: '예약일시, 인원수, 예약상태, 요청메모',
              en: 'Scheduled Date, Guest Count, Status, Notes',
              ja: '予約日時, 人数, 状態, メモ',
              id: 'Tanggal Jadwal, Jumlah Tamu, Status, Catatan',
            }),
            relations: [
              {
                id: 'rel_booking_user',
                targetEntityId: 'ent_user',
                targetEntityName: 'User',
                type: '1:N',
                foreignKey: 'userId',
              },
            ],
          },
          {
            id: 'ent_payment',
            name: 'Payment',
            tableName: 'payments',
            description: '결제 승인 및 환불 원장',
            fieldsRaw: pick({
              ko: '결제금액, 결제상태, 승인일시',
              en: 'Payment Amount, Billing Status, Recorded Date',
              ja: '支払金額, 決済状態, 承認日時',
              id: 'Jumlah Bayar, Status Pembayaran, Tanggal Catat',
            }),
            relations: [
              {
                id: 'rel_payment_booking',
                targetEntityId: 'ent_booking',
                targetEntityName: 'Booking',
                type: '1:1',
                foreignKey: 'bookingId',
              },
            ],
          },
        ],
      },
      {
        name: pick({
          ko: 'B2B SaaS 워크스페이스',
          en: 'B2B SaaS Workspace',
          ja: 'B2B SaaS ワークスペース',
          id: 'B2B SaaS Workspace',
        }),
        summary: 'Organization 1:N Member + Project',
        entities: [
          {
            id: 'ent_org',
            name: 'Organization',
            tableName: 'organizations',
            description: '팀/기업 테넌트 계정',
            fieldsRaw: pick({
              ko: '조직명, 구독플랜, 결제상태, 관리자이메일',
              en: 'Organization Name, Subscription Plan, Billing Status, Admin Email',
              ja: '組織名, プラン, 決済状態, 管理者メール',
              id: 'Nama Organisasi, Paket, Status Pembayaran, Email Admin',
            }),
            relations: [],
          },
          {
            id: 'ent_project',
            name: 'Project',
            tableName: 'projects',
            description: '조직 내 핵심 업무 프로젝트',
            fieldsRaw: pick({
              ko: '제목, 우선순위, 마감일, 상세내용',
              en: 'Title, Priority, Due Date, Description',
              ja: 'タイトル, 優先度, 期日, 詳細',
              id: 'Judul, Prioritas, Tanggal Tenggat, Deskripsi',
            }),
            relations: [
              {
                id: 'rel_project_org',
                targetEntityId: 'ent_org',
                targetEntityName: 'Organization',
                type: '1:N',
                foreignKey: 'organizationId',
              },
            ],
          },
        ],
      },
      {
        name: pick({
          ko: 'O2O 주문 · 배달 2종',
          en: 'O2O Order + Delivery',
          ja: 'O2O 注文・配送 2種',
          id: 'O2O Order + Pengiriman',
        }),
        summary: 'Order 1:1 Delivery',
        entities: [
          {
            id: 'ent_order',
            name: 'Order',
            tableName: 'orders',
            description: '고객 결제 주문 정보',
            fieldsRaw: pick({
              ko: '주문번호, 고객명, 결제금액, 주문상태',
              en: 'Order ID, Customer Name, Payment Amount, Order Status',
              ja: '注文番号, 顧客名, 支払金額, 注文状態',
              id: 'Nomor Pesanan, Nama Pelanggan, Jumlah Bayar, Status Pesanan',
            }),
            relations: [],
          },
          {
            id: 'ent_delivery',
            name: 'Delivery',
            tableName: 'deliveries',
            description: '실시간 배달 수행 내역',
            fieldsRaw: pick({
              ko: '배달주소, 라이더연락처, 배송상태, 요청메모',
              en: 'Delivery Address, Courier Phone, Status, Notes',
              ja: '配達先住所, 配達員連絡先, 状態, メモ',
              id: 'Alamat Pengiriman, Telepon Kurir, Status, Catatan',
            }),
            relations: [
              {
                id: 'rel_delivery_order',
                targetEntityId: 'ent_order',
                targetEntityName: 'Order',
                type: '1:1',
                foreignKey: 'orderId',
              },
            ],
          },
        ],
      },
      {
        name: pick({
          ko: 'AI 파이프라인 실행 로그',
          en: 'AI Pipeline & Token Log',
          ja: 'AIパイプライン実行ログ',
          id: 'Log Pipeline AI & Token',
        }),
        summary: 'Single Entity',
        entities: [
          {
            id: 'ent_run',
            name: 'InferenceRun',
            tableName: 'inference_runs',
            description: 'AI 모델 추론 및 토큰 감사 이력',
            fieldsRaw: pick({
              ko: '모델명, 입력토큰, 레이턴시ms, 실행상태, 결과로그',
              en: 'Model Name, Token Count, Latency ms, Run Status, Output Memo',
              ja: 'モデル名, 入力トークン数, レイテンシms, 実行状態, 出力メモ',
              id: 'Nama Model, Jumlah Token, Latensi ms, Status Jalan, Catatan Output',
            }),
            relations: [],
          },
        ],
      },
    ],
    [pick]
  );

  // Map active entity fields into interactive rows
  const detectedFields: SchemaFieldMapping[] = useMemo(() => {
    const fields = activeResolvedEntity?.fields || [];
    if (fields.length === 0) return [];

    return fields.map((field) => {
      switch (field.uiKind) {
        case 'datetime':
          return {
            id: field.id,
            domainName: field.label,
            fieldName: field.camelCase,
            snakeName: field.snakeCase,
            uiComponent: pick({ ko: '날짜/시간 선택기 (DateTime Picker)', en: 'Date/Time Picker', ja: '日時ピッカー (DateTime Picker)', id: 'Pemilih Tanggal/Waktu' }),
            uiIcon: Calendar,
            tsType: field.tsAnnotatedType,
            sqlType: field.sqlType,
            sampleValue: '2026-11-15T14:30:00',
            validationRule: pick({ ko: '과거 날짜 불가, 유효한 타임스탬프', en: 'Valid ISO8601 timestamp', ja: '有効なタイムスタンプ形式', id: 'Timestamp ISO8601 valid' }),
            isRequired: field.isRequired,
          };
        case 'status':
          return {
            id: field.id,
            domainName: field.label,
            fieldName: field.camelCase,
            snakeName: field.snakeCase,
            uiComponent: pick({ ko: '상태 선택 칩 (Toggle Chips)', en: 'Status Toggle Chips', ja: 'ステータス選択チップ (Toggle Chips)', id: 'Chip Pilihan Status' }),
            uiIcon: ToggleLeft,
            tsType: field.tsAnnotatedType,
            sqlType: field.sqlType,
            sampleValue: pick({ ko: '확정 (CONFIRMED)', en: 'CONFIRMED', ja: '確定 (CONFIRMED)', id: 'CONFIRMED' }),
            validationRule: pick({ ko: '허용된 상태 목록 중 단일 선택', en: 'Single select from allowed states', ja: '許可された状態リストから単一選択', id: 'Pilih satu dari status yang diizinkan' }),
            isRequired: field.isRequired,
          };
        case 'currency':
          return {
            id: field.id,
            domainName: field.label,
            fieldName: field.camelCase,
            snakeName: field.snakeCase,
            uiComponent: pick({ ko: '통화 금액 입력기 (Currency Input)', en: 'Currency Input', ja: '通貨金額入力 (Currency Input)', id: 'Input Mata Uang' }),
            uiIcon: Hash,
            tsType: field.tsAnnotatedType,
            sqlType: field.sqlType,
            sampleValue: pick({ ko: '45,000원', en: '$45.00', ja: '¥4,500', id: 'Rp 450.000' }),
            validationRule: pick({ ko: '0 이상의 유효한 정수', en: 'Valid integer >= 0', ja: '0以上の有効な整数', id: 'Bilangan bulat >= 0' }),
            isRequired: field.isRequired,
          };
        case 'number':
          return {
            id: field.id,
            domainName: field.label,
            fieldName: field.camelCase,
            snakeName: field.snakeCase,
            uiComponent: pick({ ko: '숫자 카운터 (Number Stepper)', en: 'Number Stepper', ja: '数値ステッパー (Number Stepper)', id: 'Penghitung Angka' }),
            uiIcon: Hash,
            tsType: field.tsAnnotatedType,
            sqlType: field.sqlType,
            sampleValue: '2',
            validationRule: pick({ ko: '0 이상의 유효한 정수', en: 'Valid integer >= 0', ja: '0以上の有効な整数', id: 'Bilangan bulat >= 0' }),
            isRequired: field.isRequired,
          };
        case 'phone':
          return {
            id: field.id,
            domainName: field.label,
            fieldName: field.camelCase,
            snakeName: field.snakeCase,
            uiComponent: pick({ ko: '전화번호 전용 입력기 (Phone Input)', en: 'Phone Input Field', ja: '電話番号入力フィールド', id: 'Kolom Nomor Telepon' }),
            uiIcon: Phone,
            tsType: field.tsAnnotatedType,
            sqlType: field.sqlType,
            sampleValue: pick({ ko: '010-1234-5678', en: '+1-555-0148', ja: '090-1234-5678', id: '+62-812-3456-7890' }),
            validationRule: pick({ ko: '유효한 전화번호 형식', en: 'Valid phone number pattern', ja: '有効な電話番号形式', id: 'Format nomor telepon valid' }),
            isRequired: field.isRequired,
          };
        case 'email':
          return {
            id: field.id,
            domainName: field.label,
            fieldName: field.camelCase,
            snakeName: field.snakeCase,
            uiComponent: pick({ ko: '이메일 유효성 입력기 (Email Input)', en: 'Validated Email Input', ja: 'メール入力 (Email Input)', id: 'Input Email Tervalidasi' }),
            uiIcon: Mail,
            tsType: field.tsAnnotatedType,
            sqlType: field.sqlType,
            sampleValue: 'user@example.com',
            validationRule: pick({ ko: '이메일 형식(@, 도메인 포함)', en: 'Valid email format', ja: 'メールアドレス形式', id: 'Format email valid' }),
            isRequired: field.isRequired,
          };
        case 'textarea':
          return {
            id: field.id,
            domainName: field.label,
            fieldName: field.camelCase,
            snakeName: field.snakeCase,
            uiComponent: pick({ ko: '장문 서술 박스 (Multiline Textarea)', en: 'Multiline Textarea', ja: '複数行テキストエリア', id: 'Area Teks Multibaris' }),
            uiIcon: AlignLeft,
            tsType: field.tsAnnotatedType,
            sqlType: field.sqlType,
            sampleValue: pick({ ko: '요청 사항 및 상세 메모', en: 'Additional details & notes', ja: '詳細メモ', id: 'Catatan tambahan' }),
            validationRule: pick({ ko: '최대 1000자 이하, 선택 입력', en: 'Max 1000 chars, optional', ja: '最大1000文字、任意入力', id: 'Maks 1000 karakter, opsional' }),
            isRequired: field.isRequired,
          };
        case 'text':
        default: {
          const isNameField = field.camelCase === 'titleName' || field.camelCase === 'customerName';
          return {
            id: field.id,
            domainName: field.label,
            fieldName: field.camelCase,
            snakeName: field.snakeCase,
            uiComponent: pick({ ko: '단문 텍스트 입력창 (Text Input)', en: 'Single-line Text Input', ja: '一行テキスト入力', id: 'Input Teks Tunggal' }),
            uiIcon: FileText,
            tsType: field.tsAnnotatedType,
            sqlType: field.sqlType,
            sampleValue: isNameField
              ? pick({ ko: '김서연', en: 'Alex Kim', ja: '佐藤 健', id: 'Budi Santoso' })
              : pick({ ko: '등록 데이터', en: 'Sample Record', ja: '登録データ', id: 'Data Entri' }),
            validationRule: pick({ ko: '1자 이상 필수 입력', en: 'Required, min 1 character', ja: '1文字以上必須', id: 'Wajib diisi, min 1 karakter' }),
            isRequired: field.isRequired,
          };
        }
      }
    });
  }, [activeResolvedEntity, pick]);

  const showNotice = (msg: string) => {
    setCopiedNotification(msg);
    setTimeout(() => setCopiedNotification(null), 2500);
  };

  const handleApplyPreset = (preset: MultiEntityPreset) => {
    if (isLocked) return;
    commitEntities(preset.entities);
    setSelectedEntityId(preset.entities[0]?.id || null);
    showNotice(
      pick({
        ko: `[${preset.name}] 엔터티 스키마(${preset.entities.length}종)가 반영되었습니다.`,
        en: `Applied [${preset.name}] schema (${preset.entities.length} entity models).`,
        ja: `[${preset.name}] スキーマ(${preset.entities.length}種)を反映しました。`,
        id: `Skema [${preset.name}] (${preset.entities.length} entitas) diterapkan.`,
      })
    );
  };

  const handleAddEntity = () => {
    if (isLocked) return;
    const nextIdx = entitiesForUi.length + 1;
    const defaultName = `Entity${nextIdx}`;
    const newId = `entity_${Date.now()}`;
    const nextEntities: DomainEntitySpec[] = [
      ...entitiesForUi,
      {
        id: newId,
        name: defaultName,
        tableName: toSnakePluralTable(defaultName),
        description: '',
        fieldsRaw: pick({
          ko: '제목, 상태, 생성일시',
          en: 'Title, Status, Created At',
          ja: 'タイトル, 状態, 作成日時',
          id: 'Judul, Status, Dibuat Pada',
        }),
        relations: [],
      },
    ];
    commitEntities(nextEntities);
    setSelectedEntityId(newId);
  };

  const handleDeleteEntity = (entityId: string) => {
    if (isLocked) return;
    if (entitiesForUi.length <= 1) return;
    const filtered = entitiesForUi
      .filter((e) => e.id !== entityId)
      .map((e) => ({
        ...e,
        relations: e.relations.filter((r) => r.targetEntityId !== entityId),
      }));
    commitEntities(filtered);
    if (selectedEntityId === entityId) {
      setSelectedEntityId(filtered[0]?.id || null);
    }
  };

  const handleUpdateActiveEntity = (patch: Partial<DomainEntitySpec>) => {
    if (isLocked) return;
    const nextEntities = entitiesForUi.map((ent) => {
      if (ent.id !== activeEntitySpec.id) return ent;
      const updated = { ...ent, ...patch };
      if (patch.name !== undefined && patch.tableName === undefined) {
        updated.tableName = toSnakePluralTable(patch.name);
      }
      return updated;
    });
    // Also keep relation targetEntityName synced if an entity was renamed
    const nameMap = new Map(nextEntities.map((e) => [e.id, toPascalCaseEntity(e.name)]));
    const synced = nextEntities.map((ent) => ({
      ...ent,
      relations: ent.relations.map((rel) => ({
        ...rel,
        targetEntityName: nameMap.get(rel.targetEntityId) || rel.targetEntityName,
      })),
    }));
    commitEntities(synced);
  };

  const handleAddRelation = () => {
    if (isLocked) return;
    if (!effectiveTargetId) return;
    const target = entitiesForUi.find((e) => e.id === effectiveTargetId);
    if (!target) return;
    const alreadyExists = activeEntitySpec.relations.some(
      (r) => r.targetEntityId === target.id && r.type === newRelType
    );
    if (alreadyExists) return;

    const targetPascal = toPascalCaseEntity(target.name);
    const fkCamel = `${targetPascal.charAt(0).toLowerCase() + targetPascal.slice(1)}Id`;
    handleUpdateActiveEntity({
      relations: [
        ...activeEntitySpec.relations,
        {
          id: `rel_${Date.now()}`,
          targetEntityId: target.id,
          targetEntityName: targetPascal,
          type: newRelType,
          foreignKey: fkCamel,
        },
      ],
    });
  };

  const handleRemoveRelation = (relId: string) => {
    if (isLocked) return;
    handleUpdateActiveEntity({
      relations: activeEntitySpec.relations.filter((r) => r.id !== relId),
    });
  };

  const handleCopySchemaDefinition = async () => {
    const projectName = plan.metadata?.projectName?.trim() || 'GOGUMA App';
    const tsDefinition = compileMultiEntityTypeScript(resolvedEntities, {
      projectName,
      formType: plan.metadata?.appProfile?.formType,
      pwaSupport: plan.metadata?.appProfile?.pwaSupport,
    });
    try {
      await navigator.clipboard.writeText(tsDefinition);
      showNotice(
        pick({
          ko: `TypeScript + Zod 스키마(${resolvedEntities.length}개 엔터티)가 복사되었습니다!`,
          en: `Copied TypeScript + Zod schemas (${resolvedEntities.length} entities)!`,
          ja: `TypeScript + Zod スキーマ(${resolvedEntities.length}件)をコピーしました！`,
          id: `Skema TypeScript + Zod (${resolvedEntities.length} entitas) berhasil disalin!`,
        })
      );
    } catch {
      // ignore
    }
  };

  const handleCopySqlDdl = async () => {
    const projectName = plan.metadata?.projectName?.trim() || 'GOGUMA App';
    const sqlDefinition = compileMultiEntitySqlDdl(resolvedEntities, {
      projectName,
      formType: plan.metadata?.appProfile?.formType,
    });
    try {
      await navigator.clipboard.writeText(sqlDefinition);
      showNotice(
        pick({
          ko: `관계형 SQL DDL(${resolvedEntities.length}개 테이블)이 복사되었습니다!`,
          en: `Copied relational SQL DDL (${resolvedEntities.length} tables)!`,
          ja: `SQL DDL (${resolvedEntities.length}テーブル)をコピーしました！`,
          id: `SQL DDL relasional (${resolvedEntities.length} tabel) berhasil disalin!`,
        })
      );
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-10 font-sans text-[var(--theme-ink-primary)]">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[var(--theme-ink-strong)]">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex items-baseline gap-3.5 flex-wrap">
            <span className="text-[16px] sm:text-[18px] font-extrabold tabular-nums text-[var(--theme-ink-secondary)] tracking-[0.08em] shrink-0">
              03
            </span>
            <h2
              className={`font-extrabold text-[var(--theme-ink-strong)] tracking-[-0.02em] leading-snug ${
                largeTextMode ? 'text-[26px] sm:text-[30px]' : 'text-[22px] sm:text-[26px]'
              }`}
            >
              {pick({
                ko: '다중 엔터티 & 관계형 스키마 빌더',
                en: 'Multi-Entity & Relational Schema Builder',
                ja: 'マルチエンティティ・リレーショナルスキーマ',
                id: 'Pembangun Skema Multi-Entitas & Relasional',
              })}
            </h2>
            <TermBadge termId="PK_FK" />
            <TermBadge termId="Enum" />
            <TermBadge termId="Zod" />
          </div>
          <p className={`text-[var(--theme-ink-secondary)] pl-9 ${largeTextMode ? 'text-[17px]' : 'text-[15px]'}`}>
            {pick({
              ko: '회원(User), 예약(Booking), 결제(Payment)처럼 여러 데이터 묶음을 추가하고 1:N / 1:1 관계를 연결하면 실제 DB 외래키와 API 라우트로 자동 변환됩니다.',
              en: 'Model multiple entities (e.g. User, Booking, Payment) and link 1:N or 1:1 relations to generate SQL foreign keys, Zod types, and nested APIs.',
              ja: '複数のエンティティを追加して 1:N / 1:1 リレーションを設定すると、SQL外部キーとZod型へ自動変換されます。',
              id: 'Tambahkan beberapa entitas dan hubungkan relasi 1:N / 1:1 untuk menghasilkan SQL Foreign Key dan skema Zod otomatis.',
            })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Tooltip
            content={pick({ ko: '다중 엔터티 PostgreSQL / SQLite DDL 복사', en: 'Copy Multi-Entity SQL DDL', ja: 'SQL DDL をコピー', id: 'Salin SQL DDL' })}
            position="bottom"
          >
            <button
              type="button"
              onClick={handleCopySqlDdl}
              disabled={resolvedEntities.length === 0}
              aria-label={pick({ ko: 'SQL DDL 복사', en: 'Copy SQL DDL', ja: 'SQL DDL コピー', id: 'Salin SQL DDL' })}
              className="flex items-center justify-center w-9 h-9 rounded-none bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)] hover:border-[var(--theme-ink-strong)] text-[var(--theme-ink-primary)] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Table size={16} />
            </button>
          </Tooltip>
          <Tooltip
            content={pick({ ko: '전체 엔터티 TypeScript + Zod 규격 복사', en: 'Copy TypeScript + Zod Schemas', ja: 'TypeScript + Zod をコピー', id: 'Salin Tipe TS + Zod' })}
            position="bottom"
          >
            <button
              type="button"
              onClick={handleCopySchemaDefinition}
              disabled={resolvedEntities.length === 0}
              aria-label={pick({ ko: 'TS + Zod 복사', en: 'Copy TS + Zod', ja: 'TS + Zod コピー', id: 'Salin TS + Zod' })}
              className="flex items-center justify-center w-9 h-9 rounded-none bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] text-[var(--theme-btn-text)] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <FileCode size={16} />
            </button>
          </Tooltip>
        </div>
      </div>

      {isLocked && (
        <div className="px-4 py-3 border border-[var(--theme-border-strong)] bg-[var(--theme-stage)] text-xs font-bold text-[var(--theme-ink-secondary)] flex items-center gap-2">
          <Lock size={14} className="shrink-0" />
          <span>
            {pick({
              ko: 'Chapter 4가 Spec Lock 상태입니다. 엔터티 열람과 SQL/TS 복사는 계속 가능하며, 잠금을 해제하면 모델·필드·관계 편집이 활성화됩니다.',
              en: 'Chapter 4 is locked via Spec Lock. You can still inspect entities and copy SQL/TS; unlock to edit models, fields, or relations.',
            })}
          </span>
        </div>
      )}

      {/* Multi-Entity Selector & Relation Editor */}
      <div className="bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] rounded-none p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--theme-border-hairline)]">
          <div className="flex flex-wrap items-center gap-2">
            {entitiesForUi.map((ent, idx) => {
              const isActive = ent.id === activeEntitySpec.id;
              const entityLabel = `${toPascalCaseEntity(ent.name)}`;
              const entityTip = isActive
                ? pick({ ko: `${entityLabel} 편집 중`, en: `Editing ${entityLabel}`, ja: `${entityLabel} 編集中`, id: `Mengedit ${entityLabel}` })
                : pick({ ko: `${entityLabel} 선택`, en: `Select ${entityLabel}`, ja: `${entityLabel} を選択`, id: `Pilih ${entityLabel}` });
              return (
                <div
                  key={ent.id}
                  role="tab"
                  aria-selected={isActive}
                  tabIndex={0}
                  onClick={() => setSelectedEntityId(ent.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedEntityId(ent.id);
                    }
                  }}
                  className={`pl-3 pr-1.5 py-1.5 rounded-none text-[14px] font-bold border transition-colors cursor-pointer inline-flex items-center gap-2 outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                    isActive
                      ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border-[var(--theme-ink-strong)]'
                      : 'bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)]'
                  }`}
                >
                  <span className="font-mono text-[12px] opacity-70 tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span>{entityLabel}</span>
                  {ent.relations.length > 0 && (
                    <span className="font-mono text-[11px] opacity-75 tabular-nums">
                      · {ent.relations.length}FK
                    </span>
                  )}
                  <Tooltip content={entityTip} position="top">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedEntityId(ent.id);
                      }}
                      aria-label={entityTip}
                      aria-pressed={isActive}
                      className={`w-5 h-5 inline-flex items-center justify-center border rounded-none cursor-pointer ${
                        isActive
                          ? 'border-current/40 text-current'
                          : 'border-[var(--theme-border-hairline)] text-[var(--theme-ink-muted)] hover:text-[var(--theme-ink-strong)]'
                      }`}
                    >
                      {isActive ? <Check size={11} /> : <Circle size={9} />}
                    </button>
                  </Tooltip>
                </div>
              );
            })}

            <Tooltip content={pick({ ko: '엔터티 추가', en: 'Add Entity', ja: 'エンティティ追加', id: 'Tambah Entitas' })} position="top">
              <button
                type="button"
                disabled={isLocked}
                onClick={handleAddEntity}
                aria-label={pick({ ko: '엔터티 추가', en: 'Add Entity', ja: 'エンティティ追加', id: 'Tambah Entitas' })}
                className="w-9 h-9 rounded-none border border-dashed border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] text-[var(--theme-ink-strong)] hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center"
              >
                <Plus size={15} />
              </button>
            </Tooltip>
          </div>

          {entitiesForUi.length > 1 && (
            <Tooltip content={pick({ ko: '선택 엔터티 삭제', en: 'Delete Entity', ja: '選択エンティティを削除', id: 'Hapus Entitas' })} position="left">
              <button
                type="button"
                disabled={isLocked}
                onClick={() => handleDeleteEntity(activeEntitySpec.id)}
                aria-label={pick({ ko: '선택 엔터티 삭제', en: 'Delete Entity', ja: '選択エンティティを削除', id: 'Hapus Entitas' })}
                className="w-9 h-9 rounded-none border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-danger)] hover:border-[var(--theme-danger)] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center"
              >
                <Trash2 size={14} />
              </button>
            </Tooltip>
          )}
        </div>

        {/* Active Entity Properties */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-4 space-y-1.5">
            <label className="block text-[13px] font-bold text-[var(--theme-ink-secondary)]">
              {pick({ ko: '엔터티 이름 (영문 모델명)', en: 'Entity Name (PascalCase)', ja: 'エンティティ名', id: 'Nama Entitas' })}
            </label>
            <input
              type="text"
              value={activeEntitySpec.name}
              disabled={isLocked}
              onChange={(e) => handleUpdateActiveEntity({ name: e.target.value })}
              placeholder="Booking"
              className="w-full px-3.5 py-2.5 text-[15px] font-mono font-bold bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] text-[var(--theme-ink-strong)] outline-none rounded-none disabled:opacity-60 disabled:cursor-not-allowed"
            />
            <div className="text-[12px] font-mono text-[var(--theme-ink-muted)]">
              SQL table: <span className="text-[var(--theme-ink-primary)]">{activeEntitySpec.tableName}</span>
            </div>
          </div>

          <div className="md:col-span-8 space-y-1.5">
            <label className="block text-[13px] font-bold text-[var(--theme-ink-secondary)]">
              {pick({ ko: '이 엔터티의 데이터 항목 (쉼표로 구분)', en: 'Entity Fields (comma-separated)', ja: 'データ項目（カンマ区切り）', id: 'Kolom Entitas (pisahkan koma)' })}
            </label>
            <input
              type="text"
              value={activeEntitySpec.fieldsRaw}
              disabled={isLocked}
              onChange={(e) => handleUpdateActiveEntity({ fieldsRaw: e.target.value })}
              placeholder={pick({
                ko: '예: 예약자명, 예약일시, 인원수, 결제금액, 예약상태',
                en: 'e.g. Customer Name, Scheduled Date, Guest Count, Amount, Status',
                ja: '例: 顧客名, 予約日時, 人数, 金額, 状態',
                id: 'Contoh: Nama Pelanggan, Tanggal, Jumlah, Status',
              })}
              className="w-full px-3.5 py-2.5 text-[15px] bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] text-[var(--theme-ink-primary)] outline-none rounded-none disabled:opacity-60 disabled:cursor-not-allowed"
            />
          </div>
        </div>

        {/* Relation Builder Row */}
        <div className="pt-3 border-t border-[var(--theme-border-hairline)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[14px] font-extrabold text-[var(--theme-ink-strong)]">
              <Link2 size={14} />
              <span>
                {pick({
                  ko: `${toPascalCaseEntity(activeEntitySpec.name)} 엔터티 연결 관계 (FK)`,
                  en: `${toPascalCaseEntity(activeEntitySpec.name)} Foreign Key Relations`,
                  ja: `${toPascalCaseEntity(activeEntitySpec.name)} リレーション (FK)`,
                  id: `Relasi Foreign Key ${toPascalCaseEntity(activeEntitySpec.name)}`,
                })}
              </span>
            </div>

            {siblingTargets.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={newRelType}
                  disabled={isLocked}
                  onChange={(e) => setNewRelType(e.target.value as EntityRelationType)}
                  className="px-2.5 py-1.5 text-[13px] font-mono font-bold bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] text-[var(--theme-ink-strong)] rounded-none outline-none cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <option value="1:N">1:N (소속/다중)</option>
                  <option value="1:1">1:1 (단일 짝)</option>
                  <option value="N:M">N:M (다대다)</option>
                </select>
                <span className="text-[13px] text-[var(--theme-ink-muted)]">→</span>
                <select
                  value={effectiveTargetId}
                  disabled={isLocked}
                  onChange={(e) => setNewRelTargetId(e.target.value)}
                  className="px-3 py-1.5 text-[13px] font-bold bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] text-[var(--theme-ink-strong)] rounded-none outline-none cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {siblingTargets.map((t) => (
                    <option key={t.id} value={t.id}>
                      {toPascalCaseEntity(t.name)} ({t.tableName})
                    </option>
                  ))}
                </select>
                <Tooltip content={pick({ ko: '외래키(FK) 관계 연결', en: 'Link Relation', ja: 'リレーション接続', id: 'Hubungkan Relasi' })} position="top">
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={handleAddRelation}
                    aria-label={pick({ ko: '외래키(FK) 관계 연결', en: 'Link Relation', ja: 'リレーション接続', id: 'Hubungkan Relasi' })}
                    className="w-8 h-8 rounded-none bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] text-[var(--theme-btn-text)] hover:text-[var(--theme-hover-text)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center shrink-0"
                  >
                    <Link2 size={14} />
                  </button>
                </Tooltip>
              </div>
            ) : (
              <span className="text-[13px] text-[var(--theme-ink-muted)]">
                {pick({
                  ko: '엔터티를 2개 이상 추가하면 테이블 간 1:N / 1:1 관계를 연결할 수 있습니다.',
                  en: 'Add 2+ entities to connect 1:N or 1:1 foreign-key relations.',
                  ja: 'エンティティを2つ以上追加するとリレーションを設定できます。',
                  id: 'Tambahkan minimal 2 entitas untuk menghubungkan relasi.',
                })}
              </span>
            )}
          </div>

          {activeEntitySpec.relations.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {activeEntitySpec.relations.map((rel) => (
                <div
                  key={rel.id}
                  className="px-3 py-1.5 bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] rounded-none text-[13px] flex items-center gap-2.5"
                >
                  <span className="font-mono font-bold text-[var(--theme-ink-strong)]">
                    {toPascalCaseEntity(activeEntitySpec.name)} → {rel.targetEntityName}
                  </span>
                  <span className="font-mono text-[12px] text-[var(--theme-ink-secondary)]">
                    {rel.type} · FK: {rel.foreignKey || 'id'}
                  </span>
                  <Tooltip content={pick({ ko: '연결 관계 삭제', en: 'Remove relation', ja: '接続を削除', id: 'Hapus relasi' })} position="top">
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => handleRemoveRelation(rel.id)}
                      className="p-0.5 text-[var(--theme-ink-muted)] hover:text-[var(--theme-danger)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed rounded-none"
                      aria-label={pick({ ko: '연결 관계 삭제', en: 'Remove relation', ja: '接続を削除', id: 'Hapus relasi' })}
                    >
                      <Trash2 size={12} />
                    </button>
                  </Tooltip>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Preset Suggestion Callout */}
      <div className="bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] rounded-none p-6 sm:p-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[16px] font-extrabold text-[var(--theme-ink-strong)]">
            {pick({ ko: '다중 엔터티 도메인 템플릿 빠른 적용', en: 'Multi-Entity Domain Presets', ja: 'マルチエンティティテンプレート', id: 'Templat Cepat Multi-Entitas' })}
          </span>
          <span className="text-[15px] text-[var(--theme-ink-muted)]">
            {pick({ ko: '클릭 시 복수 테이블 및 관계 즉시 생성', en: 'Click to populate entities & FK relations', ja: 'クリックすると複数テーブルとFKを即座生成', id: 'Klik untuk mengisi entitas & relasi FK seketika' })}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {presetDomainTemplates.map((tmpl) => {
            const presetTip = pick({
              ko: `${tmpl.name} 템플릿 적용`,
              en: `Apply ${tmpl.name} preset`,
              ja: `${tmpl.name} 適用`,
              id: `Terapkan ${tmpl.name}`,
            });
            return (
              <div
                key={tmpl.name}
                role="button"
                aria-disabled={isLocked}
                tabIndex={isLocked ? -1 : 0}
                onClick={() => !isLocked && handleApplyPreset(tmpl)}
                onKeyDown={(e) => {
                  if (!isLocked && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    handleApplyPreset(tmpl);
                  }
                }}
                className={`px-4 py-3 rounded-none bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)] text-[var(--theme-ink-primary)] text-left transition-colors flex items-center justify-between gap-2 outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)] ${
                  isLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-bold truncate">{tmpl.name}</div>
                  <div className="font-mono text-[12px] text-[var(--theme-ink-muted)] truncate">{tmpl.summary}</div>
                </div>
                <Tooltip content={presetTip} position="left">
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleApplyPreset(tmpl);
                    }}
                    aria-label={presetTip}
                    className="w-7 h-7 inline-flex items-center justify-center border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)] hover:border-[var(--theme-ink-strong)] rounded-none cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <Sparkles size={13} />
                  </button>
                </Tooltip>
              </div>
            );
          })}
        </div>
      </div>

      {copiedNotification && (
        <div className="px-5 py-3.5 rounded-none bg-[var(--theme-stage)] border border-[var(--theme-ink-strong)] text-[var(--theme-ink-strong)] text-[17px] font-bold flex items-center gap-2.5">
          <Check size={17} className="stroke-[2.5] shrink-0" />
          <span>{copiedNotification}</span>
        </div>
      )}

      {/* 1:1 Spreadsheet Live Mapping Table for Active Entity */}
      <div className="overflow-x-auto bg-[var(--theme-canvas)] border-t-2 border-t-[var(--theme-ink-strong)] border-b border-b-[var(--theme-ink-strong)]">
        <div className="min-w-[600px]">
          <div className="bg-[var(--theme-bar-bg)] px-5 py-3.5 grid grid-cols-12 text-[15px] font-bold text-[var(--theme-bar-text)] select-none">
            <div className="col-span-3">
              {pick({ ko: '도메인 필드', en: 'Domain Field', ja: 'ドメイン項目', id: 'Kolom Domain' })} ({toPascalCaseEntity(activeEntitySpec.name)})
            </div>
            <div className="col-span-4">{pick({ ko: '화면 입력 UI', en: 'UI Input Widget', ja: '画面入力 UI', id: 'Komponen Input UI' })}</div>
            <div className="col-span-3">{pick({ ko: '데이터 규격', en: 'Data Type', ja: 'データ型', id: 'Tipe Data' })}</div>
            <div className="col-span-2 text-right">{pick({ ko: '장부 예시', en: 'Sample Value', ja: 'サンプル値', id: 'Contoh Nilai' })}</div>
          </div>

          <div className="divide-y divide-[var(--theme-border-hairline)]">
            {detectedFields.length === 0 ? (
              <div className="px-6 py-10 text-center space-y-2">
                <p className="text-[16px] font-bold text-[var(--theme-ink-strong)]">
                  {pick({
                    ko: '아직 입력된 데이터 항목이 없습니다.',
                    en: 'No data fields entered yet.',
                    ja: 'まだデータ項目が入力されていません。',
                    id: 'Belum ada kolom data yang dimasukkan.',
                  })}
                </p>
                <p className="text-[15px] text-[var(--theme-ink-muted)]">
                  {pick({
                    ko: '위 [이 엔터티의 데이터 항목]에 쉼표로 항목을 적거나 다중 엔터티 템플릿을 선택하면 UI와 SQL/Zod 스키마가 자동 생성됩니다.',
                    en: 'Type comma-separated fields above or pick a multi-entity preset to generate UI widgets, Zod schemas, and SQL DDL.',
                    ja: '上の入力欄にカンマ区切りで項目を書くかテンプレートを選択してください。',
                    id: 'Ketik kolom dipisahkan koma di atas atau pilih templat multi-entitas.',
                  })}
                </p>
              </div>
            ) : (
              detectedFields.map((field) => {
                const Icon = field.uiIcon;
                const isSelected = selectedFieldId === field.id;

                return (
                  <div
                    key={field.id}
                    onClick={() => setSelectedFieldId(isSelected ? null : field.id)}
                    className={`px-5 py-4 grid grid-cols-12 items-center text-[16px] transition-colors cursor-pointer ${
                      isSelected ? 'bg-[var(--theme-stage)]' : 'hover:bg-[var(--theme-stage)]/60'
                    }`}
                  >
                    <div className="col-span-3 flex items-center gap-2 truncate pr-2">
                      <span className="font-bold text-[var(--theme-ink-strong)] truncate">
                        {field.domainName}
                      </span>
                      <span className="text-[14px] text-[var(--theme-ink-muted)] hidden md:inline truncate">
                        ({field.fieldName})
                      </span>
                    </div>

                    <div className="col-span-4 flex items-center gap-2.5 truncate pr-2">
                      <Icon size={15} className="text-[var(--theme-ink-strong)] shrink-0" />
                      <span className="text-[var(--theme-ink-body)] truncate text-[15px] font-medium">
                        {field.uiComponent}
                      </span>
                    </div>

                    <div className="col-span-3 flex items-center gap-2 truncate pr-2">
                      <span className="font-mono text-[14px] px-2.5 py-1 rounded-none bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] text-[var(--theme-ink-strong)] font-bold truncate">
                        {field.tsType}
                      </span>
                      <span className="text-[14px] text-[var(--theme-ink-secondary)] font-medium hidden sm:inline">
                        {field.isRequired
                          ? pick({ ko: '필수', en: 'Req', ja: '必須', id: 'Wajib' })
                          : pick({ ko: '선택', en: 'Opt', ja: '任意', id: 'Ops' })}
                      </span>
                    </div>

                    <div className="col-span-2 text-right truncate">
                      <span className="text-[15px] font-bold tabular-nums text-[var(--theme-ink-strong)] inline-block truncate max-w-full">
                        {field.sampleValue}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Interactive Live Row Preview */}
      {detectedFields.length > 0 && (
        <div className="bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] rounded-none p-6 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[16px]">
            <div className="flex items-center gap-2.5">
              <Eye size={17} className="text-[var(--theme-ink-strong)]" />
              <span className="font-extrabold text-[var(--theme-ink-strong)]">
                {pick({
                  ko: `[${toPascalCaseEntity(activeEntitySpec.name)}] 실제 화면 생성 시뮬레이션`,
                  en: `[${toPascalCaseEntity(activeEntitySpec.name)}] Generated Form Simulation`,
                  ja: `[${toPascalCaseEntity(activeEntitySpec.name)}] 画面生成シミュレーション`,
                  id: `[${toPascalCaseEntity(activeEntitySpec.name)}] Simulasi Formulir`,
                })}
              </span>
            </div>
            <span className="text-[15px] font-bold text-[var(--theme-ink-secondary)] tabular-nums">
              {pick({
                ko: `총 ${resolvedEntities.length}개 엔터티 · 현재 ${detectedFields.length}개 필드`,
                en: `${resolvedEntities.length} entities · ${detectedFields.length} fields`,
                ja: `計${resolvedEntities.length}エンティティ・${detectedFields.length}項目`,
                id: `${resolvedEntities.length} entitas · ${detectedFields.length} kolom`,
              })}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 pt-1">
            {detectedFields.map((field) => (
              <div key={field.id} className="bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] p-4 rounded-none space-y-1.5">
                <span className="text-[14px] text-[var(--theme-ink-muted)] block truncate">
                  {field.domainName}
                </span>
                <span className="font-bold text-[16px] text-[var(--theme-ink-strong)] block truncate">
                  {field.sampleValue}
                </span>
                <span className="text-[14px] text-[var(--theme-ink-secondary)] block truncate font-medium">
                  {field.uiComponent.split('(')[0].trim()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default VisualSchemaBridgeWidget;
