import { DomainEntitySpec, EntityRelationType, SitePlan } from '../types';
import { stripHtmlToPlainText } from './documentAttachmentParser';

export type SchemaUiKind =
  | 'datetime'
  | 'status'
  | 'currency'
  | 'number'
  | 'phone'
  | 'email'
  | 'textarea'
  | 'text';

export interface TranslatedSchemaField {
  id: string;
  label: string;
  camelCase: string;
  snakeCase: string;
  uiKind: SchemaUiKind;
  tsType: 'string' | 'number' | 'boolean';
  tsAnnotatedType: string;
  zodType: string;
  sqlType: string;
  isRequired: boolean;
}

export interface TranslateSchemaOptions {
  /** Base field names already present on the entity (e.g. ['id', 'createdAt', 'updatedAt', 'status']) */
  reservedCamelKeys?: string[];
  reservedSnakeKeys?: string[];
}

/**
 * Splits raw Chapter 4 `4_data_columns` text (HTML or plain text) into clean domain field tokens.
 * Supports optional `[EntityName] col1, col2` multi-entity line prefixes cleanly.
 */
export function parseDataColumnsInput(raw: string, fallback = ''): string[] {
  const cleaned = stripHtmlToPlainText(raw || '');
  const source = cleaned || fallback;
  if (!source.trim()) return [];

  const normalizedLines = source
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*\[[^\]]+\]\s*:?\s*/, '').trim())
    .join('\n');

  const tokens = normalizedLines
    .split(/[,;\n/·•\t]+/)
    .map((t) => t.trim().replace(/^[-*0-9.)\s]+/, '').trim())
    .filter((t) => t.length > 0 && t.length < 48);

  return Array.from(new Set(tokens));
}

