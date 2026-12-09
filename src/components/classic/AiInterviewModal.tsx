import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  ArrowRight,
  ArrowLeft,
  Check,
  AlertTriangle,
  Sparkles,
  Lock,
  Loader2,
  SlidersHorizontal,
  Globe,
  Circle,
  CornerDownLeft,
} from 'lucide-react';
import { AppFormType } from '../../types';
import { useLanguage } from '../../contexts/LanguageContext';
import { Tooltip } from '../guide/Tooltip';
import {
  generateInterviewQuestions,
  synthesizeFullBlueprintFromInterview,
  InterviewQuestion,
  InterviewAnswerEntry,
  SynthesizedBlueprintResult,
} from '../../lib/aiArchitectGuide';

export interface AiInterviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialIdea?: string;
  lockedChapters?: number[];
  onApplyBlueprint: (result: SynthesizedBlueprintResult) => void;
}

const PLATFORM_OPTIONS: Array<{
  id: AppFormType | 'auto';
  ko: string;
  en: string;
  ja: string;
  idLabel: string;
}> = [
  { id: 'auto', ko: 'AI 자동 추천', en: 'Auto Recommend', ja: 'AI自動推奨', idLabel: 'Rekomendasi AI' },
  { id: 'web_responsive', ko: '반응형 웹', en: 'Responsive Web', ja: 'レスポンシブWeb', idLabel: 'Web Responsif' },
  { id: 'web_pwa', ko: '웹 + 설치형 PWA', en: 'Web + PWA', ja: 'Web + PWA', idLabel: 'Web + PWA' },
  { id: 'mobile_hybrid', ko: '모바일 앱 (iOS/Android)', en: 'Mobile App', ja: 'モバイルアプリ', idLabel: 'Aplikasi Mobile' },
  { id: 'desktop_app', ko: '데스크톱 앱', en: 'Desktop App', ja: 'デスクトップアプリ', idLabel: 'Aplikasi Desktop' },
];

