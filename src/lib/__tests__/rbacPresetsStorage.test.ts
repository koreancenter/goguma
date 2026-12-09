import { describe, it, expect, beforeEach } from 'vitest';
import {
  buildCustomRbacPresetFromMatrix,
  buildCustomRbacPresetFromText,
  deleteCustomRbacPreset,
  loadCustomRbacPresets,
  loadCustomRbacPresetsSync,
  parseRbacFromMarkdown,
  saveCustomRbacPreset,
  splitDelimitedEntries,
} from '../rbacPresetsStorage';

describe('rbacPresetsStorage & empty-default RBAC parsing', () => {
  beforeEach(() => {
    const store: Record<string, string> = {};
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => (k in store ? store[k] : null),
        setItem: (k: string, v: string) => {
          store[k] = String(v);
        },
        removeItem: (k: string) => {
          delete store[k];
        },
        clear: () => {
          for (const k of Object.keys(store)) delete store[k];
        },
      },
    });
  });

  it('returns null for empty or plain-prose persona text so default matrix has zero sample data', () => {
    expect(parseRbacFromMarkdown('')).toBeNull();
    expect(parseRbacFromMarkdown('<p></p>')).toBeNull();
    expect(parseRbacFromMarkdown('바쁜 2030 직장인 및 1인 스튜디오 원장')).toBeNull();
  });

  it('hydrates full RBAC markdown tables and partial role-only RBAC specs cleanly', () => {
    const fullMarkdown = [
      '### 사용자 역할 (RBAC Roles)',
      '- **환자**: 진료 예약 및 처방 열람',
      '- **원장**: 진료 기록 및 승인 통제',
      '',
      '### 권한 매트릭스 (R:조회 · C:생성 · U:수정 · D:삭제 · A:승인)',
      '| 기능 / 리소스 | 환자 | 원장 |',
      '| :--- | :---: | :---: |',
      '| 진료 예약 | R/C | R/C/U/D/A |',
      '',
      '### 인증 및 보안 접근 정책',
      '- 소셜 로그인 지원 (Social Login)',
      '- 관리자 2단계 인증 필수 (2FA)',
    ].join('\n');

    const parsed = parseRbacFromMarkdown(fullMarkdown);
    expect(parsed).not.toBeNull();
    expect(parsed!.roles.map((r) => r.name)).toEqual(['환자', '원장']);
    expect(parsed!.resources).toHaveLength(1);
    expect(parsed!.resources[0].perms[parsed!.roles[0].id]).toEqual({
      read: true,
      create: true,
      update: false,
      delete: false,
      approve: false,
    });
    expect(parsed!.resources[0].perms[parsed!.roles[1].id].approve).toBe(true);
    expect(parsed!.authFlags.socialLogin).toBe(true);
    expect(parsed!.authFlags.adminTwoFactor).toBe(true);
    expect(parsed!.authFlags.allowGuestBrowse).toBe(false);

    const partialMarkdown = [
      '### 사용자 역할 (RBAC Roles)',
      '- **배달기사**: 배달 접수 및 완료 처리',
    ].join('\n');
    const partial = parseRbacFromMarkdown(partialMarkdown);
    expect(partial).not.toBeNull();
    expect(partial!.roles).toHaveLength(1);
    expect(partial!.roles[0].name).toBe('배달기사');
    expect(partial!.resources).toEqual([]);
  });

  it('builds, persists, loads, and deletes custom user-registered role preset types', async () => {
    expect(splitDelimitedEntries('환자, 간호사\n원장, 환자')).toEqual(['환자', '간호사', '원장']);
    expect(buildCustomRbacPresetFromText({ label: '', rolesText: '사용자', resourcesText: '' })).toBeNull();
    expect(buildCustomRbacPresetFromText({ label: '병원 SaaS', rolesText: '   ', resourcesText: '' })).toBeNull();

    const preset = buildCustomRbacPresetFromText({
      label: '병원 예약 · 진료 SaaS',
      rolesText: '비회원, 환자, 간호사, 원장',
      resourcesText: '진료 예약, 전자 차트',
      description: '의원 전용 역할 세트',
    });
    expect(preset).not.toBeNull();
    expect(preset!.isCustom).toBe(true);
    expect(preset!.roles.map((r) => r.name)).toEqual(['비회원', '환자', '간호사', '원장']);
    expect(preset!.resources.map((r) => r.name)).toEqual(['진료 예약', '전자 차트']);
    expect(preset!.resources[0].perms[preset!.roles[3].id].approve).toBe(true);
    expect(preset!.resources[0].perms[preset!.roles[0].id].create).toBe(false);

    const matrixPreset = buildCustomRbacPresetFromMatrix({
      label: '커스텀 결재 ERP',
      roles: preset!.roles,
      resources: preset!.resources,
    });
    expect(matrixPreset.label).toBe('커스텀 결재 ERP');
    expect(matrixPreset.roles).toHaveLength(4);

    await saveCustomRbacPreset(preset!);
    await saveCustomRbacPreset(matrixPreset);
    expect(loadCustomRbacPresetsSync()).toHaveLength(2);

    const loaded = await loadCustomRbacPresets();
    expect(loaded.map((p) => p.label)).toEqual(['병원 예약 · 진료 SaaS', '커스텀 결재 ERP']);

    const remaining = await deleteCustomRbacPreset(preset!.id);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].label).toBe('커스텀 결재 ERP');
  });
});
