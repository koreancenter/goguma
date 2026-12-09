import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, ShieldCheck, AlertTriangle } from 'lucide-react';
import { LocalUser } from '../../lib/localAuth';
import { useLanguage } from '../../contexts/LanguageContext';
import { EditorialPageLayout } from '../classic/layout/EditorialPageLayout';

interface LogoutPageProps {
  currentUser: LocalUser | null;
  onConfirmLogout: () => Promise<void>;
}

export default function LogoutPage({ currentUser, onConfirmLogout }: LogoutPageProps) {
  const navigate = useNavigate();
  const { pick } = useLanguage();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const isGuest = Boolean(currentUser?.isAnonymous);

  const handleConfirm = async () => {
    setIsSigningOut(true);
    try {
      await onConfirmLogout();
      navigate('/', { replace: true });
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <EditorialPageLayout
      category="SESSION SECURITY"
      title={
        isGuest
          ? pick({
              ko: '게스트 세션 종료',
              en: 'End Guest Session',
              ja: 'ゲストセッション終了',
              id: 'Akhiri Sesi Tamu',
            })
          : pick({
              ko: '세션 잠금 및 로그아웃',
              en: 'Lock Session & Sign Out',
              ja: 'セッションロック・サインアウト',
              id: 'Kunci Sesi & Keluar',
            })
      }
      subtitle={
        isGuest
          ? pick({
              ko: '현재 임시 게스트 세션을 종료하고 웰컴 화면으로 돌아갑니다.',
              en: 'End the current temporary guest session and return to the welcome screen.',
              ja: '現在の一時ゲストセッションを終了し、ウェルカム画面へ戻ります。',
              id: 'Akhiri sesi tamu sementara saat ini dan kembali ke layar selamat datang.',
            })
          : pick({
              ko: '현재 로컬 작업 세션을 종료하고 웰컴 화면으로 이동합니다.',
              en: 'End the current local worker session and return to the welcome screen.',
              ja: '現在のローカル作業セッションを終了し、ウェルカム画面へ移動します。',
              id: 'Akhiri sesi kerja lokal saat ini dan kembali ke layar selamat datang.',
            })
      }
      maxWidthClass="max-w-4xl"
    >
      <div className="border border-[var(--theme-ink-strong)] bg-[var(--theme-elevated)] p-8 sm:p-12 space-y-8">
        <div className="p-6 sm:p-7 bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] flex items-center gap-5">
          <div className="w-14 h-14 bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] font-extrabold text-[24px] flex items-center justify-center shrink-0">
            {(currentUser?.displayName || 'D')[0]}
          </div>
          <div className="min-w-0">
            <div className="text-[22px] font-extrabold text-[var(--theme-ink-strong)] truncate">
              {currentUser?.displayName ||
                pick({ ko: '활성 로컬 세션', en: 'Active Local Session', ja: 'アクティブローカルセッション', id: 'Sesi Lokal Aktif' })}
            </div>
            <div className="text-[17px] text-[var(--theme-ink-secondary)] mt-1">
              {isGuest
                ? pick({
                    ko: '게스트 모드 (데이터 저장 안 됨)',
                    en: 'Guest Mode (Data Not Saved)',
                    ja: 'ゲストモード（データ未保存）',
                    id: 'Mode Tamu (Data Tidak Disimpan)',
                  })
                : currentUser?.email ||
                  pick({ ko: '로컬 브라우저 독립 계정', en: 'Independent Browser Account', ja: 'ローカルブラウザ独立アカウント', id: 'Akun Independen Browser Lokal' })}
            </div>
          </div>
        </div>

        <div className="p-6 bg-[var(--theme-stage)] border border-[var(--theme-ink-strong)] flex items-start gap-3 text-[18px] text-[var(--theme-ink-body)] leading-[1.75]">
          {isGuest ? (
            <AlertTriangle size={20} className="text-[var(--theme-ink-strong)] shrink-0 mt-1" />
          ) : (
            <ShieldCheck size={20} className="text-[var(--theme-ink-strong)] shrink-0 mt-1" />
          )}
          <span>
            {isGuest
              ? pick({
                  ko: '게스트 모드에서는 작성한 기획서와 수정 내용이 브라우저에 저장되지 않습니다. 지금 세션을 종료하면 임시 작업 내역이 모두 초기화됩니다. 데이터를 보존하려면 먼저 로컬 계정을 만들어 주세요.',
                  en: 'In Guest Mode, drafts and edits are not saved to browser storage. Ending this session immediately clears all temporary work. Create a local account first if you want to keep your draft.',
                  ja: 'ゲストモードでは作成した企画書や編集内容はブラウザに保存されません。このまま終了すると一時作業データはすべて初期化されます。保持するには先にローカルアカウントを作成してください。',
                  id: 'Dalam Mode Tamu, draf dan perubahan tidak disimpan di browser. Mengakhiri sesi akan langsung menghapus semua pekerjaan sementara. Buat akun lokal terlebih dahulu jika ingin menyimpannya.',
                })
              : pick({
                  ko: '로그아웃 시에도 브라우저 로컬 저장소(IndexedDB)에 저장된 기획서와 프로젝트 원고는 삭제되지 않고 안전하게 보존됩니다.',
                  en: 'Signing out never deletes your specifications or project manuscripts stored in browser IndexedDB.',
                  ja: 'サインアウトしても、ブラウザのローカルストレージ（IndexedDB）に保存された企画書やプロジェクト原稿は削除されず安全に保持されます。',
                  id: 'Keluar tidak akan menghapus spesifikasi maupun draf proyek Anda yang tersimpan di IndexedDB browser.',
                })}
          </span>
        </div>

        <div className="pt-6 border-t border-[var(--theme-border-hairline)] flex flex-wrap items-center justify-end gap-4">
          {isGuest && (
            <button
              type="button"
              onClick={() => navigate('/create-account')}
              className="px-6 py-3.5 border border-[var(--theme-ink-strong)] bg-[var(--theme-stage)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] text-[17px] font-bold text-[var(--theme-ink-strong)] rounded-none transition-colors cursor-pointer whitespace-nowrap"
            >
              {pick({
                ko: '정식 로컬 계정으로 먼저 저장',
                en: 'Save to Local Account First',
                ja: 'ローカルアカウントを作成して保存',
                id: 'Simpan ke Akun Lokal Dulu',
              })}
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/workspace')}
            className="px-6 py-3.5 border border-[var(--theme-border-strong)] hover:border-[var(--theme-ink-strong)] text-[17px] font-bold text-[var(--theme-ink-strong)] rounded-none cursor-pointer whitespace-nowrap"
          >
            {pick({ ko: '작업실에 머무르기', en: 'Stay in Workspace', ja: 'ワークスペースに留まる', id: 'Tetap di Ruang Kerja' })}
          </button>
          <button
            type="button"
            disabled={isSigningOut}
            onClick={handleConfirm}
            className="px-7 py-3.5 bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] text-[var(--theme-btn-text)] text-[18px] font-bold rounded-none transition-colors cursor-pointer flex items-center gap-2.5 disabled:opacity-50 whitespace-nowrap"
          >
            <LogOut size={17} />
            <span>
              {isSigningOut
                ? pick({ ko: '종료 중...', en: 'Signing out...', ja: '終了中...', id: 'Sedang keluar...' })
                : isGuest
                ? pick({ ko: '게스트 세션 종료 (초기화)', en: 'End Guest Session (Reset)', ja: 'ゲスト終了（初期化）', id: 'Akhiri Sesi Tamu (Reset)' })
                : pick({ ko: '세션 잠금 및 로그아웃', en: 'Lock Session & Sign Out', ja: 'セッションロック・サインアウト', id: 'Kunci Sesi & Keluar' })}
            </span>
          </button>
        </div>
      </div>
    </EditorialPageLayout>
  );
}