function toCamelFromAscii(asciiWords: string[]): string {
  if (asciiWords.length === 0) return '';
  return asciiWords
    .map((word, idx) => {
      const lower = word.toLowerCase();
      if (idx === 0) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join('');
}

function ensureUniqueIdentifier(base: string, used: Set<string>, separator: '' | '_'): string {
  const sanitized = base || (separator === '_' ? 'custom_field' : 'customField');
  let candidate = sanitized;
  let suffix = used.has(candidate) && (candidate === 'customField' || candidate === 'custom_field') ? 1 : 2;

  if (candidate === 'customField' || candidate === 'custom_field') {
    candidate = `${candidate}${separator}1`;
    suffix = 2;
  }

  while (used.has(candidate)) {
    candidate = `${sanitized}${separator}${suffix++}`;
  }
  used.add(candidate);
  return candidate;
}

function inferSemanticBase(
  token: string
): {
  camel: string;
  snake: string;
  uiKind: SchemaUiKind;
  tsType: 'string' | 'number' | 'boolean';
  tsAnnotatedType: string;
  zodType: string;
  sqlType: string;
  isRequired: boolean;
} {
  const lower = token.trim().toLowerCase();

  // 1. Specific composite identifiers & IDs
  if (lower.includes('주문번호') || lower.includes('order id') || lower.includes('orderid') || lower === 'order_number') {
    return {
      camel: 'orderNumber',
      snake: 'order_number',
      uiKind: 'text',
      tsType: 'string',
      tsAnnotatedType: 'string',
      zodType: 'z.string().min(1)',
      sqlType: 'VARCHAR(64) NOT NULL',
      isRequired: true,
    };
  }
  if (lower === 'userid' || lower === 'user_id' || lower.includes('사용자id') || lower.includes('회원id')) {
    return {
      camel: 'userId',
      snake: 'user_id',
      uiKind: 'text',
      tsType: 'string',
      tsAnnotatedType: 'string',
      zodType: 'z.string().min(1)',
      sqlType: 'VARCHAR(64) NOT NULL',
      isRequired: true,
    };
  }
  if (lower === 'ownerid' || lower === 'owner_id' || lower.includes('소유자id')) {
    return {
      camel: 'ownerId',
      snake: 'owner_id',
      uiKind: 'text',
      tsType: 'string',
      tsAnnotatedType: 'string',
      zodType: 'z.string().min(1)',
      sqlType: 'VARCHAR(64) NOT NULL',
      isRequired: true,
    };
  }
  if (lower === 'productid' || lower === 'product_id') {
    return {
      camel: 'productId',
      snake: 'product_id',
      uiKind: 'text',
      tsType: 'string',
      tsAnnotatedType: 'string',
      zodType: 'z.string().min(1)',
      sqlType: 'VARCHAR(64) NOT NULL',
      isRequired: true,
    };
  }
  if (lower === 'postid' || lower === 'post_id') {
    return {
      camel: 'postId',
      snake: 'post_id',
      uiKind: 'text',
      tsType: 'string',
      tsAnnotatedType: 'string',
      zodType: 'z.string().min(1)',
      sqlType: 'VARCHAR(64) NOT NULL',
      isRequired: true,
    };
  }
  if (lower === 'id' || lower === '아이디' || lower.includes('식별') || lower.endsWith('id')) {
    const asciiWords = lower.replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
    const customCamel = asciiWords.length > 0 ? toCamelFromAscii(asciiWords) : 'externalId';
    const customSnake = asciiWords.length > 0 ? asciiWords.join('_') : 'external_id';
    return {
      camel: customCamel === 'id' ? 'externalId' : customCamel,
      snake: customSnake === 'id' ? 'external_id' : customSnake,
      uiKind: 'text',
      tsType: 'string',
      tsAnnotatedType: 'string',
      zodType: 'z.string().min(1)',
      sqlType: 'VARCHAR(64) NOT NULL',
      isRequired: true,
    };
  }

  // 2. Dates & Timestamps
  if (
    lower.includes('일시') ||
    lower.includes('날짜') ||
    lower.includes('시간') ||
    lower.includes('date') ||
    lower.includes('time') ||
    lower.includes('마감') ||
    lower.includes('생성일') ||
    lower.includes('日時') ||
    lower.includes('期日') ||
    lower.includes('tanggal') ||
    lower.endsWith('at')
  ) {
    // Distinguish numeric duration like readTime
    if (lower === 'readtime' || lower === 'read_time' || lower.includes('읽기시간')) {
      return {
        camel: 'readTimeMinutes',
        snake: 'read_time_minutes',
        uiKind: 'number',
        tsType: 'number',
        tsAnnotatedType: 'number',
        zodType: 'z.number().nonnegative()',
        sqlType: 'INTEGER NOT NULL DEFAULT 0',
        isRequired: true,
      };
    }

    let camel = 'scheduledAt';
    let snake = 'scheduled_at';
    if (lower.includes('마감') || lower.includes('due') || lower.includes('tenggat')) {
      camel = 'dueDate';
      snake = 'due_date';
    } else if (lower.includes('가입') || lower.includes('join')) {
      camel = 'joinedAt';
      snake = 'joined_at';
    } else if (lower.includes('최근접속') || lower.includes('lastlogin') || lower.includes('last_login')) {
      camel = 'lastLoginAt';
      snake = 'last_login_at';
    } else if (lower.includes('발행') || lower.includes('publish')) {
      camel = 'publishedAt';
      snake = 'published_at';
    } else if (lower.includes('생성') || lower.includes('created')) {
      camel = 'recordedAt';
      snake = 'recorded_at';
    }

    return {
      camel,
      snake,
      uiKind: 'datetime',
      tsType: 'string',
      tsAnnotatedType: 'string (ISO8601)',
      zodType: 'z.string().datetime()',
      sqlType: 'TIMESTAMPTZ NOT NULL DEFAULT NOW()',
      isRequired: true,
    };
  }

  // 3. Status / Priority / Role / Plan
  if (
    lower.includes('상태') ||
    lower.includes('status') ||
    lower.includes('등급') ||
    lower.includes('우선순위') ||
    lower.includes('priority') ||
    lower.includes('단계') ||
    lower.includes('권한') ||
    lower.includes('role') ||
    lower.includes('플랜') ||
    lower.includes('plan') ||
    lower.includes('状態') ||
    lower.includes('優先度') ||
    lower.includes('prioritas')
  ) {
    let camel = 'recordStatus';
    let snake = 'record_status';
    let tsAnnotatedType = 'Enum ("PENDING" | "IN_PROGRESS" | "COMPLETED" | "ARCHIVED")';
    if (lower.includes('우선순위') || lower.includes('priority') || lower.includes('prioritas') || lower.includes('優先度')) {
      camel = 'priority';
      snake = 'priority';
      tsAnnotatedType = 'Enum ("LOW" | "MEDIUM" | "HIGH" | "URGENT")';
    } else if (lower.includes('결제상태') || lower.includes('billing')) {
      camel = 'billingStatus';
      snake = 'billing_status';
    } else if (lower.includes('주문상태')) {
      camel = 'orderStatus';
      snake = 'order_status';
    } else if (lower.includes('권한') || lower === 'role') {
      camel = 'userRole';
      snake = 'user_role';
      tsAnnotatedType = 'Enum ("USER" | "OPERATOR" | "ADMIN")';
    } else if (lower.includes('플랜') || lower.includes('plan')) {
      camel = 'subscriptionPlan';
      snake = 'subscription_plan';
      tsAnnotatedType = 'Enum ("FREE" | "PRO" | "ENTERPRISE")';
    }

    return {
      camel,
      snake,
      uiKind: 'status',
      tsType: 'string',
      tsAnnotatedType,
      zodType: 'z.string().min(1)',
      sqlType: 'VARCHAR(32) NOT NULL',
      isRequired: true,
    };
  }

  // 4. Currency / Amount / Price
  if (
    lower.includes('금액') ||
    lower.includes('가격') ||
    lower.includes('단가') ||
    lower.includes('요금') ||
    lower.includes('price') ||
    lower.includes('amount') ||
    lower.includes('bayar') ||
    lower.includes('金額')
  ) {
    return {
      camel: 'priceAmount',
      snake: 'price_amount',
      uiKind: 'currency',
      tsType: 'number',
      tsAnnotatedType: 'number',
      zodType: 'z.number().nonnegative()',
      sqlType: 'INTEGER NOT NULL DEFAULT 0',
      isRequired: true,
    };
  }

  // 5. Numeric Quantities / Counts / Metrics
  if (
    lower.includes('수량') ||
    lower.includes('인원') ||
    lower.includes('재고') ||
    lower.includes('stock') ||
    lower.includes('qty') ||
    lower.includes('count') ||
    lower.includes('토큰') ||
    lower.includes('token') ||
    lower.includes('레이턴시') ||
    lower.includes('latency') ||
    lower.includes('jumlah') ||
    lower.includes('人数')
  ) {
    let camel = 'quantity';
    let snake = 'quantity';
    if (lower.includes('인원') || lower.includes('guest') || lower.includes('人数')) {
      camel = 'guestCount';
      snake = 'guest_count';
    } else if (lower.includes('재고') || lower.includes('stock')) {
      camel = 'stockCount';
      snake = 'stock_count';
    } else if (lower.includes('토큰') || lower.includes('token')) {
      camel = 'tokenCount';
      snake = 'token_count';
    } else if (lower.includes('레이턴시') || lower.includes('latency')) {
      camel = 'latencyMs';
      snake = 'latency_ms';
    }
    return {
      camel,
      snake,
      uiKind: 'number',
      tsType: 'number',
      tsAnnotatedType: 'number',
      zodType: 'z.number().nonnegative()',
      sqlType: 'INTEGER NOT NULL DEFAULT 0',
      isRequired: true,
    };
  }

  // 6. Contact / Phone
  if (
    lower.includes('연락처') ||
    lower.includes('전화') ||
    lower.includes('휴대폰') ||
    lower.includes('phone') ||
    lower.includes('tel') ||
    lower.includes('telepon') ||
    lower.includes('連絡先')
  ) {
    return {
      camel: 'phoneNumber',
      snake: 'phone_number',
      uiKind: 'phone',
      tsType: 'string',
      tsAnnotatedType: 'string',
      zodType: 'z.string().min(4)',
      sqlType: 'VARCHAR(32) NOT NULL',
      isRequired: true,
    };
  }

  // 7. Email
  if (lower.includes('이메일') || lower.includes('email') || lower.includes('메일') || lower.includes('メール')) {
    const isAdmin = lower.includes('관리자') || lower.includes('admin');
    return {
      camel: isAdmin ? 'adminEmail' : 'emailAddress',
      snake: isAdmin ? 'admin_email' : 'email_address',
      uiKind: 'email',
      tsType: 'string',
      tsAnnotatedType: 'string',
      zodType: 'z.string().email()',
      sqlType: 'VARCHAR(255) NOT NULL',
      isRequired: true,
    };
  }

  // 8. Multiline Notes / Descriptions / Content
  if (
    lower.includes('메모') ||
    lower.includes('설명') ||
    lower.includes('내용') ||
    lower.includes('요청') ||
    lower.includes('로그') ||
    lower.includes('memo') ||
    lower.includes('desc') ||
    lower.includes('note') ||
    lower.includes('content') ||
    lower.includes('catatan') ||
    lower.includes('メモ')
  ) {
    return {
      camel: 'notesDescription',
      snake: 'notes_description',
      uiKind: 'textarea',
      tsType: 'string',
      tsAnnotatedType: 'string',
      zodType: 'z.string().max(1000).optional()',
      sqlType: 'TEXT',
      isRequired: false,
    };
  }

  // 9. Well-known domain text fields
  if (lower.includes('고객') || lower.includes('회원') || lower.includes('사용자') || lower.includes('customer')) {
    return {
      camel: 'customerName',
      snake: 'customer_name',
      uiKind: 'text',
      tsType: 'string',
      tsAnnotatedType: 'string',
      zodType: 'z.string().min(1)',
      sqlType: 'VARCHAR(255) NOT NULL',
      isRequired: true,
    };
  }
  if (lower.includes('조직') || lower.includes('회사') || lower.includes('워크스페이스') || lower.includes('workspace') || lower.includes('organi')) {
    return {
      camel: 'organizationName',
      snake: 'organization_name',
      uiKind: 'text',
      tsType: 'string',
      tsAnnotatedType: 'string',
      zodType: 'z.string().min(1)',
      sqlType: 'VARCHAR(255) NOT NULL',
      isRequired: true,
    };
  }
  if (lower.includes('주소') || lower.includes('address') || lower.includes('alamat')) {
    return {
      camel: 'address',
      snake: 'address',
      uiKind: 'text',
      tsType: 'string',
      tsAnnotatedType: 'string',
      zodType: 'z.string().min(1)',
      sqlType: 'VARCHAR(500) NOT NULL',
      isRequired: true,
    };
  }
  if (lower.includes('카테고리') || lower.includes('분류') || lower.includes('category')) {
    return {
      camel: 'category',
      snake: 'category',
      uiKind: 'text',
      tsType: 'string',
      tsAnnotatedType: 'string',
      zodType: 'z.string().min(1)',
      sqlType: 'VARCHAR(120) NOT NULL',
      isRequired: true,
    };
  }
  if (lower.includes('엔지니어') || lower.includes('담당') || lower.includes('assignee') || lower.includes('author') || lower.includes('작성자')) {
    return {
      camel: lower.includes('author') || lower.includes('작성자') ? 'authorName' : 'assigneeName',
      snake: lower.includes('author') || lower.includes('작성자') ? 'author_name' : 'assignee_name',
      uiKind: 'text',
      tsType: 'string',
      tsAnnotatedType: 'string',
      zodType: 'z.string().min(1)',
      sqlType: 'VARCHAR(255) NOT NULL',
      isRequired: true,
    };
  }
  if (lower.includes('제목') || lower.includes('명칭') || lower.includes('이름') || lower.includes('성명') || lower.includes('title') || lower.includes('name') || lower.includes('nama') || lower.includes('名')) {
    return {
      camel: 'titleName',
      snake: 'title_name',
      uiKind: 'text',
      tsType: 'string',
      tsAnnotatedType: 'string',
      zodType: 'z.string().min(1)',
      sqlType: 'VARCHAR(255) NOT NULL',
      isRequired: true,
    };
  }
  if (lower.includes('메타') || lower.includes('metadata')) {
    return {
      camel: 'extraMetadata',
      snake: 'extra_metadata',
      uiKind: 'textarea',
      tsType: 'string',
      tsAnnotatedType: 'Record<string, unknown>',
      zodType: 'z.record(z.string(), z.unknown()).optional()',
      sqlType: 'JSONB',
      isRequired: false,
    };
  }

  // 10. Clean ASCII fallback (for English/mixed column names like tags, images, endpoint)
  const cleanAsciiOnly = lower.replace(/[^a-z0-9\s_-]+/g, ' ').trim();
  const asciiWords = cleanAsciiOnly.split(/[\s_-]+/).filter(Boolean);
  if (asciiWords.length > 0 && /^[a-z]/.test(asciiWords[0])) {
    const camel = toCamelFromAscii(asciiWords);
    const snake = asciiWords.join('_');
    return {
      camel,
      snake,
      uiKind: 'text',
      tsType: 'string',
      tsAnnotatedType: 'string',
      zodType: 'z.string().min(1)',
      sqlType: 'VARCHAR(255) NOT NULL',
      isRequired: true,
    };
  }

  // 11. Guaranteed unique fallback for unrecognized localized domain terms (never collides on 'fieldValue')
  return {
    camel: 'customField',
    snake: 'custom_field',
    uiKind: 'text',
    tsType: 'string',
    tsAnnotatedType: 'string',
    zodType: 'z.string().min(1)',
    sqlType: 'VARCHAR(255) NOT NULL',
    isRequired: true,
  };
}

/**
 * Single Source of Truth translator: converts raw domain column labels into
 * collision-free camelCase/snake_case schema descriptors with inferred UI, TS, Zod, and SQL types.
 */
export function translateColumnsToSchema(
  columns: string[],
  options: TranslateSchemaOptions = {}
): TranslatedSchemaField[] {
  const usedCamel = new Set<string>(options.reservedCamelKeys || []);
  const usedSnake = new Set<string>(options.reservedSnakeKeys || []);

  return columns.map((label, index) => {
    const inferred = inferSemanticBase(label);
    const camelCase = ensureUniqueIdentifier(inferred.camel, usedCamel, '');
    const snakeCase = ensureUniqueIdentifier(inferred.snake, usedSnake, '_');

    return {
      id: `field_${index}`,
      label,
      camelCase,
      snakeCase,
      uiKind: inferred.uiKind,
      tsType: inferred.tsType,
      tsAnnotatedType: inferred.tsAnnotatedType,
      zodType: inferred.zodType,
      sqlType: inferred.sqlType,
      isRequired: inferred.isRequired,
    };
  });
}

// ============================================================================
// Multi-Entity & Relational Schema Modeling (Phase 4)
// ============================================================================

export interface ResolvedEntityRelation {
  id: string;
  targetEntityId: string;
  targetEntityName: string;
  targetTableName: string;
  type: EntityRelationType;
  foreignKeyCamel: string;
  foreignKeySnake: string;
  description?: string;
}

export interface ResolvedEntitySchema {
  id: string;
  name: string;
  tableName: string;
  description?: string;
  fieldsRaw: string;
  fields: TranslatedSchemaField[];
  relations: ResolvedEntityRelation[];
}

export function toPascalCaseEntity(rawName: string, fallback = 'MainRecord'): string {
  const cleaned = (rawName || '')
    .replace(/[^a-zA-Z0-9\s_-]+/g, ' ')
    .trim();
  if (!cleaned) return fallback;
  const words = cleaned.split(/[\s_-]+/).filter(Boolean);
  if (words.length === 0) return fallback;
  const pascal = words
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
  return /^[A-Za-z]/.test(pascal) ? pascal : fallback;
}

export function toSnakePluralTable(pascalOrName: string): string {
  const pascal = toPascalCaseEntity(pascalOrName, 'main_record');
  const snake = pascal
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase();
  if (snake.endsWith('s')) return snake;
  if (snake.endsWith('y') && !/[aeiou]y$/.test(snake)) {
    return `${snake.slice(0, -1)}ies`;
  }
  return `${snake}s`;
}

function toSingularSnake(pascalOrName: string): string {
  const pascal = toPascalCaseEntity(pascalOrName, 'record');
  return pascal.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
}

function toSingularCamel(pascalOrName: string): string {
  const pascal = toPascalCaseEntity(pascalOrName, 'record');
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
}

/**
 * Parses `[EntityName] field1, field2` multi-entity text blocks if present.
 */
export function parseMultiEntityRawInput(
  rawInput: string
): Array<{ name: string; fieldsRaw: string }> {
  const plain = stripHtmlToPlainText(rawInput || '').trim();
  if (!plain) return [];

  const lines = plain.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const bracketMatches = lines.filter((l) => /^\[([A-Za-z][A-Za-z0-9_\s-]{0,32})\]/.test(l));

  if (bracketMatches.length > 0) {
    const blocks: Array<{ name: string; fieldsRaw: string }> = [];
    for (const line of lines) {
      const m = line.match(/^\[([A-Za-z][A-Za-z0-9_\s-]{0,32})\]\s*:?\s*(.*)$/);
      if (m) {
        blocks.push({
          name: toPascalCaseEntity(m[1]),
          fieldsRaw: (m[2] || '').trim(),
        });
      } else if (blocks.length > 0) {
        const last = blocks[blocks.length - 1];
        last.fieldsRaw = last.fieldsRaw ? `${last.fieldsRaw}, ${line}` : line;
      }
    }
    return blocks;
  }

  return [];
}

/**
 * Serializes structured entities back to clean readable text for `4_data_columns`.
 */
export function serializeEntitiesToDataColumnsText(entities: DomainEntitySpec[]): string {
  if (entities.length === 0) return '';
  if (entities.length === 1) {
    return (entities[0].fieldsRaw || '').trim();
  }
  return entities
    .map((ent) => `[${toPascalCaseEntity(ent.name)}] ${(ent.fieldsRaw || '').trim()}`)
    .join('\n');
}

/**
 * Resolves the authoritative multi-entity domain model from `plan.dataModel.entities`
 * and/or raw `4_data_columns` text input.
 */
export function resolveMultiEntitySchemas(
  plan?: SitePlan | null,
  rawColumnsInput?: string,
  options: TranslateSchemaOptions = {}
): ResolvedEntitySchema[] {
  const storedEntities = Array.isArray(plan?.dataModel?.entities)
    ? plan!.dataModel!.entities
    : [];
  const parsedMultiFromRaw = parseMultiEntityRawInput(rawColumnsInput || '');

  let workingEntities: DomainEntitySpec[] = [];

  if (storedEntities.length > 0) {
    if (parsedMultiFromRaw.length > 1) {
      // Merge field edits from raw text if user edited [Entity] lines in Tiptap
      workingEntities = parsedMultiFromRaw.map((block, idx) => {
        const match =
          storedEntities.find((e) => toPascalCaseEntity(e.name) === block.name) ||
          storedEntities[idx];
        const name = toPascalCaseEntity(block.name);
        return {
          id: match?.id || `entity_${idx + 1}`,
          name,
          tableName: match?.tableName || toSnakePluralTable(name),
          description: match?.description || '',
          fieldsRaw: block.fieldsRaw,
          relations: match?.relations || [],
        };
      });
    } else if (storedEntities.length === 1 && (rawColumnsInput || '').trim().length > 0) {
      const single = storedEntities[0];
      workingEntities = [
        {
          ...single,
          fieldsRaw: stripHtmlToPlainText(rawColumnsInput || '').trim(),
        },
      ];
    } else {
      workingEntities = storedEntities;
    }
  } else if (parsedMultiFromRaw.length > 0) {
    workingEntities = parsedMultiFromRaw.map((block, idx) => ({
      id: `entity_${idx + 1}`,
      name: block.name,
      tableName: toSnakePluralTable(block.name),
      description: '',
      fieldsRaw: block.fieldsRaw,
      relations: [],
    }));
  } else {
    const tokens = parseDataColumnsInput(rawColumnsInput || '');
    if (tokens.length === 0) {
      return [];
    }
    const primarySlug = inferPrimaryEntityNameFromPlan(plan);
    workingEntities = [
      {
        id: 'entity_1',
        name: primarySlug,
        tableName: toSnakePluralTable(primarySlug),
        description: '',
        fieldsRaw: tokens.join(', '),
        relations: [],
      },
    ];
  }

  // Build entity lookup for relations
  const entityById = new Map(workingEntities.map((e) => [e.id, e]));
  const entityByName = new Map(workingEntities.map((e) => [toPascalCaseEntity(e.name), e]));

  return workingEntities.map((ent, idx) => {
    const cleanName = toPascalCaseEntity(ent.name, `Entity${idx + 1}`);
    const tableName = ent.tableName?.trim() || toSnakePluralTable(cleanName);
    const tokens = parseDataColumnsInput(ent.fieldsRaw);

    // Reserve FK keys generated from relations so fields don't collide
    const resolvedRelations: ResolvedEntityRelation[] = (ent.relations || [])
      .map((rel, rIdx): ResolvedEntityRelation | null => {
        const target =
          entityById.get(rel.targetEntityId) ||
          entityByName.get(toPascalCaseEntity(rel.targetEntityName, ''));
        if (!target || target.id === ent.id) return null;
        const targetPascal = toPascalCaseEntity(target.name);
        const targetTable = target.tableName?.trim() || toSnakePluralTable(targetPascal);
        const fkCamel = rel.foreignKey?.trim() || `${toSingularCamel(targetPascal)}Id`;
        const fkSnake = `${toSingularSnake(targetPascal)}_id`;
        return {
          id: rel.id || `rel_${idx}_${rIdx}`,
          targetEntityId: target.id,
          targetEntityName: targetPascal,
          targetTableName: targetTable,
          type: rel.type || '1:N',
          foreignKeyCamel: fkCamel,
          foreignKeySnake: fkSnake,
          description: rel.description,
        };
      })
      .filter((r): r is ResolvedEntityRelation => Boolean(r));

    const fkCamelKeys = resolvedRelations
      .filter((r) => r.type !== 'N:M')
      .map((r) => r.foreignKeyCamel);
    const fkSnakeKeys = resolvedRelations
      .filter((r) => r.type !== 'N:M')
      .map((r) => r.foreignKeySnake);

    const fields = translateColumnsToSchema(tokens, {
      reservedCamelKeys: [
        ...(options.reservedCamelKeys || ['id', 'createdAt', 'updatedAt', 'status']),
        ...fkCamelKeys,
      ],
      reservedSnakeKeys: [
        ...(options.reservedSnakeKeys || ['id', 'created_at', 'updated_at', 'status']),
        ...fkSnakeKeys,
      ],
    });

    return {
      id: ent.id,
      name: cleanName,
      tableName,
      description: ent.description,
      fieldsRaw: ent.fieldsRaw,
      fields,
      relations: resolvedRelations,
    };
  });
}

function inferPrimaryEntityNameFromPlan(plan?: SitePlan | null): string {
  const corpus = `${plan?.metadata?.projectName || ''} ${(plan?.navigation?.pageStructure || [])
    .map((p) => p.name)
    .join(' ')}`.toLowerCase();
  if (corpus.includes('예약') || corpus.includes('booking') || corpus.includes('reservation')) {
    return 'Booking';
  }
  if (corpus.includes('주문') || corpus.includes('order')) {
    return 'Order';
  }
  if (corpus.includes('고객') || corpus.includes('crm') || corpus.includes('customer')) {
    return 'Customer';
  }
  if (corpus.includes('일정') || corpus.includes('schedule')) {
    return 'Schedule';
  }
  if (corpus.includes('결제') || corpus.includes('정산') || corpus.includes('invoice')) {
    return 'Invoice';
  }
  return 'MainRecord';
}

export interface MultiEntityCodeCompileOptions {
  projectName: string;
  formType?: string;
  pwaSupport?: string;
  stackSummary?: string;
  securitySummary?: string;
  domainRuleCount?: number;
  isLocalFirst?: boolean;
  pages?: Array<{ name: string; route?: string; slug?: string; purpose?: string; script?: string }>;
  milestoneLines?: string[];
}

export function compileMultiEntityTypeScript(
  entities: ResolvedEntitySchema[],
  opts: MultiEntityCodeCompileOptions
): string {
  const escJs = (value: string) =>
    value.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, ' ');

  const header = `/**
 * @file ${opts.projectName} - Core Domain Entities & Zod Runtime Schemas
 * @platform ${opts.formType || 'web_responsive'}${opts.pwaSupport && opts.pwaSupport !== 'none' ? ` (${opts.pwaSupport})` : ''}
 * @stack ${opts.stackSummary || 'TypeScript + Zod'}
 * @security ${opts.securitySummary || 'RBAC + TLS'}
 * @entities ${entities.length} entity model(s) · @domainRules ${opts.domainRuleCount || 0} active rule(s)
 */
import { z } from 'zod';

export type EntityStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'ARCHIVED';
`;

  if (entities.length === 0) {
    return `${header}
export const MainRecordSchema = z.object({
  id: z.string().uuid(),
  // 04 [데이터 항목]에 필드를 입력하면 도메인 스키마가 자동 생성됩니다.
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type MainRecord = z.infer<typeof MainRecordSchema>;
`;
  }

  const entityBlocks = entities.map((ent) => {
    const fkLines = ent.relations.map((rel) => {
      if (rel.type === 'N:M') {
        return `  ${toSingularCamel(rel.targetEntityName)}Ids: z.array(z.string().uuid()).default([]), // N:M ${rel.targetEntityName}`;
      }
      return `  ${rel.foreignKeyCamel}: z.string().uuid(), // ${rel.type} FK -> ${rel.targetEntityName}`;
    });

    const fieldLines =
      ent.fields.length > 0
        ? ent.fields.map(
            (f) => `  ${f.camelCase}: ${f.zodType}, // ${f.label}`
          )
        : ['  // (필드 미정의)'];

    return `${ent.description ? `/** ${ent.description} */\n` : ''}export const ${ent.name}Schema = z.object({
  id: z.string().uuid(),
${fkLines.length > 0 ? `${fkLines.join('\n')}\n` : ''}${fieldLines.join('\n')}
  status: z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'ARCHIVED']).default('PENDING'),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type ${ent.name} = z.infer<typeof ${ent.name}Schema>;`;
  });

  const routesBlock =
    opts.pages && opts.pages.length > 0
      ? `\nexport interface AppNavigationRoute {
  name: string;
  path: string;
  purpose: string;
}

export const APP_ROUTES: AppNavigationRoute[] = [
${opts.pages
  .map(
    (p) =>
      `  { name: '${escJs(p.name)}', path: '${escJs(p.route || p.slug || '/')}', purpose: '${escJs(stripHtmlToPlainText(p.purpose || p.script || ''))}' },`
  )
  .join('\n')}
];`
      : '';

  const milestoneBlock =
    opts.milestoneLines && opts.milestoneLines.length > 0
      ? `\n\nexport const ROADMAP_MILESTONES: readonly string[] = [\n${opts.milestoneLines
          .map((m) => `  '${escJs(m)}',`)
          .join('\n')}\n];`
      : '';

  return `${header}\n${entityBlocks.join('\n\n')}\n${routesBlock}${milestoneBlock}\n`;
}

export function compileMultiEntitySqlDdl(
  entities: ResolvedEntitySchema[],
  opts: MultiEntityCodeCompileOptions
): string {
  const engineLabel = opts.isLocalFirst
    ? 'SQLite / IndexedDB Sync Store / PostgreSQL'
    : 'PostgreSQL / Supabase / D1';

  const header = `-- ============================================================================
-- ${opts.projectName} Multi-Entity Schema DDL (${engineLabel})
-- Platform: ${opts.formType || 'web_responsive'} · Stack: ${opts.stackSummary || 'TypeScript'}
-- Security: ${opts.securitySummary || 'RBAC'} · Entities: ${entities.length} · Rules: ${opts.domainRuleCount || 0}
-- ============================================================================`;

  if (entities.length === 0) {
    return `${header}

-- 04 [핵심 데이터 항목]을 입력하면 테이블 DDL 및 외래키(FK)가 자동 생성됩니다.`;
  }

  // Topological sort: parent tables referenced by 1:N / 1:1 should appear earlier when acyclic
  const inDegree = new Map<string, number>(entities.map((e) => [e.id, 0]));
  const dependents = new Map<string, string[]>(entities.map((e) => [e.id, []]));

  for (const ent of entities) {
    for (const rel of ent.relations) {
      if (rel.type !== 'N:M' && inDegree.has(rel.targetEntityId)) {
        inDegree.set(ent.id, (inDegree.get(ent.id) || 0) + 1);
        dependents.get(rel.targetEntityId)?.push(ent.id);
      }
    }
  }

  const ordered: ResolvedEntitySchema[] = [];
  const queue = entities.filter((e) => (inDegree.get(e.id) || 0) === 0);
  const visited = new Set<string>();

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (visited.has(curr.id)) continue;
    visited.add(curr.id);
    ordered.push(curr);
    for (const depId of dependents.get(curr.id) || []) {
      const nextDeg = (inDegree.get(depId) || 1) - 1;
      inDegree.set(depId, nextDeg);
      if (nextDeg <= 0) {
        const depEnt = entities.find((e) => e.id === depId);
        if (depEnt) queue.push(depEnt);
      }
    }
  }
  for (const ent of entities) {
    if (!visited.has(ent.id)) ordered.push(ent);
  }

  const tableBlocks: string[] = [];
  const junctionTables = new Set<string>();

  for (const ent of ordered) {
    const fkCols = ent.relations
      .filter((r) => r.type !== 'N:M')
      .map(
        (r) =>
          `  ${r.foreignKeySnake} UUID NOT NULL${r.type === '1:1' ? ' UNIQUE' : ''} REFERENCES ${r.targetTableName}(id) ON DELETE CASCADE, -- ${r.type} -> ${r.targetEntityName}`
      );

    const fieldCols =
      ent.fields.length > 0
        ? ent.fields.map((f) => `  ${f.snakeCase} ${f.sqlType}, -- ${f.label}`)
        : ['  -- (필드 미정의)'];

    const fkIndexes = ent.relations
      .filter((r) => r.type !== 'N:M')
      .map(
        (r) =>
          `CREATE INDEX IF NOT EXISTS idx_${ent.tableName}_${r.foreignKeySnake} ON ${ent.tableName}(${r.foreignKeySnake});`
      );

    tableBlocks.push(`CREATE TABLE IF NOT EXISTS ${ent.tableName} (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
${fkCols.length > 0 ? `${fkCols.join('\n')}\n` : ''}${fieldCols.join('\n')}
  status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_${ent.tableName}_created_at ON ${ent.tableName}(created_at DESC);
${fkIndexes.join('\n')}${fkIndexes.length > 0 ? '\n' : ''}
ALTER TABLE ${ent.tableName} ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow authorized role access on ${ent.tableName}" ON ${ent.tableName}
  FOR ALL USING (auth.role() = 'authenticated');`);

    // Junction tables for N:M relations
    for (const rel of ent.relations.filter((r) => r.type === 'N:M')) {
      const pair = [ent.tableName, rel.targetTableName].sort();
      const junctionName = `${pair[0]}_${pair[1]}`;
      if (junctionTables.has(junctionName)) continue;
      junctionTables.add(junctionName);
      tableBlocks.push(`-- N:M Junction Table (${ent.name} <-> ${rel.targetEntityName})
CREATE TABLE IF NOT EXISTS ${junctionName} (
  ${toSingularSnake(ent.name)}_id UUID NOT NULL REFERENCES ${ent.tableName}(id) ON DELETE CASCADE,
  ${toSingularSnake(rel.targetEntityName)}_id UUID NOT NULL REFERENCES ${rel.targetTableName}(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (${toSingularSnake(ent.name)}_id, ${toSingularSnake(rel.targetEntityName)}_id)
);`);
    }
  }

  return `${header}\n\n${tableBlocks.join('\n\n')}`;
}

