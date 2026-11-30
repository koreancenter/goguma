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
 */
export function parseDataColumnsInput(raw: string, fallback = ''): string[] {
  const cleaned = stripHtmlToPlainText(raw || '');
  const source = cleaned || fallback;
  if (!source.trim()) return [];

  const tokens = source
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
