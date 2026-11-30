import { describe, it, expect } from 'vitest';
import {
  parseDataColumnsInput,
  translateColumnsToSchema,
  resolveMultiEntitySchemas,
  compileMultiEntityTypeScript,
  compileMultiEntitySqlDdl,
  compileMultiEntityRestApi,
} from '../schemaTranslator';
import { normalizePlan } from '../../types';

describe('schemaTranslator — collision-free deterministic schema compilation', () => {
  it('produces zero duplicate camelCase or snakeCase identifiers for Korean, English, special-char, and duplicate tokens', () => {
    const messyTokens = [
      '제목',
      '제목',
      '이름',
      'title',
      'name',
      '금액',
      '결제금액',
      '가격',
      '상태',
      'status',
      '이메일',
      'email',
      '전화번호',
      '연락처',
      '@@@',
      '!!!',
      '###',
      '예약자 특이사항',
      '현장 체크인 비고',
      '반려동물 동반 여부',
      'id',
      'createdAt',
      'updatedAt',
    ];

    const fields = translateColumnsToSchema(messyTokens, {
      reservedCamelKeys: ['id', 'createdAt', 'updatedAt', 'status'],
      reservedSnakeKeys: ['id', 'created_at', 'updated_at', 'status'],
    });

    expect(fields).toHaveLength(messyTokens.length);

    const camelKeys = fields.map((f) => f.camelCase);
    const snakeKeys = fields.map((f) => f.snakeCase);

    expect(new Set(camelKeys).size).toBe(camelKeys.length);
    expect(new Set(snakeKeys).size).toBe(snakeKeys.length);

    // Must never collide with reserved base keys
    for (const reserved of ['id', 'createdAt', 'updatedAt', 'status']) {
      expect(camelKeys).not.toContain(reserved);
    }
    for (const reservedSnake of ['id', 'created_at', 'updated_at', 'status']) {
      expect(snakeKeys).not.toContain(reservedSnake);
    }

    // All identifiers must be valid JS / SQL identifiers
    for (const field of fields) {
      expect(field.camelCase).toMatch(/^[a-z][a-zA-Z0-9]*$/);
      expect(field.snakeCase).toMatch(/^[a-z][a-z0-9_]*$/);
    }
  });

  it('parses [Entity] multi-line column definitions cleanly without leaking bracket prefixes into column names', () => {
    const raw = `
      [User] 이름, 이메일, 전화번호
      [Booking] 예약일시, 결제금액, 상태
      [Payment] 결제금액, 결제수단, 승인일시
    `;
    const parsed = parseDataColumnsInput(raw);
    expect(parsed).not.toContain('[User]');
    expect(parsed).not.toContain('[Booking]');
    expect(parsed).toContain('이름');
    expect(parsed).toContain('예약일시');
    expect(parsed).toContain('결제수단');
  });

  it('resolves multi-entity 1:N, 1:1, and N:M relations into topologically ordered SQL DDL, Zod schemas, and nested REST APIs', () => {
    const plan = normalizePlan({
      metadata: { projectName: '스튜디오 예약 플랫폼' },
      dataModel: {
        entities: [
          // Intentionally place child Booking before parent User to test topological ordering
          {
            id: 'ent_booking',
            name: 'Booking',
            tableName: 'bookings',
            description: '수업 예약 내역',
            fieldsRaw: '예약일시, 인원수, 특이사항',
            relations: [
              {
                id: 'rel_1',
                targetEntityId: 'ent_user',
                targetEntityName: 'User',
                type: '1:N',
              },
              {
                id: 'rel_2',
                targetEntityId: 'ent_tag',
                targetEntityName: 'Tag',
                type: 'N:M',
              },
            ],
          },
          {
            id: 'ent_payment',
            name: 'Payment',
            tableName: 'payments',
            description: '결제 트랜잭션',
            fieldsRaw: '결제금액, 결제상태',
            relations: [
              {
                id: 'rel_3',
                targetEntityId: 'ent_booking',
                targetEntityName: 'Booking',
                type: '1:1',
              },
            ],
          },
          {
            id: 'ent_user',
            name: 'User',
            tableName: 'users',
            description: '회원 계정',
            fieldsRaw: '이름, 이메일, 전화번호',
            relations: [],
          },
          {
            id: 'ent_tag',
            name: 'Tag',
            tableName: 'tags',
            description: '수업 태그',
            fieldsRaw: '태그명',
            relations: [],
          },
        ],
      },
    });

    const resolved = resolveMultiEntitySchemas(plan, '', {
      reservedCamelKeys: ['id', 'createdAt', 'updatedAt', 'status'],
      reservedSnakeKeys: ['id', 'created_at', 'updated_at', 'status'],
    });

    expect(resolved.map((e) => e.name)).toEqual(['Booking', 'Payment', 'User', 'Tag']);

    const sql = compileMultiEntitySqlDdl(resolved, {
      projectName: '스튜디오 예약 플랫폼',
      formType: 'web_pwa',
      isLocalFirst: false,
    });

    // Topological sort check: users must be created before bookings, bookings before payments
    const usersIdx = sql.indexOf('CREATE TABLE IF NOT EXISTS users');
    const bookingsIdx = sql.indexOf('CREATE TABLE IF NOT EXISTS bookings');
    const paymentsIdx = sql.indexOf('CREATE TABLE IF NOT EXISTS payments');
    expect(usersIdx).toBeGreaterThan(-1);
    expect(bookingsIdx).toBeGreaterThan(usersIdx);
    expect(paymentsIdx).toBeGreaterThan(bookingsIdx);

    // Check FK constraints & 1:1 UNIQUE & N:M junction table
    expect(sql).toContain('user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE');
    expect(sql).toContain('booking_id UUID NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS bookings_tags');
    expect(sql).toContain('PRIMARY KEY (booking_id, tag_id)');

    // Check Zod schema output
    const tsCode = compileMultiEntityTypeScript(resolved, {
      projectName: '스튜디오 예약 플랫폼',
      formType: 'web_pwa',
      domainRuleCount: 2,
    });
    expect(tsCode).toContain('export const UserSchema = z.object(');
    expect(tsCode).toContain('export const BookingSchema = z.object(');
    expect(tsCode).toContain('export const PaymentSchema = z.object(');
    expect(tsCode).toContain('userId: z.string().uuid()');
    expect(tsCode).toContain('tagIds: z.array(z.string().uuid())');

    // Check REST API output includes nested relationship routes
    const endpoints = compileMultiEntityRestApi(resolved, {
      projectName: '스튜디오 예약 플랫폼',
      isLocalFirst: false,
      authMode: 'Bearer JWT',
      ruleCount: 2,
      pages: [],
    });
    expect(endpoints.some((ep) => ep.path === '/api/v1/users/:id/bookings')).toBe(true);
    expect(endpoints.some((ep) => ep.path === '/api/v1/bookings/:id/payments')).toBe(true);
  });
});
