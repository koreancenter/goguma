import { describe, it, expect } from 'vitest';
import { analyzeSpecGapsDeterministic } from '../specGapAnalyzer';
import { FormInputEntity, normalizePlan } from '../../types';

function entry(chapterId: number, sectionKey: string, userRawInput: string, extra: Partial<FormInputEntity> = {}): FormInputEntity {
  return {
    id: `t_${chapterId}_${sectionKey}`,
    projectId: 't',
    chapterId,
    sectionKey,
    userRawInput,
    lastSavedAt: '2026-01-01T00:00:00.000Z',
    ...extra,
  };
}

describe('specGapAnalyzer — deterministic cross-chapter contradiction & omission checks', () => {
  it('flags critical platform-stack conflict when mobile_native mixes with browser IndexedDB/Vite', () => {
    const plan = normalizePlan({
      metadata: {
        projectName: '네이티브 피트니스',
        platform: 'APP',
        appProfile: { formType: 'mobile_native', pwaSupport: 'none', targetDevices: ['mobile'], distributionChannel: 'app_store' },
      },
      navigation: { pageStructure: [{ id: 'p1', name: '홈', route: '/', slug: '/', purpose: '운동 기록' }] },
    });

    const report = analyzeSpecGapsDeterministic(plan, {
      '1_project_name': entry(1, 'project_name', '네이티브 피트니스'),
      '1_problem_background': entry(1, 'problem_background', '운동 루틴 추적'),
      '2_target_persona': entry(2, 'target_persona', '헬스장 입문자'),
      '3_key_features': entry(3, 'key_features', '운동 세트 타이머 기록'),
      '4_data_columns': entry(4, 'data_columns', '운동명, 무게, 횟수'),
      '7_stack_requirements': entry(7, 'stack_requirements', 'Vite + React DOM + IndexedDB 로컬 저장'),
    });

    expect(report.criticalCount).toBeGreaterThanOrEqual(1);
    expect(report.issues.some((i) => i.id === 'gap-platform-native-web-conflict' && i.severity === 'critical')).toBe(true);
  });

  it('flags missing Ch.4 schema, missing payment/booking fields & rules, invalid Ch.6 routes, missing Ch.7 security, and TBD markers', () => {
    const plan = normalizePlan({
      metadata: {
        projectName: '결제 예약 테스트',
        platform: 'WEB',
        appProfile: { formType: 'web_pwa', pwaSupport: 'offline_first', targetDevices: ['mobile'], distributionChannel: 'web_url' },
      },
      navigation: {
        pageStructure: [
          { id: 'p1', name: '예약하기', route: 'booking', slug: 'booking', purpose: '' },
          { id: 'p2', name: '중복1', route: '/dup', slug: '/dup', purpose: '목적 있음' },
          { id: 'p3', name: '중복2', route: '/dup', slug: '/dup', purpose: '목적 있음' },
        ],
      },
    });

    const reportNoSchema = analyzeSpecGapsDeterministic(plan, {
      '1_project_name': entry(1, 'project_name', '결제 예약 테스트'),
      '1_problem_background': entry(1, 'problem_background', '온라인 예약 및 카드 결제 지원'),
      '2_target_persona': entry(2, 'target_persona', '일반 고객 TBD'),
      '3_key_features': entry(3, 'key_features', '수업 예약 및 카드 결제 기능'),
      '7_stack_requirements': entry(7, 'stack_requirements', 'PostgreSQL 클라우드 DB만 사용'),
    });

    const ids1 = reportNoSchema.issues.map((i) => i.id);
    expect(ids1).toContain('gap-pwa-offline-stack-missing');
    expect(ids1).toContain('gap-features-without-schema');
    expect(ids1).toContain('gap-payment-missing-refund-rule');
    expect(ids1).toContain('gap-booking-missing-exception-rule');
    expect(ids1).toContain('gap-routes-invalid-or-dup');
    expect(ids1).toContain('gap-sensitive-data-no-security-spec');
    expect(ids1).toContain('gap-tbd-2_target_persona');

    // Now provide schema fields that lack amount & date specifically
    const reportMissingSpecificFields = analyzeSpecGapsDeterministic(plan, {
      '1_project_name': entry(1, 'project_name', '결제 예약 테스트'),
      '1_problem_background': entry(1, 'problem_background', '온라인 예약 및 카드 결제'),
      '2_target_persona': entry(2, 'target_persona', '일반 고객'),
      '3_key_features': entry(3, 'key_features', '수업 예약 및 카드 결제'),
      '4_data_columns': entry(4, 'data_columns', '고객명, 메모'),
    });
    const ids2 = reportMissingSpecificFields.issues.map((i) => i.id);
    expect(ids2).toContain('gap-payment-missing-schema-field');
    expect(ids2).toContain('gap-booking-missing-date-field');
  });

  it('returns zero critical and zero warning issues on a complete, internally consistent specification', () => {
    const plan = normalizePlan({
      metadata: {
        projectName: '필라테스 룸 예약 매니저',
        platform: 'WEB',
        appProfile: { formType: 'web_responsive', pwaSupport: 'none', targetDevices: ['desktop', 'mobile'], distributionChannel: 'web_url' },
      },
      dataModel: {
        entities: [
          { id: 'u1', name: 'Member', tableName: 'members', fieldsRaw: '이름, 이메일, 전화번호', relations: [] },
          {
            id: 'b1',
            name: 'Booking',
            tableName: 'bookings',
            fieldsRaw: '예약일시, 결제금액, 상태',
            relations: [{ id: 'r1', targetEntityId: 'u1', targetEntityName: 'Member', type: '1:N' }],
          },
        ],
      },
      navigation: {
        pageStructure: [
          { id: 'p1', name: '홈 및 예약 현황', route: '/', slug: '/', purpose: '오늘 예약 현황 확인' },
          { id: 'p2', name: '수업 예약 및 결제', route: '/bookings', slug: '/bookings', purpose: '신규 예약 및 결제 처리' },
        ],
      },
    });

    const report = analyzeSpecGapsDeterministic(plan, {
      '1_project_name': entry(1, 'project_name', '필라테스 룸 예약 매니저'),
      '1_problem_background': entry(1, 'problem_background', '소규모 스튜디오의 전화 예약을 자동화합니다.'),
      '2_target_persona': entry(2, 'target_persona', '1인 스튜디오 원장님과 수강생'),
      '3_key_features': entry(3, 'key_features', '실시간 수업 예약 캘린더 및 토스페이먼츠 선결제'),
      '4_data_columns': entry(4, 'data_columns', '예약일시, 결제금액, 상태'),
      '4_business_rules': entry(4, 'business_rules', '', {
        businessRules: [
          {
            id: 'br1',
            when: '동일 시간대에 정원이 마감되었거나 24시간 이내 취소할 때',
            then: '중복 예약을 차단하고 환불 수수료 규정을 적용한다',
            exception: '천재지변 시 전액 환불 예외 처리한다',
            isLocked: true,
          },
        ],
      }),
      '7_stack_requirements': entry(7, 'stack_requirements', 'React 19 + TypeScript + PostgreSQL'),
      '7_data_sovereignty': entry(7, 'data_sovereignty', '결제/개인정보 TLS 암호화 및 RBAC 권한 분리'),
    });

    expect(report.confirmedPillars).toBe(5);
    expect(report.criticalCount).toBe(0);
    expect(report.warningCount).toBe(0);
  });
});