export const AiInterviewModal: React.FC<AiInterviewModalProps> = ({
  isOpen,
  onClose,
  initialIdea = '',
  lockedChapters = [],
  onApplyBlueprint,
}) => {
  const navigate = useNavigate();
  const { language, pick } = useLanguage();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [idea, setIdea] = useState(initialIdea);
  const [benchmarkUrl, setBenchmarkUrl] = useState('');
  const [platformPref, setPlatformPref] = useState<AppFormType | 'auto'>('auto');

  const [isLoadingQuestions, setIsLoadingQuestions] = useState(false);
  const [questionsBundle, setQuestionsBundle] = useState<{
    detectedDomainTitle: string;
    recommendedPlatform: AppFormType;
    platformReason: string;
    questions: InterviewQuestion[];
    modelLabel: string;
  } | null>(null);

  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [customNotes, setCustomNotes] = useState<Record<string, string>>({});

  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [streamCharCount, setStreamCharCount] = useState(0);
  const [synthesizedResult, setSynthesizedResult] = useState<SynthesizedBlueprintResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSynthesizing && !isLoadingQuestions) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSynthesizing, isLoadingQuestions, onClose]);

  useEffect(() => {
    if (isOpen && initialIdea && !idea.trim()) {
      setIdea(initialIdea);
    }
  }, [isOpen, initialIdea, idea]);

  if (!isOpen) return null;

  const starterExamples = [
    pick({
      ko: '동네 반찬가게 주간 식단 정기구독 및 당일 픽업 예약 웹앱',
      en: 'Neighborhood meal-kit weekly subscription & pickup scheduling web app',
      ja: '地域の惣菜店向け週間サブスク・当日受取予約Webアプリ',
      id: 'Aplikasi langganan lauk mingguan dan jadwal ambil di toko lokal',
    }),
    pick({
      ko: '1인 필라테스 스튜디오 수강권 잔여횟수 관리 및 수업 예약 앱',
      en: 'Boutique pilates studio class booking & session pass tracker app',
      ja: '個人ピラティススタジオの回数券管理・レッスン予約アプリ',
      id: 'Aplikasi manajemen kuota kelas dan reservasi studio pilates',
    }),
    pick({
      ko: '소규모 인테리어 시공 현장 공정 사진 공유 및 정산 승인 포털',
      en: 'Interior remodeling site photo log and milestone payment approval portal',
      ja: '小規模内装工事の現場写真共有・請求承認ポータル',
      id: 'Portal log foto proyek renovasi dan persetujuan pembayaran bertahap',
    }),
  ];

  const handleGenerateQuestions = async () => {
    if (!idea.trim() || isLoadingQuestions) return;
    setErrorMsg(null);
    setIsLoadingQuestions(true);
    try {
      const bundle = await generateInterviewQuestions({
        idea,
        platformPreference: platformPref,
        benchmarkUrl: benchmarkUrl.trim() || undefined,
        language,
      });
      setQuestionsBundle(bundle);
      // Pre-clear old selections if regenerating
      const initialSelections: Record<string, string> = {};
      for (const q of bundle.questions) {
        if (q.options[0]) initialSelections[q.id] = q.options[0];
      }
      setSelectedOptions(initialSelections);
      setCustomNotes({});
      setStep(2);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          pick({
            ko: 'AI 질문을 생성하지 못했습니다. AI 설정을 확인해 주세요.',
            en: 'Failed to generate AI discovery questions.',
            ja: 'AI質問の生成に失敗しました。',
            id: 'Gagal membuat pertanyaan wawancara AI.',
          })
      );
    } finally {
      setIsLoadingQuestions(false);
    }
  };

  const handleSynthesizeBlueprint = async () => {
    if (!questionsBundle || isSynthesizing) return;
    setErrorMsg(null);
    setStreamCharCount(0);
    setIsSynthesizing(true);
    setStep(3);

    try {
      const answers: InterviewAnswerEntry[] = questionsBundle.questions.map((q) => ({
        questionId: q.id,
        category: q.category,
        question: q.question,
        selectedOption: selectedOptions[q.id] || '',
        customNote: customNotes[q.id] || '',
      }));

      const result = await synthesizeFullBlueprintFromInterview({
        idea,
        platformPreference: questionsBundle.recommendedPlatform,
        benchmarkUrl: benchmarkUrl.trim() || undefined,
        answers,
        language,
        onStreamProgress: (chars) => setStreamCharCount(chars),
      });
      setSynthesizedResult(result);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          pick({
            ko: '기획서 구조화 중 오류가 발생했습니다.',
            en: 'Failed to synthesize blueprint from interview.',
            ja: '仕様書の構造化中にエラーが発生しました。',
            id: 'Terjadi kesalahan saat menyusun blueprint.',
          })
      );
      setStep(2);
    } finally {
      setIsSynthesizing(false);
    }
  };

  const handleApplyAndClose = () => {
    if (!synthesizedResult) return;
    onApplyBlueprint(synthesizedResult);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={pick({
        ko: 'AI 아키텍트 인터뷰 위저드',
        en: 'AI Architect Interview Wizard',
        ja: 'AIアーキテクト・インタビューウィザード',
        id: 'Wizard Wawancara Arsitek AI',
      })}
    >
      <div className="w-full max-w-3xl bg-[var(--theme-canvas)] border-2 border-[var(--theme-ink-strong)] rounded-none flex flex-col max-h-[90vh] overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-[var(--theme-stage)] border-b border-[var(--theme-border-hairline)] flex items-center justify-between gap-4 shrink-0">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2 text-xs font-mono text-[var(--theme-ink-muted)] tabular-nums">
              <span>AI ARCHITECT INTERVIEW</span>
              <span aria-hidden="true">·</span>
              <span>STEP 0{step} / 03</span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[var(--theme-ink-strong)] tracking-tight truncate">
              {pick({
                ko: '아이디어 한 줄 → 9개 챕터 사양서 구조화',
                en: 'One-Line Idea → 9-Chapter Structured Specification',
                ja: 'アイデア1行 → 9章開発仕様書の構造化',
                id: 'Satu Ide → Spesifikasi Terstruktur 9 Bab',
              })}
            </h2>
          </div>

          <Tooltip content={pick({ ko: '닫기', en: 'Close', ja: '閉じる', id: 'Tutup' })} position="left">
            <button
              type="button"
              onClick={onClose}
              disabled={isSynthesizing || isLoadingQuestions}
              className="p-2 border border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)] text-[var(--theme-ink-primary)] cursor-pointer disabled:opacity-40 shrink-0"
              aria-label={pick({ ko: '닫기', en: 'Close', ja: '閉じる', id: 'Tutup' })}
            >
              <X size={18} />
            </button>
          </Tooltip>
        </div>

        {/* Stepper Bar */}
        <div className="grid grid-cols-3 border-b border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-xs font-bold shrink-0">
          <div
            className={`px-4 py-2.5 flex items-center gap-2 border-r border-[var(--theme-border-hairline)] ${
              step === 1 ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]' : 'text-[var(--theme-ink-secondary)]'
            }`}
          >
            <span className="font-mono tabular-nums">01</span>
            <span className="truncate">{pick({ ko: '서비스 아이디어', en: 'Service Idea', ja: 'アイデア入力', id: 'Ide Layanan' })}</span>
          </div>
          <div
            className={`px-4 py-2.5 flex items-center gap-2 border-r border-[var(--theme-border-hairline)] ${
              step === 2 ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]' : 'text-[var(--theme-ink-secondary)]'
            }`}
          >
            <span className="font-mono tabular-nums">02</span>
            <span className="truncate">{pick({ ko: '도메인 질문 답변', en: 'Domain Q&A', ja: '要件インタビュー', id: 'Tanya Jawab Domain' })}</span>
          </div>
          <div
            className={`px-4 py-2.5 flex items-center gap-2 ${
              step === 3 ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]' : 'text-[var(--theme-ink-secondary)]'
            }`}
          >
            <span className="font-mono tabular-nums">03</span>
            <span className="truncate">{pick({ ko: '사양서 검토 · 반영', en: 'Review & Apply', ja: '仕様確認・反映', id: 'Tinjau & Terapkan' })}</span>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto custom-scroll p-6 space-y-6">
          {errorMsg && (
            <div className="p-4 border border-[var(--theme-danger)] bg-[var(--theme-danger-bg)] text-[var(--theme-danger)] text-sm flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 font-bold min-w-0">
                <AlertTriangle size={17} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              <Tooltip
                content={pick({
                  ko: '인공지능 엔진 설정으로 이동',
                  en: 'Open AI Engine Settings',
                  ja: 'AIエンジン設定へ移動',
                  id: 'Buka Pengaturan Mesin AI',
                })}
                position="left"
              >
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate('/settings?tab=engine');
                  }}
                  aria-label={pick({
                    ko: '인공지능 엔진 설정으로 이동',
                    en: 'Open AI Engine Settings',
                    ja: 'AIエンジン設定へ移動',
                    id: 'Buka Pengaturan Mesin AI',
                  })}
                  className="p-2 border border-[var(--theme-danger)]/40 hover:border-[var(--theme-danger)] cursor-pointer shrink-0 flex items-center justify-center"
                >
                  <SlidersHorizontal size={14} />
                </button>
              </Tooltip>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-6">
              <div className="space-y-2">
                <label className="block text-sm font-extrabold text-[var(--theme-ink-strong)]">
                  {pick({
                    ko: '어떤 서비스를 만들고 싶으신가요?',
                    en: 'What service or app would you like to build?',
                    ja: 'どのようなサービスを作りたいですか？',
                    id: 'Layanan atau aplikasi apa yang ingin Anda bangun?',
                  })}
                </label>
                <p className="text-xs text-[var(--theme-ink-secondary)] leading-relaxed">
                  {pick({
                    ko: '코딩 용어 없이 평범한 말로 한두 문장만 적어주세요. AI가 업종과 맥락에 맞는 핵심 질문 5~6개를 뽑아 빈칸을 함께 채워드립니다.',
                    en: 'Describe your idea in plain everyday language. AI will ask 5–6 domain-specific questions so we can structure the full specification together.',
                    ja: '専門用語なしで1〜2文入力してください。AIがドメインに特化した5〜6個の質問を作成し、仕様書を一緒に組み立てます。',
                    id: 'Jelaskan ide Anda dengan bahasa sehari-hari. AI akan menyiapkan 5–6 pertanyaan spesifik agar spesifikasi tersusun rapi.',
                  })}
                </p>
                <textarea
                  rows={4}
                  value={idea}
                  onChange={(e) => setIdea(e.target.value)}
                  placeholder={pick({
                    ko: '예: 동네 반찬가게 주간 식단 정기구독 및 당일 픽업 예약 웹앱',
                    en: 'e.g., Weekly meal subscription and local pickup booking app for a neighborhood kitchen',
                    ja: '例：地域の惣菜店向け週間定期便・当日受取予約Webアプリ',
                    id: 'Contoh: Aplikasi langganan katering mingguan dan reservasi ambil di toko',
                  })}
                  className="w-full p-4 bg-[var(--theme-stage)] border border-[var(--theme-border-strong)] focus:border-[var(--theme-ink-strong)] text-base text-[var(--theme-ink-strong)] placeholder-[var(--theme-ink-muted)] outline-none rounded-none leading-relaxed"
                />
              </div>

              <div className="space-y-2">
                <span className="text-xs font-bold text-[var(--theme-ink-muted)] block">
                  {pick({
                    ko: '도메인 아이디어 예시 (클릭 시 입력란에 반영)',
                    en: 'Quick Domain Examples (click to fill)',
                    ja: 'ドメインアイデア例（クリックで入力）',
                    id: 'Contoh Ide Domain (klik untuk mengisi)',
                  })}
                </span>
                <div className="flex flex-col gap-2">
                  {starterExamples.map((ex, i) => (
                    <div
                      key={i}
                      onClick={() => setIdea(ex)}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] hover:border-[var(--theme-ink-strong)] text-xs text-[var(--theme-ink-primary)] transition-colors cursor-pointer"
                    >
                      <span className="text-left leading-relaxed">{ex}</span>
                      <Tooltip content={pick({ ko: '이 예시 입력란에 반영', en: 'Use this example', ja: 'この例を入力', id: 'Gunakan contoh ini' })} position="left">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIdea(ex);
                          }}
                          aria-label={pick({ ko: '이 예시 입력란에 반영', en: 'Use this example', ja: 'この例を入力', id: 'Gunakan contoh ini' })}
                          className="p-1.5 border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] hover:border-[var(--theme-ink-strong)] text-[var(--theme-ink-strong)] cursor-pointer shrink-0"
                        >
                          <CornerDownLeft size={13} />
                        </button>
                      </Tooltip>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-[var(--theme-ink-strong)]">
                  {pick({
                    ko: '참고하는 벤치마킹 사이트 주소 (선택)',
                    en: 'Benchmark / Reference Site URL (Optional)',
                    ja: '参考ベンチマークサイトURL（任意）',
                    id: 'URL Situs Referensi / Benchmark (Opsional)',
                  })}
                </label>
                <div className="relative">
                  <Globe size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--theme-ink-muted)]" />
                  <input
                    type="url"
                    value={benchmarkUrl}
                    onChange={(e) => setBenchmarkUrl(e.target.value)}
                    placeholder="https://linear.app 또는 https://calendly.com"
                    className="w-full pl-9 pr-4 py-2.5 bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] text-sm text-[var(--theme-ink-strong)] placeholder-[var(--theme-ink-muted)] outline-none rounded-none"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <span className="text-xs font-bold text-[var(--theme-ink-strong)] block">
                  {pick({
                    ko: '목표 형태 선택',
                    en: 'Target Application Form',
                    ja: 'ターゲット形式',
                    id: 'Bentuk Aplikasi Target',
                  })}
                </span>
                <div className="flex flex-wrap gap-2">
                  {PLATFORM_OPTIONS.map((opt) => {
                    const active = platformPref === opt.id;
                    const optLabel =
                      language === 'ko'
                        ? opt.ko
                        : language === 'ja'
                        ? opt.ja
                        : language === 'id'
                        ? opt.idLabel
                        : opt.en;
                    return (
                      <div
                        key={opt.id}
                        onClick={() => setPlatformPref(opt.id)}
                        className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border-[var(--theme-ink-strong)]'
                            : 'bg-[var(--theme-stage)] text-[var(--theme-ink-primary)] border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)]'
                        }`}
                      >
                        <Tooltip content={optLabel} position="top">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPlatformPref(opt.id);
                            }}
                            aria-pressed={active}
                            aria-label={optLabel}
                            className="p-0.5 flex items-center justify-center cursor-pointer"
                          >
                            {active ? <Check size={13} /> : <Circle size={12} />}
                          </button>
                        </Tooltip>
                        <span>{optLabel}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 2 && questionsBundle && (
            <div className="space-y-6">
              <div className="p-4 bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-mono text-[var(--theme-ink-muted)]">
                    {questionsBundle.recommendedPlatform} · {questionsBundle.modelLabel}
                  </div>
                  <div className="text-base font-extrabold text-[var(--theme-ink-strong)] truncate">
                    {questionsBundle.detectedDomainTitle}
                  </div>
                  {questionsBundle.platformReason && (
                    <p className="text-xs text-[var(--theme-ink-secondary)]">
                      {questionsBundle.platformReason}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-5">
                {questionsBundle.questions.map((q, idx) => {
                  const chosen = selectedOptions[q.id] || '';
                  return (
                    <div
                      key={q.id}
                      className="p-5 border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] space-y-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs text-[var(--theme-ink-muted)]">
                          <span className="font-mono font-bold tabular-nums text-[var(--theme-ink-strong)]">
                            0{idx + 1}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold">{q.category}</span>
                        </div>
                        <h3 className="text-base font-bold text-[var(--theme-ink-strong)] leading-snug">
                          {q.question}
                        </h3>
                        {q.whyItMatters && (
                          <p className="text-xs text-[var(--theme-ink-secondary)]">
                            {q.whyItMatters}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {q.options.map((opt) => {
                          const isSelected = chosen === opt;
                          return (
                            <div
                              key={opt}
                              onClick={() =>
                                setSelectedOptions((prev) => ({ ...prev, [q.id]: opt }))
                              }
                              className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-bold border transition-colors cursor-pointer text-left ${
                                isSelected
                                  ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border-[var(--theme-ink-strong)]'
                                  : 'bg-[var(--theme-stage)] text-[var(--theme-ink-primary)] border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)]'
                              }`}
                            >
                              <Tooltip content={opt} position="top">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedOptions((prev) => ({ ...prev, [q.id]: opt }));
                                  }}
                                  aria-pressed={isSelected}
                                  aria-label={opt}
                                  className="p-0.5 flex items-center justify-center cursor-pointer shrink-0"
                                >
                                  {isSelected ? <Check size={13} /> : <Circle size={12} />}
                                </button>
                              </Tooltip>
                              <span>{opt}</span>
                            </div>
                          );
                        })}
                      </div>

                      <input
                        type="text"
                        value={customNotes[q.id] || ''}
                        onChange={(e) =>
                          setCustomNotes((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder={pick({
                          ko: '보충 설명이 있다면 간단히 입력해 주세요 (선택)',
                          en: 'Optional custom note or exception detail',
                          ja: '補足や例外条件があれば入力してください（任意）',
                          id: 'Catatan tambahan opsional jika ada pengecualian',
                        })}
                        className="w-full px-3 py-2 text-xs bg-[var(--theme-stage)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] text-[var(--theme-ink-primary)] placeholder-[var(--theme-ink-muted)] outline-none"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              {isSynthesizing ? (
                <div className="py-12 px-6 border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] text-center space-y-4">
                  <Loader2 size={28} className="animate-spin mx-auto text-[var(--theme-ink-strong)]" />
                  <div className="space-y-1.5">
                    <h3 className="text-base font-extrabold text-[var(--theme-ink-strong)]">
                      {pick({
                        ko: '응답 내용을 바탕으로 9개 챕터 사양서를 구조화하는 중입니다...',
                        en: 'Structuring your 9-chapter specification from your answers...',
                        ja: '回答内容をもとに9章の開発仕様書を構造化しています...',
                        id: 'Menyusun spesifikasi 9 bab berdasarkan jawaban Anda...',
                      })}
                    </h3>
                    <p className="text-xs font-mono text-[var(--theme-ink-muted)] tabular-nums">
                      {streamCharCount > 0
                        ? pick({
                            ko: `실시간 스트리밍 수신 중 · ${streamCharCount.toLocaleString()}자`,
                            en: `Streaming live · ${streamCharCount.toLocaleString()} chars`,
                            ja: `ストリーミング受信中 · ${streamCharCount.toLocaleString()}文字`,
                            id: `Menerima aliran data · ${streamCharCount.toLocaleString()} karakter`,
                          })
                        : pick({
                            ko: 'AI 모델 연결 중...',
                            en: 'Connecting to AI model...',
                            ja: 'AIモデルに接続中...',
                            id: 'Menghubungkan ke model AI...',
                          })}
                    </p>
                  </div>
                </div>
              ) : synthesizedResult ? (
                <div className="space-y-5">
                  <div className="p-5 bg-[var(--theme-stage)] border border-[var(--theme-ink-strong)] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--theme-ink-muted)] font-mono">
                      <span>{synthesizedResult.formType}</span>
                      <span>{synthesizedResult.modelLabel}</span>
                    </div>
                    <h3 className="text-xl font-extrabold text-[var(--theme-ink-strong)]">
                      {synthesizedResult.projectName}
                    </h3>
                    <p className="text-sm text-[var(--theme-ink-primary)] leading-relaxed">
                      {synthesizedResult.description}
                    </p>
                  </div>

                  {lockedChapters.length > 0 && (
                    <div className="p-3.5 border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] flex items-center gap-2 text-xs text-[var(--theme-ink-secondary)]">
                      <Lock size={14} className="shrink-0 text-[var(--theme-danger)]" />
                      <span>
                        {pick({
                          ko: `잠금(Lock) 보호 중인 챕터(${lockedChapters.join(', ')})는 덮어쓰지 않고 유지합니다.`,
                          en: `Locked chapters (${lockedChapters.join(', ')}) will be preserved without overwriting.`,
                          ja: `ロック中のチャプター (${lockedChapters.join(', ')}) は上書きせず維持します。`,
                          id: `Bab terkunci (${lockedChapters.join(', ')}) tidak akan ditimpa.`,
                        })}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-4 border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] space-y-1">
                      <div className="text-xs text-[var(--theme-ink-muted)]">
                        {pick({ ko: '작성된 섹션', en: 'Populated Sections', ja: '生成セクション', id: 'Bagian Terisi' })}
                      </div>
                      <div className="text-lg font-extrabold font-mono tabular-nums text-[var(--theme-ink-strong)]">
                        {Object.keys(synthesizedResult.sections).length}
                      </div>
                    </div>
                    <div className="p-4 border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] space-y-1">
                      <div className="text-xs text-[var(--theme-ink-muted)]">
                        {pick({ ko: '설계된 화면', en: 'Defined Screens', ja: '設計画面数', id: 'Layar Terdefinisi' })}
                      </div>
                      <div className="text-lg font-extrabold font-mono tabular-nums text-[var(--theme-ink-strong)]">
                        {synthesizedResult.pageStructure.length}
                      </div>
                    </div>
                    <div className="p-4 border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] space-y-1">
                      <div className="text-xs text-[var(--theme-ink-muted)]">
                        {pick({ ko: '비즈니스 규칙', en: 'Business Rules', ja: 'ビジネスルール', id: 'Aturan Bisnis' })}
                      </div>
                      <div className="text-lg font-extrabold font-mono tabular-nums text-[var(--theme-ink-strong)]">
                        {synthesizedResult.businessRules.length}
                      </div>
                    </div>
                  </div>

                  {synthesizedResult.pageStructure.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-[var(--theme-ink-strong)]">
                        {pick({ ko: '도출된 화면 구조', en: 'Generated Screen Map', ja: '生成された画面構成', id: 'Peta Layar' })}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {synthesizedResult.pageStructure.map((p, idx) => (
                          <div
                            key={idx}
                            className="p-3 border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[var(--theme-ink-strong)] truncate">{p.name}</span>
                              <span className="font-mono text-[11px] text-[var(--theme-ink-muted)] shrink-0">{p.route}</span>
                            </div>
                            <p className="text-[var(--theme-ink-secondary)] line-clamp-1">{p.purpose}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {synthesizedResult.businessRules.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-[var(--theme-ink-strong)]">
                        {pick({ ko: '도출된 핵심 규칙 (WHEN / THEN)', en: 'Extracted Domain Rules', ja: '抽出されたドメインルール', id: 'Aturan Domain' })}
                      </div>
                      <div className="space-y-2">
                        {synthesizedResult.businessRules.map((r, idx) => (
                          <div
                            key={idx}
                            className="p-3 border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] text-xs space-y-1"
                          >
                            <div>
                              <span className="font-mono font-bold text-[var(--theme-ink-muted)] mr-1.5">WHEN</span>
                              <span className="text-[var(--theme-ink-primary)]">{r.when}</span>
                            </div>
                            <div>
                              <span className="font-mono font-bold text-[var(--theme-ink-muted)] mr-1.5">THEN</span>
                              <span className="font-semibold text-[var(--theme-ink-strong)]">{r.then}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-[var(--theme-stage)] border-t border-[var(--theme-border-hairline)] flex items-center justify-between gap-3 shrink-0">
          <div>
            {step === 2 && (
              <Tooltip content={pick({ ko: '아이디어 수정', en: 'Edit Idea', ja: 'アイデア修正', id: 'Ubah Ide' })} position="top">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  disabled={isSynthesizing}
                  aria-label={pick({ ko: '아이디어 수정', en: 'Edit Idea', ja: 'アイデア修正', id: 'Ubah Ide' })}
                  className="p-2.5 border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] hover:border-[var(--theme-ink-strong)] text-[var(--theme-ink-primary)] flex items-center justify-center cursor-pointer"
                >
                  <ArrowLeft size={16} />
                </button>
              </Tooltip>
            )}
            {step === 3 && !isSynthesizing && (
              <Tooltip content={pick({ ko: '답변 다시 고르기', en: 'Edit Answers', ja: '回答を修正', id: 'Ubah Jawaban' })} position="top">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  aria-label={pick({ ko: '답변 다시 고르기', en: 'Edit Answers', ja: '回答を修正', id: 'Ubah Jawaban' })}
                  className="p-2.5 border border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] hover:border-[var(--theme-ink-strong)] text-[var(--theme-ink-primary)] flex items-center justify-center cursor-pointer"
                >
                  <ArrowLeft size={16} />
                </button>
              </Tooltip>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {step === 1 && (
              <Tooltip
                content={
                  isLoadingQuestions
                    ? pick({ ko: '질문 생성 중...', en: 'Preparing questions...', ja: '質問を生成中...', id: 'Menyiapkan pertanyaan...' })
                    : pick({ ko: '맞춤 도메인 질문 생성', en: 'Generate Discovery Questions', ja: 'ドメイン質問を生成', id: 'Buat Pertanyaan Domain' })
                }
                position="top"
              >
                <button
                  type="button"
                  onClick={handleGenerateQuestions}
                  disabled={!idea.trim() || isLoadingQuestions}
                  aria-label={pick({ ko: '맞춤 도메인 질문 생성', en: 'Generate Discovery Questions', ja: 'ドメイン質問を生成', id: 'Buat Pertanyaan Domain' })}
                  className="p-2.5 bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] text-[var(--theme-btn-text)] hover:text-[var(--theme-hover-text)] disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer"
                >
                  {isLoadingQuestions ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                </button>
              </Tooltip>
            )}

            {step === 2 && (
              <Tooltip
                content={pick({
                  ko: '9개 챕터 사양서 일괄 구조화',
                  en: 'Compile 9-Chapter Specification',
                  ja: '9章仕様書を一括構造化',
                  id: 'Susun Spesifikasi 9 Bab',
                })}
                position="top"
              >
                <button
                  type="button"
                  onClick={handleSynthesizeBlueprint}
                  disabled={isSynthesizing}
                  aria-label={pick({
                    ko: '9개 챕터 사양서 일괄 구조화',
                    en: 'Compile 9-Chapter Specification',
                    ja: '9章仕様書を一括構造化',
                    id: 'Susun Spesifikasi 9 Bab',
                  })}
                  className="p-2.5 bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] text-[var(--theme-btn-text)] hover:text-[var(--theme-hover-text)] disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Sparkles size={16} />
                </button>
              </Tooltip>
            )}

            {step === 3 && !isSynthesizing && synthesizedResult && (
              <Tooltip
                content={pick({
                  ko: '워크스페이스에 전체 반영하기',
                  en: 'Apply to Workspace',
                  ja: 'ワークスペースに反映',
                  id: 'Terapkan ke Ruang Kerja',
                })}
                position="top"
              >
                <button
                  type="button"
                  onClick={handleApplyAndClose}
                  aria-label={pick({
                    ko: '워크스페이스에 전체 반영하기',
                    en: 'Apply to Workspace',
                    ja: 'ワークスペースに反映',
                    id: 'Terapkan ke Ruang Kerja',
                  })}
                  className="p-2.5 bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] text-[var(--theme-btn-text)] hover:text-[var(--theme-hover-text)] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Check size={16} />
                </button>
              </Tooltip>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AiInterviewModal;