export interface CompiledRestEndpoint {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  summary: string;
  auth: string;
  status: string;
}

export function compileMultiEntityRestApi(
  entities: ResolvedEntitySchema[],
  opts: {
    projectName: string;
    isLocalFirst: boolean;
    authMode: string;
    ruleCount: number;
    pages: Array<{ name: string; route?: string; slug?: string; purpose?: string; script?: string }>;
    localeStrings?: {
      listSuffix?: string;
      createPrefix?: string;
      detailSummary?: string;
      patchSummary?: string;
      deleteSummary?: string;
    };
  }
): CompiledRestEndpoint[] {
  const effectiveEntities: ResolvedEntitySchema[] =
    entities.length > 0
      ? entities
      : [
          {
            id: 'default',
            name: inferPrimaryEntityNameFromPlan(null),
            tableName: toSnakePluralTable(inferPrimaryEntityNameFromPlan(null)),
            fieldsRaw: '',
            fields: [],
            relations: [],
          },
        ];

  const endpoints: CompiledRestEndpoint[] = [];
  const ruleSuffix = opts.ruleCount > 0 ? ` · 규칙 ${opts.ruleCount}건 검증` : '';

  for (const ent of effectiveEntities) {
    const previewFields = ent.fields
      .slice(0, 3)
      .map((f) => f.label)
      .join(', ');
    const base = `/api/v1/${ent.tableName}`;

    endpoints.push(
      {
        method: 'GET',
        path: base,
        summary: `[${ent.name}] 목록 조회 (${previewFields || '전체 필드'} · 필터링 및 페이지네이션)`,
        auth: opts.authMode,
        status: '200 OK',
      },
      {
        method: 'POST',
        path: base,
        summary: `[${ent.name}] 신규 레코드 생성 (${ent.name}Schema Zod 검증${ruleSuffix})`,
        auth: opts.authMode,
        status: '201 Created',
      },
      {
        method: 'GET',
        path: `${base}/:id`,
        summary: `[${ent.name}] 단일 레코드 상세 및 연관 관계 조회`,
        auth: opts.authMode,
        status: '200 OK',
      },
      {
        method: 'PATCH',
        path: `${base}/:id`,
        summary: `[${ent.name}] 상태/필드 업데이트 및 도메인 규칙 검증${ruleSuffix}`,
        auth: opts.authMode,
        status: '200 OK',
      },
      {
        method: 'DELETE',
        path: `${base}/:id`,
        summary: `[${ent.name}] 삭제 및 RBAC 권한/감사 기록`,
        auth: opts.authMode,
        status: '204 No Content',
      }
    );

    // Relational sub-resource routes
    for (const rel of ent.relations) {
      endpoints.push({
        method: 'GET',
        path: `/api/v1/${rel.targetTableName}/:id/${ent.tableName}`,
        summary: `[${rel.targetEntityName} → ${ent.name}] 부모 기준 하위 ${ent.name} 목록 조회 (${rel.type})`,
        auth: opts.authMode,
        status: '200 OK',
      });
    }
  }

  return endpoints;
}

