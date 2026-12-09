import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, AlertTriangle, LogIn, UserPlus, Compass } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { useStudioHeader } from '../../contexts/StudioHeaderContext';
import { getChapters } from '../../lib/chapterData';
import { auth } from '../../lib/localAuth';
import Navbar from './layout/Navbar';
import Footer from './layout/Footer';

export default function LandingPage() {
  const { language, pick } = useLanguage();
  const { currentUser, onSelectChapter } = useStudioHeader();
  const navigate = useNavigate();
  const [isEnteringGuest, setIsEnteringGuest] = useState(false);

  const chapters = getChapters(language);
  const totalSections = chapters.reduce((sum, ch) => sum + ch.sections.length, 0);

  const isGuestSession = Boolean(currentUser?.isAnonymous);
  const isRegisteredSignedIn = Boolean(currentUser && !currentUser.isAnonymous);

  const handleEnterGuestMode = async () => {
    if (isEnteringGuest) return;
    setIsEnteringGuest(true);
    try {
      if (!isGuestSession) {
        await auth.signInAsGuest();
      }
      navigate('/workspace');
    } finally {
      setIsEnteringGuest(false);
    }
  };

  const handleChapterRowClick = (chapterId: number) => {
    if (currentUser) {
      onSelectChapter(chapterId);
      navigate('/workspace');
      return;
    }
    navigate('/login', { state: { from: { pathname: '/workspace' } } });
  };

  const principles = [
    {
      index: '01',
      title: pick({
        ko: '완전한 로컬 격리',
        en: 'Complete Local Isolation',
        ja: '完全なローカル隔離',
        id: 'Isolasi Lokal Sepenuhnya',
      }),
      desc: pick({
        ko: '외부 인증 서버나 원격 데이터베이스 없이 브라우저 로컬 저장소 내부에서만 작동합니다.',
        en: 'Operates strictly inside your browser local storage with zero remote auth or cloud database.',
        ja: '外部認証サーバーやリモートDBを使わず、ブラウザのローカルストレージ内のみで動作します。',
        id: 'Beroperasi sepenuhnya di dalam penyimpanan lokal peramban tanpa server autentikasi atau basis data jarak jauh.',
      }),
    },
    {
      index: '02',
      title: pick({
        ko: '즉각적 0ms 반응성',
        en: 'Instant 0ms Responsiveness',
        ja: '即座の0msレスポンス',
        id: 'Responsivitas Instan 0ms',
      }),
      desc: pick({
        ko: '네트워크 대기 시간 없이 오프라인에서도 즉시 집필과 실시간 프로토타입 검증이 가능합니다.',
        en: 'Write specifications and inspect live prototypes offline with zero network latency.',
        ja: 'ネットワーク遅延なしで、オフライン環境でも即座に執筆とライブプロトタイプ検証が可能です。',
        id: 'Tulis spesifikasi dan tinjau prototipe langsung secara luring tanpa latensi jaringan.',
      }),
    },
    {
      index: '03',
      title: pick({
        ko: '11종 표준 사양서 추출',
        en: '11 Production Specifications',
        ja: '11種類の標準仕様書を抽出',
        id: '11 Spesifikasi Produksi Standar',
      }),
      desc: pick({
        ko: '기획 원고와 도메인 규칙이 11개의 개발 사양서와 실행 플레이북으로 즉시 컴파일됩니다.',
        en: 'Compiles your prose and domain constraints into 11 engineering documents and a runnable playbook.',
        ja: '企画原稿とドメインルールが11種類の開発仕様書と実行プレイブックへ即座にコンパイルされます。',
        id: 'Mengompilasi draf dan aturan domain Anda menjadi 11 dokumen rekayasa dan playbook siap pakai.',
      }),
    },
  ];

  return (
    <div className="min-h-screen bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] flex flex-col selection:bg-[var(--theme-ink-strong)] selection:text-[var(--theme-canvas)] font-sans">
      <Navbar />

      <main className="flex-1">
        {/* Hero Monograph Section */}
        <section className="max-w-7xl mx-auto px-6 sm:px-10 lg:px-12 pt-14 pb-24 lg:pt-20 lg:pb-28">
          <div className="space-y-12">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--theme-border-hairline)] pb-5">
              <span className="text-[15px] sm:text-[16px] font-sans font-bold uppercase tracking-[0.16em] text-[var(--theme-ink-secondary)]">
                {pick({
                  ko: '로컬 퍼스트 사양서 스튜디오',
                  en: 'Local-First Specification Studio',
                  ja: 'ローカルファースト仕様書スタジオ',
                  id: 'Studio Spesifikasi Local-First',
                })}
              </span>
              <span className="text-[15px] sm:text-[16px] font-sans tabular-nums uppercase tracking-[0.14em] text-[var(--theme-ink-secondary)]">
                {pick({
                  ko: '무샘플 AI 아키텍처 스튜디오',
                  en: 'Zero-Sample AI Architecture Studio',
                  ja: '無サンプルAI設計スタジオ',
                  id: 'Studio Arsitektur AI Tanpa Sampel',
                })}
              </span>
            </div>

            <div className="max-w-5xl space-y-6">
              <h1
                className="font-display text-4xl sm:text-5xl lg:text-[64px] font-bold text-[var(--theme-ink-primary)] tracking-[-0.03em] leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                {pick({
                  ko: (
                    <>
                      생각의 결을 건축하는
                      <br />
                      로컬 퍼스트 사양서 스튜디오.
                    </>
                  ),
                  en: (
                    <>
                      Architecting Clarity
                      <br />
                      in Pure Local Solitude.
                    </>
                  ),
                  ja: (
                    <>
                      思考の脈絡を設計する
                      <br />
                      ローカルファースト仕様書スタジオ。
                    </>
                  ),
                  id: (
                    <>
                      Merancang Kejernihan
                      <br />
                      dalam Studio Spesifikasi Lokal.
                    </>
                  ),
                })}
              </h1>
            </div>

            <div className="pt-10 border-t-2 border-[var(--theme-ink-strong)] grid grid-cols-1 lg:grid-cols-12 gap-14 items-start">
              {/* Left Lead & Clear 3-Door Entry Actions */}
              <div className="lg:col-span-6 space-y-8">
                <p className="text-[20px] sm:text-[22px] text-[var(--theme-ink-body)] leading-[1.75] max-w-2xl">
                  {pick({
                    ko: '외부 계정 서버 없이 브라우저에서 바로 시작하는 아키텍처 작업실입니다. 기존 로컬 계정으로 로그인하거나 새 계정을 만들면 데이터가 자동 보관되며, 게스트 모드로 즉시 둘러볼 수도 있습니다.',
                    en: 'A Local-First specification studio running right in your browser. Sign in or create a local account to keep your work saved on this device, or explore immediately in Guest Mode.',
                    ja: '外部サーバー不要でブラウザから始められる設計スタジオです。ローカルアカウントでサインインまたは新規作成するとデータが自動保存され、ゲストモードで即座に体験することもできます。',
                    id: 'Studio spesifikasi Local-First langsung di peramban Anda. Masuk atau buat akun lokal untuk menyimpan draf di perangkat ini, atau coba langsung melalui Mode Tamu.',
                  })}
                </p>

                {/* Active Session Context Indicator (when already signed in) */}
                {currentUser && (
                  <div className="p-4 bg-[var(--theme-stage)] border border-[var(--theme-ink-strong)] flex flex-wrap items-center justify-between gap-3">
                    <div className="text-[15px] font-bold text-[var(--theme-ink-strong)]">
                      {isGuestSession
                        ? pick({
                            ko: `현재 게스트 모드 접속 중 (${currentUser.displayName}) · 데이터 저장 안 됨`,
                            en: `Active Guest Session (${currentUser.displayName}) · Data Not Saved`,
                            ja: `現在ゲストモード接続中 (${currentUser.displayName}) · データ保存なし`,
                            id: `Sesi Tamu Aktif (${currentUser.displayName}) · Data Tidak Disimpan`,
                          })
                        : pick({
                            ko: `현재 로그인됨 · ${currentUser.displayName} (로컬 자동 저장 활성)`,
                            en: `Signed In · ${currentUser.displayName} (Local Auto-Save Active)`,
                            ja: `サインイン中 · ${currentUser.displayName}（ローカル自動保存有効）`,
                            id: `Masuk · ${currentUser.displayName} (Simpan Otomatis Lokal Aktif)`,
                          })}
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/workspace')}
                      className="px-4 py-2 bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] text-[var(--theme-btn-text)] text-[14px] font-bold rounded-none inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>
                        {pick({
                          ko: '작업실로 계속하기',
                          en: 'Continue to Workspace',
                          ja: 'スタジオへ戻る',
                          id: 'Lanjut ke Ruang Kerja',
                        })}
                      </span>
                      <ArrowRight size={15} />
                    </button>
                  </div>
                )}

                {/* Clear 3-Door Entry Controls: Sign In | Create Local Account | Guest Mode */}
                <div className="space-y-4">
                  <div className="text-[14px] font-bold uppercase tracking-[0.14em] text-[var(--theme-ink-secondary)]">
                    {pick({
                      ko: '시작 방법 선택',
                      en: 'Choose How to Enter',
                      ja: '開始方法を選択',
                      id: 'Pilih Cara Masuk',
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <button
                      type="button"
                      onClick={() => navigate('/login?tab=quick')}
                      className="px-5 py-4 rounded-none bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] text-[var(--theme-btn-text)] text-[16px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <LogIn size={17} className="shrink-0" />
                      <span>
                        {pick({
                          ko: '로그인',
                          en: 'Sign In',
                          ja: 'ログイン',
                          id: 'Masuk',
                        })}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => navigate('/create-account')}
                      className="px-5 py-4 rounded-none border border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] hover:border-[var(--theme-hover-bg)] text-[var(--theme-ink-strong)] text-[16px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <UserPlus size={17} className="shrink-0" />
                      <span>
                        {isGuestSession
                          ? pick({
                              ko: '정식 계정 전환',
                              en: 'Save as Account',
                              ja: 'アカウント登録',
                              id: 'Buat Akun',
                            })
                          : pick({
                              ko: '로컬 계정 만들기',
                              en: 'Create Account',
                              ja: 'ローカル作成',
                              id: 'Buat Akun Lokal',
                            })}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={isEnteringGuest}
                      onClick={handleEnterGuestMode}
                      className="px-5 py-4 rounded-none border border-[var(--theme-border-strong)] bg-[var(--theme-stage)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] hover:border-[var(--theme-hover-bg)] text-[var(--theme-ink-primary)] text-[16px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      <Compass size={17} className="shrink-0" />
                      <span>
                        {isEnteringGuest
                          ? pick({ ko: '입장 중...', en: 'Entering...', ja: '入場中...', id: 'Masuk...' })
                          : pick({
                              ko: '게스트 모드',
                              en: 'Guest Mode',
                              ja: 'ゲストモード',
                              id: 'Mode Tamu',
                            })}
                      </span>
                    </button>
                  </div>

                  {/* Explicit Non-Persistence Disclosure for Guest Mode */}
                  <div className="p-4 bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] flex items-start gap-3 text-[15px] text-[var(--theme-ink-body)] leading-[1.65]">
                    <AlertTriangle size={18} className="text-[var(--theme-ink-strong)] shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-extrabold text-[var(--theme-ink-strong)]">
                        {pick({
                          ko: '게스트 모드 이용 안내 (데이터 저장 안 됨)',
                          en: 'Guest Mode Notice (Data Not Saved)',
                          ja: 'ゲストモードのご注意（データ保存なし）',
                          id: 'Pemberitahuan Mode Tamu (Data Tidak Disimpan)',
                        })}
                      </div>
                      <p>
                        {pick({
                          ko: '게스트 모드에서는 작성한 기획서와 수정 내용이 브라우저에 저장되지 않으며 새로고침·종료 시 초기화됩니다. 작업 내용을 안전하게 저장하려면 [로그인] 또는 [로컬 계정 만들기]로 입장해 주세요.',
                          en: 'Edits and specifications created in Guest Mode are not saved in your browser and reset when you refresh or leave. Use Sign In or Create Account to persist your work locally.',
                          ja: 'ゲストモードでは作成した仕様書や編集内容は保存されず、更新や終了時にリセットされます。作業を保存して続けるには「ログイン」または「ローカル作成」をご利用ください。',
                          id: 'Draf dan perubahan pada Mode Tamu tidak disimpan di browser dan akan terhapus saat dimuat ulang atau ditutup. Gunakan Masuk atau Buat Akun Lokal untuk menyimpan pekerjaan Anda.',
                        })}
                      </p>
                      {isRegisteredSignedIn && (
                        <p className="text-[14px] text-[var(--theme-ink-secondary)]">
                          {pick({
                            ko: '참고: 현재 로그인된 로컬 계정의 저장 데이터는 게스트 모드 전환 시에도 삭제되지 않고 별도로 보존됩니다.',
                            en: 'Note: Saved projects under your signed-in local account remain intact and isolated if you preview in Guest Mode.',
                            ja: '補足：サインイン中のローカルアカウントに保存されたデータは、ゲストモードに切り替えても削除されず保護されます。',
                            id: 'Catatan: Proyek tersimpan pada akun lokal Anda tetap aman dan terisolasi saat mencoba Mode Tamu.',
                          })}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Hairline Architectural Principles */}
              <div className="lg:col-span-6 border-t lg:border-t-0 border-[var(--theme-border-hairline)]">
                {principles.map((item) => (
                  <div
                    key={item.index}
                    className="py-7 border-b border-[var(--theme-border-hairline)] first:pt-0 grid grid-cols-12 gap-5 items-baseline"
                  >
                    <span className="col-span-2 text-[17px] font-bold font-sans tabular-nums text-[var(--theme-ink-secondary)] tracking-[0.12em]">
                      {item.index}
                    </span>
                    <div className="col-span-10 space-y-2">
                      <h2 className="text-[21px] sm:text-[23px] font-extrabold text-[var(--theme-ink-strong)] tracking-tight">
                        {item.title}
                      </h2>
                      <p className="text-[18px] sm:text-[19px] text-[var(--theme-ink-body)] leading-[1.7]">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Sejong-Style Curated Program Index (Chapters 01 - 09) */}
        <section className="bg-[var(--theme-stage)] border-t border-[var(--theme-border-hairline)] py-24 lg:py-32">
          <div className="max-w-7xl mx-auto px-6 sm:px-10 lg:px-12 space-y-12">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-8 border-b-2 border-[var(--theme-ink-strong)]">
              <div className="space-y-3">
                <span className="text-[15px] sm:text-[16px] font-bold font-sans uppercase tracking-[0.18em] text-[var(--theme-ink-secondary)] block">
                  {pick({
                    ko: 'Specification Program',
                    en: 'Specification Program',
                    ja: '仕様策定プログラム',
                    id: 'Program Spesifikasi',
                  })}
                </span>
                <h2 className="font-display text-[32px] sm:text-[40px] font-extrabold text-[var(--theme-ink-strong)] tracking-[-0.03em] leading-tight">
                  {pick({
                    ko: '9단계 아키텍처 집필 프로그램',
                    en: 'Nine-Chapter Specification Index',
                    ja: '9段階アーキテクチャ執筆プログラム',
                    id: 'Indeks Spesifikasi Sembilan Bab',
                  })}
                </h2>
              </div>
              <span className="text-[17px] sm:text-[18px] font-bold font-sans tabular-nums text-[var(--theme-ink-secondary)]">
                {pick({
                  ko: `01 — 0${chapters.length} 챕터 · ${totalSections}개 섹션`,
                  en: `01 — 0${chapters.length} Chapters · ${totalSections} Sections`,
                  ja: `01 — 0${chapters.length} チャプター · ${totalSections} セクション`,
                  id: `01 — 0${chapters.length} Bab · ${totalSections} Bagian`,
                })}
              </span>
            </div>

            <div className="divide-y divide-[var(--theme-border-hairline)] border-b border-[var(--theme-border-hairline)]">
              {chapters.map((chap) => (
                <button
                  key={chap.id}
                  type="button"
                  onClick={() => handleChapterRowClick(chap.id)}
                  className="w-full py-8 px-4 -mx-4 hover:bg-[var(--theme-canvas)] transition-colors grid grid-cols-12 gap-5 items-center text-left cursor-pointer group"
                >
                  <span className="col-span-2 sm:col-span-1 font-display font-bold text-[26px] sm:text-[32px] text-[var(--theme-ink-secondary)] group-hover:text-[var(--theme-ink-strong)] tabular-nums tracking-[-0.03em] transition-colors">
                    0{chap.id}
                  </span>

                  <div className="col-span-8 sm:col-span-5 min-w-0 space-y-1">
                    <div className="text-[22px] sm:text-[26px] font-extrabold text-[var(--theme-ink-strong)] tracking-tight truncate">
                      {chap.title}
                    </div>
                    <div className="text-[15px] sm:text-[16px] font-sans uppercase tracking-[0.12em] text-[var(--theme-ink-secondary)] truncate">
                      {chap.engTitle}
                    </div>
                  </div>

                  <p className="hidden sm:block sm:col-span-5 text-[18px] sm:text-[19px] text-[var(--theme-ink-body)] truncate">
                    {chap.sections.map((s) => s.title).join(' · ')}
                  </p>

                  <div className="col-span-2 sm:col-span-1 flex justify-end">
                    <ArrowRight
                      size={22}
                      className="text-[var(--theme-ink-secondary)] group-hover:text-[var(--theme-ink-strong)] group-hover:translate-x-1 transition-all"
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
