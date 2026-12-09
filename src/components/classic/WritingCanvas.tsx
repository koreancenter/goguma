import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  ArrowRight, ArrowLeft,
  Undo2, Check, Lock, Unlock, AlertTriangle, X, Sparkles, MessageSquarePlus,
  UserPlus, Loader2, Rocket
} from 'lucide-react';
import { getChapters, ChapterDef, SectionDef } from '../../lib/chapterData';
import { FormInputEntity, DomainBusinessRule, SectionAttachment, SitePlan } from '../../types';
import { getAISettings } from '../../lib/aiConfig';
import { useLanguage } from '../../contexts/LanguageContext';
import { buildChapterAIContext, normalizeBusinessRules } from '../../lib/businessRulesSerializer';
import { buildSectionRefinementSystemInstruction } from '../../lib/sectionSpecPrompts';
import {
  getSectionQuickGuideQuestions,
  generateSectionDraftWithAi,
} from '../../lib/aiArchitectGuide';
import {
  normalizeAttachments,
  stripHtmlToPlainText,
  markdownOrTextToHtml,
} from '../../lib/documentAttachmentParser';
import PromptExtractionHub from './PromptExtractionHub';
import { ApplicationTypeInteractiveWidget } from './ApplicationTypeInteractiveWidget';
import { FeatureMappingInteractiveWidget } from './FeatureMappingInteractiveWidget';
import { DesignSystemInteractiveWidget } from './DesignSystemInteractiveWidget';
import { NavigationArchitectureInteractiveWidget } from './NavigationArchitectureInteractiveWidget';
import { VisualSchemaBridgeWidget } from './VisualSchemaBridgeWidget';
import { TargetRbacInteractiveWidget } from './TargetRbacInteractiveWidget';
import { ArchitectureDecisionWidget } from './ArchitectureDecisionWidget';
import { RoadmapInteractiveWidget } from './RoadmapInteractiveWidget';
import { DomainRulesSection } from './DomainRulesSection';
import { BenchmarkAnalyzerWidget } from './BenchmarkAnalyzerWidget';
import { ScreenLayoutDesignerWidget } from './ScreenLayoutDesignerWidget';
import { TiptapThinkingCanvas } from './TiptapThinkingCanvas';
import { InlineGlossaryText, ChapterGlossaryBar } from '../guide/TermBadge';
import { Tooltip } from '../guide/Tooltip';

export interface WritingCanvasProps {
  currentChapter: number;
  currentSection: string;
  formInputs: Record<string, FormInputEntity>;
  onInputChange: (chapterId: number, sectionKey: string, text: string) => void;
  onBusinessRulesChange?: (chapterId: number, sectionKey: string, rules: DomainBusinessRule[]) => void;
  onAttachmentsChange?: (chapterId: number, sectionKey: string, attachments: SectionAttachment[]) => void;
  onNavigateSection: (direction: 'prev' | 'next') => void;
  onSelectChapter?: (chapterId: number) => void;
  onSelectSection?: (sectionKey: string) => void;
  plan: SitePlan;
  setPlan: (plan: SitePlan) => void;
  saveStatus: 'idle' | 'saving' | 'saved' | 'guest';
  lastSavedTime: string | null;
  largeTextMode?: boolean;
  lockedChapters?: number[];
  updatedChapters?: Set<number>;
  onToggleChapterLock?: (chapterId: number) => void;
  cachedPrototypeHtml?: string;
  isGuestMode?: boolean;
  onOpenAiArchitect?: () => void;
}

export const WritingCanvas: React.FC<WritingCanvasProps> = ({
  currentChapter,
  currentSection,
  formInputs,
  onInputChange,
  onBusinessRulesChange,
  onAttachmentsChange,
  onNavigateSection,
  onSelectChapter,
  onSelectSection,
  plan,
  setPlan,
  largeTextMode = false,
  lockedChapters = [],
  updatedChapters,
  onToggleChapterLock,
  cachedPrototypeHtml,
  isGuestMode = false,
  onOpenAiArchitect,
}) => {
  const navigate = useNavigate();
  const { language, pick } = useLanguage();
  const chapters = getChapters(language);
  const chapter: ChapterDef = chapters.find(c => c.id === currentChapter) || chapters[0];
  const scrollContainerRef = useRef<HTMLElement>(null);

  const guestModeNoticeBanner = isGuestMode ? (
    <div
      role="status"
      className="px-4 py-3 bg-[var(--theme-stage)] border border-[var(--theme-ink-strong)] rounded-none flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
        <AlertTriangle size={16} className="text-[var(--theme-ink-strong)] shrink-0 mt-0.5 sm:mt-0" />
        <span className="text-[14px] font-bold text-[var(--theme-ink-strong)] leading-snug">
          {pick({
            ko: '게스트 모드 체험 중 · 작성 중인 기획 데이터는 브라우저에 저장되지 않습니다 (새로고침·종료 시 초기화).',
            en: 'Guest Mode · Drafts and edits are NOT saved in your browser (reset on refresh or exit).',
            ja: 'ゲストモード体験中 · 作成中のデータはブラウザに保存されません（更新・終了時に初期化）。',
            id: 'Mode Tamu · Draf dan perubahan TIDAK disimpan di browser (diatur ulang saat muat ulang/keluar).',
          })}
        </span>
      </div>
      <Tooltip
        content={pick({
          ko: '로컬 계정 만들어 저장하기',
          en: 'Create Account to Save',
          ja: 'ローカルアカウントで保存',
          id: 'Buat Akun untuk Simpan',
        })}
        position="left"
      >
        <button
          type="button"
          onClick={() => navigate('/create-account')}
          aria-label={pick({
            ko: '로컬 계정 만들어 저장하기',
            en: 'Create Account to Save',
            ja: 'ローカルアカウントで保存',
            id: 'Buat Akun untuk Simpan',
          })}
          className="p-2.5 bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] text-[var(--theme-btn-text)] hover:text-[var(--theme-hover-text)] rounded-none transition-colors cursor-pointer shrink-0 flex items-center justify-center"
        >
          <UserPlus size={16} />
        </button>
      </Tooltip>
    </div>
  ) : null;

  const isChapterLocked = Boolean(
    lockedChapters.includes(currentChapter) ||
      chapter.sections.some(sec => formInputs[`${currentChapter}_${sec.key}`]?.isLocked)
  );

  // Per-section Inline AI Co-pilot State
  const [previousValuesBySection, setPreviousValuesBySection] = useState<Record<string, string | null>>({});
  const [notificationsBySection, setNotificationsBySection] = useState<Record<string, string | null>>({});
  const [errorsBySection, setErrorsBySection] = useState<Record<string, string | null>>({});
  const [refiningBySection, setRefiningBySection] = useState<Record<string, boolean>>({});
  const [quickGuideOpenBySection, setQuickGuideOpenBySection] = useState<Record<string, boolean>>({});
  const [quickAnswersBySection, setQuickAnswersBySection] = useState<Record<string, Record<string, string>>>({});

  // Reset per-section refine state and scroll to top when switching chapters
  useEffect(() => {
    setPreviousValuesBySection({});
    setNotificationsBySection({});
    setErrorsBySection({});
    setRefiningBySection({});
    setQuickGuideOpenBySection({});
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [currentChapter]);

  // Smoothly scroll to a specific section if navigated via D3 diagram / preview panel
  useEffect(() => {
    if (!currentSection || currentSection === chapter.sections[0]?.key) return;
    const target = document.getElementById(`spec-section-${currentChapter}-${currentSection}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [currentChapter, currentSection, chapter.sections]);

  const isFirstChapter = currentChapter === 1;
  const isNextReleaseHub = currentChapter === chapters.length - 1;

  const setSectionNotification = (sectionKey: string, message: string, durationMs = 3600) => {
    setErrorsBySection(prev => ({ ...prev, [sectionKey]: null }));
    setNotificationsBySection(prev => ({ ...prev, [sectionKey]: message }));
    setTimeout(() => {
      setNotificationsBySection(prev => (prev[sectionKey] === message ? { ...prev, [sectionKey]: null } : prev));
    }, durationMs);
  };

  const setSectionError = (sectionKey: string, message: string) => {
    setNotificationsBySection(prev => ({ ...prev, [sectionKey]: null }));
    setErrorsBySection(prev => ({ ...prev, [sectionKey]: message }));
  };

  const handleGenerateEmptyDraft = async (
    targetSection: SectionDef,
    quickAnswers?: Array<{ label: string; answer: string }>
  ) => {
    if (isChapterLocked) return;
    const secKey = `${currentChapter}_${targetSection.key}`;
    const secValue = formInputs[secKey]?.userRawInput || '';
    const hasCrossContext =
      Object.values(formInputs).some((entry) => stripHtmlToPlainText(entry?.userRawInput || '').length > 0) ||
      Boolean(plan.metadata?.projectName?.trim());
    const hasQuickAnswers = Boolean(quickAnswers?.some((qa) => qa.answer.trim().length > 0));

    if (!hasCrossContext && !hasQuickAnswers) {
      setQuickGuideOpenBySection(prev => ({ ...prev, [targetSection.key]: true }));
      setSectionNotification(
        targetSection.key,
        pick({
          ko: '아직 다른 챕터 입력이 없어 3문항 가이드를 열었습니다. 간단한 키워드만 적어 초안을 생성해 보세요.',
          en: 'Opened the 3-question guide because no prior chapter context exists yet. Fill in quick keywords to generate a draft.',
          ja: '他の章にまだ入力がないため3問ガイドを開きました。簡単なキーワードで下書きを生成できます。',
          id: 'Panduan 3 pertanyaan dibuka karena belum ada konteks bab lain. Isi kata kunci singkat untuk membuat draf.',
        }),
        4200
      );
      return;
    }

    setErrorsBySection(prev => ({ ...prev, [targetSection.key]: null }));
    setRefiningBySection(prev => ({ ...prev, [targetSection.key]: true }));

    try {
      const { text } = await generateSectionDraftWithAi({
        chapterId: currentChapter,
        sectionKey: targetSection.key,
        sectionTitle: targetSection.title,
        quickAnswers,
        formInputs,
        plan,
        lockedChapters,
        language,
      });

      setPreviousValuesBySection(prev => ({ ...prev, [targetSection.key]: secValue }));
      onInputChange(currentChapter, targetSection.key, markdownOrTextToHtml(text));
      setQuickGuideOpenBySection(prev => ({ ...prev, [targetSection.key]: false }));
      setSectionNotification(
        targetSection.key,
        pick({
          ko: 'AI가 프로젝트 맥락과 가이드를 바탕으로 섹션 초안을 제안했습니다. 자유롭게 수정해 확정하세요.',
          en: 'AI proposed a starter draft based on your project context. Edit freely to finalize.',
          ja: 'AIがプロジェクト文脈をもとにセクション下書きを提案しました。自由に編集してください。',
          id: 'AI menyusun draf awal berdasarkan konteks proyek Anda. Silakan sesuaikan.',
        })
      );
    } catch (err: any) {
      setSectionError(
        targetSection.key,
        err?.message ||
          pick({
            ko: 'AI 초안 생성 중 오류가 발생했습니다. 환경 설정의 API 연결 상태를 확인해 주세요.',
            en: 'Failed to generate AI draft. Check API settings in Preferences.',
            ja: 'AI下書き生成中にエラーが発生しました。設定のAPI接続をご確認ください。',
            id: 'Gagal membuat draf AI. Periksa pengaturan API di Preferensi.',
          })
      );
    } finally {
      setRefiningBySection(prev => ({ ...prev, [targetSection.key]: false }));
    }
  };

  const handleInlineRefine = async (targetSection: SectionDef) => {
    if (isChapterLocked) return;
    const secKey = `${currentChapter}_${targetSection.key}`;
    const secValue = formInputs[secKey]?.userRawInput || '';
    const secAttachments = normalizeAttachments(formInputs[secKey]?.attachments);
    const rawPlain = stripHtmlToPlainText(secValue);
    const hasAttachments = secAttachments.length > 0;

    if (!rawPlain && !hasAttachments) {
      await handleGenerateEmptyDraft(targetSection);
      return;
    }

    const aiSettings = getAISettings();
    if (aiSettings.provider === 'webllm') {
      setSectionError(
        targetSection.key,
        pick({
          ko: '현재 환경 설정에서 WebLLM이 선택되어 있습니다. 브라우저 내장 런타임이 연결되지 않아 환경 설정에서 Gemini 또는 Ollama를 선택해 주세요.',
          en: 'WebLLM is currently selected in Preferences. Please select Gemini or Ollama in Preferences to run AI refinement.',
          ja: '環境設定でWebLLMが選択されています。環境設定からGeminiまたはOllamaを選択してください。',
          id: 'WebLLM saat ini dipilih di Preferensi. Silakan pilih Gemini atau Ollama di Preferensi.',
        })
      );
      return;
    }

    const chapterContext = buildChapterAIContext(
      currentChapter,
      targetSection.key,
      formInputs,
      plan.metadata?.projectName,
      lockedChapters,
      plan
    );
    const systemInstruction = buildSectionRefinementSystemInstruction({
      chapterId: currentChapter,
      sectionKey: targetSection.key,
      sectionTitle: targetSection.title,
      language,
    });

    const userPrompt = [
      `Refine Chapter 0${currentChapter} section "${targetSection.title}" into an implementation-ready technical specification.`,
      'Synthesize the Narrative Specification, Attached Reference Documents, Application Form & Platform Spec, Cross-Chapter Context, and all Domain Rules below.',
      '',
      chapterContext,
    ].join('\n');

    setErrorsBySection(prev => ({ ...prev, [targetSection.key]: null }));
    setRefiningBySection(prev => ({ ...prev, [targetSection.key]: true }));

    try {
      let aiText = '';

      if (aiSettings.provider === 'gemini') {
        const pdfParts = secAttachments
          .filter(att => att.base64Pdf && (!att.extractedText || att.extractedText.trim().length < 200))
          .slice(0, 3)
          .map(att => ({
            inlineData: {
              mimeType: 'application/pdf',
              data: att.base64Pdf as string,
            },
          }));

        const contentsPayload =
          pdfParts.length > 0
            ? { parts: [...pdfParts, { text: userPrompt }] }
            : userPrompt;

        const modelName =
          !aiSettings.gemini.model || aiSettings.gemini.model === 'gemini-3.8-flash'
            ? 'gemini-4-hydrogen'
            : aiSettings.gemini.model;

        const res = await fetch('/api/gemini', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: modelName,
            contents: contentsPayload,
            config: {
              systemInstruction,
            },
            apiKey: aiSettings.gemini.apiKey?.trim() || undefined,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            data?.error ||
              pick({
                ko: `AI 정제 요청이 실패했습니다 (HTTP ${res.status}).`,
                en: `AI refinement request failed (HTTP ${res.status}).`,
                ja: `AI精製リクエストが失敗しました (HTTP ${res.status})。`,
                id: `Permintaan penyempurnaan AI gagal (HTTP ${res.status}).`,
              })
          );
        }
        aiText = (data.text || '').trim();
      } else if (aiSettings.provider === 'ollama') {
        const res = await fetch('/api/ollama/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            endpoint: aiSettings.ollama.endpoint,
            model: aiSettings.ollama.model,
            messages: [
              { role: 'system', content: systemInstruction },
              { role: 'user', content: userPrompt },
            ],
            stream: false,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            data?.error ||
              pick({
                ko: `로컬 Ollama 연결이 실패했습니다 (HTTP ${res.status}).`,
                en: `Local Ollama connection failed (HTTP ${res.status}).`,
                ja: `ローカルOllamaへの接続に失敗しました (HTTP ${res.status})。`,
                id: `Koneksi Ollama lokal gagal (HTTP ${res.status}).`,
              })
          );
        }
        aiText = (data.text || '').trim();
      }

      if (!aiText) {
        throw new Error(
          pick({
            ko: 'AI 응답 본문이 비어 있습니다. 입력 내용이나 모델 연결 상태를 확인 후 다시 시도해 주세요.',
            en: 'AI returned an empty response. Please check your input or model connection and retry.',
            ja: 'AIの応答が空でした。入力内容やモデル接続を確認して再試行してください。',
            id: 'AI mengembalikan respons kosong. Periksa input atau koneksi model lalu coba lagi.',
          })
        );
      }

      setPreviousValuesBySection(prev => ({ ...prev, [targetSection.key]: secValue }));
      onInputChange(currentChapter, targetSection.key, markdownOrTextToHtml(aiText));
      setSectionNotification(
        targetSection.key,
        hasAttachments
          ? pick({
              ko: 'AI가 입력 원고·첨부 문서·프로젝트 규격을 통합해 구현 명세로 정제했습니다.',
              en: 'AI refined your draft, attached documents, and project specs into an implementation specification.',
              ja: 'AIが下書き・添付資料・プロジェクト仕様を統合し、実装仕様へと精製しました。',
              id: 'AI menyempurnakan draf, dokumen terlampir, dan spesifikasi proyek menjadi spesifikasi teknis.',
            })
          : pick({
              ko: 'AI가 프로젝트 맥락과 도메인 규칙을 반영해 구현 가능한 기술 명세로 정제했습니다.',
              en: 'AI refined your draft into an implementation-ready technical specification.',
              ja: 'AIがプロジェクト文脈とドメインルールを反映し、実装可能な技術仕様へ精製しました。',
              id: 'AI menyempurnakan draf menjadi spesifikasi teknis yang siap diimplementasikan.',
            })
      );
    } catch (err: any) {
      setSectionError(
        targetSection.key,
        err?.message ||
          pick({
            ko: 'AI 정제 중 오류가 발생했습니다. 환경 설정의 API 연결 상태를 확인해 주세요.',
            en: 'An error occurred during AI refinement. Please verify your API connection in Preferences.',
            ja: 'AI精製中にエラーが発生しました。環境設定でAPI接続状態を確認してください。',
            id: 'Terjadi kesalahan saat penyempurnaan AI. Periksa koneksi API di Preferensi.',
          })
      );
    } finally {
      setRefiningBySection(prev => ({ ...prev, [targetSection.key]: false }));
    }
  };

  // 2. Undo Refine
  const handleUndoRefine = (targetSection: SectionDef) => {
    if (isChapterLocked) return;
    const prevValue = previousValuesBySection[targetSection.key];
    if (prevValue !== undefined && prevValue !== null) {
      onInputChange(currentChapter, targetSection.key, prevValue);
      setPreviousValuesBySection(prev => ({ ...prev, [targetSection.key]: null }));
      setSectionNotification(
        targetSection.key,
        pick({
          ko: '정제 전 원래 원고로 되돌렸습니다.',
          en: 'Reverted to your original draft.',
          ja: '整理前の元のテキストに戻しました。',
          id: 'Dikembalikan ke draf awal sebelum penyempurnaan.',
        }),
        2500
      );
    }
  };

  // Render chapter-specific interactive widgets unified in the single canvas
  const renderChapterInteractiveWidget = () => {
    switch (currentChapter) {
      case 1: {
        return (
          <ApplicationTypeInteractiveWidget
            plan={plan}
            setPlan={setPlan}
            onInputChange={onInputChange}
            largeTextMode={largeTextMode}
            isLocked={isChapterLocked}
          />
        );
      }

      case 2: {
        return (
          <TargetRbacInteractiveWidget
            plan={plan}
            setPlan={setPlan}
            formInputs={formInputs}
            onInputChange={onInputChange}
            largeTextMode={largeTextMode}
            isLocked={isChapterLocked}
          />
        );
      }

      case 3: {
        return (
          <FeatureMappingInteractiveWidget
            plan={plan}
            setPlan={setPlan}
            formInputs={formInputs}
            onInputChange={onInputChange}
            largeTextMode={largeTextMode}
            isLocked={isChapterLocked}
          />
        );
      }

      case 4: {
        // Chapter 4: Dedicated Visual Schema Bridge (Translates domain terms to Spreadsheet & TypeScript Schema)
        return (
          <VisualSchemaBridgeWidget
            rawInput={formInputs['4_data_columns']?.userRawInput || ''}
            plan={plan}
            setPlan={setPlan}
            onInputChange={onInputChange}
            largeTextMode={largeTextMode}
            isLocked={isChapterLocked}
          />
        );
      }

      case 5: {
        return (
          <DesignSystemInteractiveWidget
            plan={plan}
            setPlan={setPlan}
            onInputChange={onInputChange}
            largeTextMode={largeTextMode}
            isLocked={isChapterLocked}
          />
        );
      }

      case 6: {
        return (
          <div className="space-y-12">
            <NavigationArchitectureInteractiveWidget
              plan={plan}
              setPlan={setPlan}
              onInputChange={onInputChange}
              largeTextMode={largeTextMode}
              isLocked={isChapterLocked}
            />
            <ScreenLayoutDesignerWidget
              plan={plan}
              setPlan={setPlan}
              formInputs={formInputs}
              largeTextMode={largeTextMode}
              isLocked={isChapterLocked}
            />
          </div>
        );
      }

      case 7: {
        return (
          <ArchitectureDecisionWidget
            plan={plan}
            setPlan={setPlan}
            formInputs={formInputs}
            onInputChange={onInputChange}
            largeTextMode={largeTextMode}
            isLocked={isChapterLocked}
          />
        );
      }

      case 8: {
        return (
          <RoadmapInteractiveWidget
            plan={plan}
            setPlan={setPlan}
            formInputs={formInputs}
            onInputChange={onInputChange}
            largeTextMode={largeTextMode}
            isLocked={isChapterLocked}
          />
        );
      }

      default:
        return null;
    }
  };

  // Chapter 9 is the dedicated Master Artifacts & Vibe Coding Hub
  if (currentChapter === 9) {
    return (
      <section 
        ref={scrollContainerRef}
        className="flex-1 min-w-0 w-full h-full flex flex-col bg-[var(--theme-canvas)] overflow-y-auto selection:bg-[var(--theme-ink-strong)] selection:text-[var(--theme-canvas)]"
        aria-label={pick({ ko: '산출물 사출 허브', en: 'Artifact Dispatch Hub', ja: '成果物出力ハブ', id: 'Hub Ekspor Artefak' })}
      >
        <div className="flex-1 w-full mx-auto px-6 sm:px-12 lg:px-14 pt-12 sm:pt-14 pb-24 flex flex-col max-w-4xl">
          {guestModeNoticeBanner && <div className="mb-8">{guestModeNoticeBanner}</div>}
          <PromptExtractionHub
            formInputs={formInputs}
            onBack={() => onNavigateSection('prev')}
            onSave={() => {}}
            largeTextMode={largeTextMode}
            lockedChapters={lockedChapters}
            updatedChapters={updatedChapters}
            cachedPrototypeHtml={cachedPrototypeHtml}
            onSelectChapter={onSelectChapter}
            onSelectSection={onSelectSection}
            onBusinessRulesChange={onBusinessRulesChange}
          />
        </div>
      </section>
    );
  }

  const chapterWidget = renderChapterInteractiveWidget();

  // Chapters 1 to 8: Unified Single-Page Chapter Writing Canvas
  return (
    <section 
      ref={scrollContainerRef}
      className="flex-1 min-w-0 w-full h-full flex flex-col bg-[var(--theme-canvas)] overflow-y-auto selection:bg-[var(--theme-ink-strong)] selection:text-[var(--theme-canvas)]"
      aria-label={pick({ ko: '집필 캔버스', en: 'Writing Canvas', ja: '執筆キャンバス', id: 'Kanvas Penulisan' })}
    >
      <div className="flex-1 w-full mx-auto px-6 sm:px-12 lg:px-14 pt-12 sm:pt-14 pb-24 flex flex-col space-y-14 sm:space-y-16 max-w-4xl">
        {guestModeNoticeBanner}
        {/* Top Category Eyebrow Rule + Chapter Header */}
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-4">
            <span className="text-[15px] sm:text-[16px] font-bold uppercase tracking-[0.16em] text-[var(--theme-ink-secondary)] tabular-nums">
              CHAPTER 0{chapter.id} · {chapter.engTitle}
            </span>

            <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
              {currentChapter === 1 && onOpenAiArchitect && !isChapterLocked && (
                <Tooltip
                  content={pick({
                    ko: 'AI 아키텍트 인터뷰',
                    en: 'AI Architect Wizard',
                    ja: 'AIアーキテクト面接',
                    id: 'Wizard Arsitek AI',
                  })}
                  position="bottom"
                >
                  <button
                    type="button"
                    onClick={onOpenAiArchitect}
                    aria-label={pick({
                      ko: 'AI 아키텍트 인터뷰',
                      en: 'AI Architect Wizard',
                      ja: 'AIアーキテクト面接',
                      id: 'Wizard Arsitek AI',
                    })}
                    className="inline-flex items-center justify-center p-2.5 rounded-none transition-colors cursor-pointer shrink-0 border border-[var(--theme-ink-strong)] bg-[var(--theme-btn-bg)] text-[var(--theme-btn-text)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)]"
                  >
                    <Sparkles size={16} />
                  </button>
                </Tooltip>
              )}

              {isChapterLocked && (
                <span className="inline-flex items-center gap-1.5 text-[15px] font-bold text-[var(--theme-danger)] whitespace-nowrap">
                  <Lock size={14} className="shrink-0" />
                  <span>{pick({ ko: '잠금 보호 중', en: 'Locked', ja: 'ロック保護中', id: 'Terkunci' })}</span>
                </span>
              )}

              {onToggleChapterLock && (
                <Tooltip
                  content={
                    isChapterLocked
                      ? pick({ ko: 'Unlock · 챕터 잠금 해제 (편집 허용)', en: 'Unlock chapter to allow editing', ja: 'チャプターロック解除（編集許可）', id: 'Buka kunci bab untuk mengedit' })
                      : pick({ ko: 'Lock Spec · 챕터 사양 잠금 (AI context drift 방지)', en: 'Lock chapter spec to prevent AI drift', ja: 'チャプター仕様をロック（AIドリフト防止）', id: 'Kunci spesifikasi bab untuk mencegah pergeseran AI' })
                  }
                  position="bottom"
                >
                  <button
                    type="button"
                    onClick={() => onToggleChapterLock(currentChapter)}
                    className={`inline-flex items-center justify-center p-2.5 rounded-none transition-colors cursor-pointer shrink-0 border ${
                      isChapterLocked
                        ? 'border-[var(--theme-ink-strong)] bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] hover:bg-[var(--theme-hover-bg)] hover:border-[var(--theme-hover-bg)]'
                        : 'border-[var(--theme-border-hairline)] bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] hover:border-[var(--theme-ink-strong)] hover:bg-[var(--theme-stage)]'
                    }`}
                    aria-label={isChapterLocked ? 'Unlock Chapter Spec' : 'Lock Chapter Spec'}
                  >
                    {isChapterLocked ? <Unlock size={16} /> : <Lock size={16} />}
                  </button>
                </Tooltip>
              )}
            </div>
          </div>

          <header className="border-t-2 border-t-[var(--theme-ink-strong)] border-b border-b-[var(--theme-border-hairline)] pt-8 pb-8 sm:pt-10 sm:pb-10 space-y-3">
            <h1
              className={`font-extrabold text-[var(--theme-ink-strong)] tracking-[-0.03em] leading-tight ${
                largeTextMode ? 'text-3xl sm:text-5xl' : 'text-2xl sm:text-4xl'
              }`}
              style={{ textWrap: 'balance' }}
            >
              {chapter.title}
            </h1>
            {chapter.description && (
              <p className={`text-[var(--theme-ink-secondary)] leading-relaxed ${largeTextMode ? 'text-[18px]' : 'text-[16px]'}`}>
                <InlineGlossaryText text={chapter.description} />
              </p>
            )}
            <ChapterGlossaryBar chapterId={chapter.id} />
          </header>
        </div>

        {/* All Sections of this Chapter Rendered Sequentially on One Page */}
        <div className="flex flex-col space-y-16">
          {chapter.sections.map((sec, secIdx) => {
            const secKey = `${currentChapter}_${sec.key}`;
            const secValue = formInputs[secKey]?.userRawInput || '';
            const secAttachments = normalizeAttachments(formInputs[secKey]?.attachments);
            const isSecEmpty = !stripHtmlToPlainText(secValue) && secAttachments.length === 0;
            const isSecRefining = Boolean(refiningBySection[sec.key]);
            const isQuickGuideOpen = Boolean(quickGuideOpenBySection[sec.key]);
            const quickQuestions = getSectionQuickGuideQuestions(currentChapter, sec.key, language);
            const secQuickAnswers = quickAnswersBySection[sec.key] || {};
            const prevSecValue = previousValuesBySection[sec.key] ?? null;
            const secNotification = notificationsBySection[sec.key] ?? null;
            const secError = errorsBySection[sec.key] ?? null;

            return (
              <div
                key={secKey}
                id={`spec-section-${chapter.id}-${sec.key}`}
                className={`scroll-mt-8 space-y-10 ${
                  secIdx > 0 ? 'pt-14 border-t-2 border-t-[var(--theme-ink-strong)]' : ''
                }`}
              >
                {/* Section Writing Area */}
                <div
                  id={chapter.id === 1 && secIdx === 0 ? 'vision-context-section' : undefined}
                  className="space-y-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[var(--theme-ink-strong)]">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex items-baseline gap-3.5">
                        <span className="text-[16px] sm:text-[18px] font-extrabold tabular-nums text-[var(--theme-ink-secondary)] tracking-[0.08em] shrink-0">
                          0{secIdx + 1}
                        </span>
                        <h2
                          className={`font-extrabold text-[var(--theme-ink-strong)] tracking-[-0.02em] leading-snug ${
                            largeTextMode ? 'text-[26px] sm:text-[30px]' : 'text-[22px] sm:text-[26px]'
                          }`}
                        >
                          {sec.title}
                        </h2>
                      </div>
                      {sec.question && (
                        <p className={`text-[var(--theme-ink-secondary)] pl-9 ${largeTextMode ? 'text-[17px]' : 'text-[15px]'}`}>
                          <InlineGlossaryText text={sec.question} />
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      {isSecEmpty && !isChapterLocked && (
                        <Tooltip
                          content={pick({
                            ko: '3문항 가이드',
                            en: '3-Step Guide',
                            ja: '3問ガイド',
                            id: 'Panduan 3 Pertanyaan',
                          })}
                          position="top"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setQuickGuideOpenBySection(prev => ({
                                ...prev,
                                [sec.key]: !prev[sec.key],
                              }))
                            }
                            aria-label={pick({
                              ko: '3문항 가이드',
                              en: '3-Step Guide',
                              ja: '3問ガイド',
                              id: 'Panduan 3 Pertanyaan',
                            })}
                            className={`inline-flex items-center justify-center p-2.5 rounded-none transition-colors border cursor-pointer ${
                              isQuickGuideOpen
                                ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border-[var(--theme-ink-strong)]'
                                : 'bg-[var(--theme-stage)] text-[var(--theme-ink-primary)] border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)]'
                            }`}
                          >
                            <MessageSquarePlus size={16} />
                          </button>
                        </Tooltip>
                      )}

                      <Tooltip
                        content={
                          isChapterLocked
                            ? pick({ ko: '잠금 상태에서는 AI가 비활성화됩니다', en: 'AI is disabled while locked', ja: 'ロック中はAIが無効です', id: 'AI dinonaktifkan saat terkunci' })
                            : isSecEmpty
                            ? pick({ ko: 'AI 초안 제안 · 다른 챕터 맥락으로 빈 섹션 초안 생성', en: 'AI Draft · Generate starter draft from cross-chapter context', ja: 'AI下書き提案 · 他章の文脈から下書きを提案', id: 'Draf AI · Buat draf awal dari konteks bab lain' })
                            : pick({ ko: 'AI 정제 · 에디터 원고와 첨부 문서를 구현 명세로 정제', en: 'AI Refine · Refine draft and attached docs into structured spec', ja: 'AI精製 · テキストと添付資料を技術仕様書に精製', id: 'Sempurnakan AI · Ubah draf dan dokumen menjadi spesifikasi' })
                        }
                        position="top"
                      >
                        <button
                          type="button"
                          onClick={() => handleInlineRefine(sec)}
                          disabled={isSecRefining || isChapterLocked}
                          aria-label={
                            isSecEmpty
                              ? pick({ ko: 'AI 초안 제안', en: 'AI Draft', ja: 'AI下書き提案', id: 'Draf AI' })
                              : pick({ ko: 'AI 정제', en: 'AI Refine', ja: 'AI精製', id: 'Sempurnakan AI' })
                          }
                          className={`inline-flex items-center justify-center p-2.5 rounded-none transition-colors border ${
                            isChapterLocked
                              ? 'text-[var(--theme-ink-muted)] border-[var(--theme-border-hairline)] cursor-not-allowed'
                              : 'text-[var(--theme-ink-primary)] border-[var(--theme-ink-strong)] bg-[var(--theme-canvas)] hover:bg-[var(--theme-active-bg)] hover:text-[var(--theme-active-text)] disabled:opacity-50 cursor-pointer'
                          }`}
                        >
                          {isSecRefining ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                        </button>
                      </Tooltip>

                      {prevSecValue !== null && !isChapterLocked && (
                        <Tooltip
                          content={pick({ ko: '되돌리기 · 이전 원고로 되돌리기', en: 'Undo · Revert to previous draft', ja: '元に戻す · 元の下書きに戻す', id: 'Urungkan · Kembalikan ke draf sebelumnya' })}
                          position="top"
                        >
                          <button
                            type="button"
                            onClick={() => handleUndoRefine(sec)}
                            aria-label={pick({ ko: '되돌리기', en: 'Undo', ja: '元に戻す', id: 'Urungkan' })}
                            className="inline-flex items-center justify-center p-2.5 rounded-none border border-[var(--theme-border-hairline)] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:border-[var(--theme-ink-strong)] hover:bg-[var(--theme-stage)] transition-colors cursor-pointer"
                          >
                            <Undo2 size={16} />
                          </button>
                        </Tooltip>
                      )}
                    </div>
                  </div>

                  {isSecEmpty && isQuickGuideOpen && !isChapterLocked && (
                    <div className="p-5 bg-[var(--theme-stage)] border border-[var(--theme-ink-strong)] rounded-none space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[15px] font-extrabold text-[var(--theme-ink-strong)]">
                          {pick({
                            ko: '빈칸 채우기 3문항 퀵 가이드 (아는 만큼만 적고 AI 초안 생성)',
                            en: '3-Question Quick Guide (answer briefly to draft this section)',
                            ja: '3問クイックガイド（分かる範囲で記入しAI下書きを作成）',
                            id: 'Panduan Cepat 3 Pertanyaan (jawab singkat untuk membuat draf)',
                          })}
                        </span>
                        <Tooltip content={pick({ ko: '닫기', en: 'Close', ja: '閉じる', id: 'Tutup' })} position="left">
                          <button
                            type="button"
                            onClick={() => setQuickGuideOpenBySection(prev => ({ ...prev, [sec.key]: false }))}
                            className="p-1.5 text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] cursor-pointer"
                            aria-label="Close quick guide"
                          >
                            <X size={16} />
                          </button>
                        </Tooltip>
                      </div>

                      <div className="space-y-3">
                        {quickQuestions.map((qq) => (
                          <div key={qq.id} className="space-y-1">
                            <label className="block text-[14px] font-bold text-[var(--theme-ink-primary)]">
                              {qq.label}
                            </label>
                            <input
                              type="text"
                              value={secQuickAnswers[qq.id] || ''}
                              onChange={(e) =>
                                setQuickAnswersBySection(prev => ({
                                  ...prev,
                                  [sec.key]: {
                                    ...(prev[sec.key] || {}),
                                    [qq.id]: e.target.value,
                                  },
                                }))
                              }
                              placeholder={qq.placeholder}
                              className="w-full px-3.5 py-2.5 text-[15px] bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] focus:border-[var(--theme-ink-strong)] text-[var(--theme-ink-primary)] placeholder-[var(--theme-ink-muted)] outline-none rounded-none"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="flex justify-end">
                        <Tooltip
                          content={
                            isSecRefining
                              ? pick({ ko: 'AI 초안 생성 중...', en: 'Generating...', ja: '生成中...', id: 'Menyusun...' })
                              : pick({ ko: '답변으로 초안 생성하기', en: 'Generate Draft from Answers', ja: '回答から下書きを生成', id: 'Buat Draf dari Jawaban' })
                          }
                          position="left"
                        >
                          <button
                            type="button"
                            disabled={isSecRefining}
                            onClick={() =>
                              handleGenerateEmptyDraft(
                                sec,
                                quickQuestions.map((qq) => ({
                                  label: qq.label,
                                  answer: secQuickAnswers[qq.id] || '',
                                }))
                              )
                            }
                            aria-label={pick({ ko: '답변으로 초안 생성하기', en: 'Generate Draft from Answers', ja: '回答から下書きを生成', id: 'Buat Draf dari Jawaban' })}
                            className="p-2.5 bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] text-[var(--theme-btn-text)] hover:text-[var(--theme-hover-text)] disabled:opacity-50 inline-flex items-center justify-center transition-colors cursor-pointer"
                          >
                            {isSecRefining ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                          </button>
                        </Tooltip>
                      </div>
                    </div>
                  )}

                  {secNotification && (
                    <div className="px-5 py-3.5 rounded-none bg-[var(--theme-stage)] border border-[var(--theme-ink-strong)] text-[var(--theme-ink-strong)] text-[16px] font-bold flex items-center gap-2.5">
                      <Check size={17} className="stroke-[2.5] shrink-0" />
                      <span>{secNotification}</span>
                    </div>
                  )}

                  {secError && (
                    <div className="px-5 py-3.5 rounded-none bg-[var(--theme-danger-bg)] border border-[var(--theme-danger)] text-[var(--theme-danger)] text-[15px] font-bold flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AlertTriangle size={17} className="shrink-0" />
                        <span className="leading-snug">{secError}</span>
                      </div>
                      <Tooltip content={pick({ ko: '오류 닫기', en: 'Dismiss error', ja: 'エラーを閉じる', id: 'Tutup pesan galat' })} position="left">
                        <button
                          type="button"
                          onClick={() => setErrorsBySection(prev => ({ ...prev, [sec.key]: null }))}
                          className="p-1.5 text-[var(--theme-danger)] hover:opacity-75 cursor-pointer shrink-0"
                          aria-label={pick({ ko: '오류 닫기', en: 'Dismiss error', ja: 'エラーを閉じる', id: 'Tutup pesan galat' })}
                        >
                          <X size={16} />
                        </button>
                      </Tooltip>
                    </div>
                  )}

                  <div
                    className={`relative flex flex-col transition-colors duration-200 ${
                      isChapterLocked
                        ? 'bg-[var(--theme-stage)] rounded-none px-6 py-5 border border-[var(--theme-border-hairline)]'
                        : 'bg-[var(--theme-canvas)]'
                    }`}
                  >
                    <TiptapThinkingCanvas
                      key={`${chapter.id}_${sec.key}`}
                      value={secValue}
                      onChange={(newText) => onInputChange(currentChapter, sec.key, newText)}
                      placeholder={sec.placeholder}
                      largeTextMode={largeTextMode}
                      readOnly={isChapterLocked}
                      attachments={secAttachments}
                      onAttachmentsChange={(nextAttachments) =>
                        onAttachmentsChange?.(currentChapter, sec.key, nextAttachments)
                      }
                    />
                  </div>

                  {currentChapter === 1 && sec.key === 'benchmark_reference' && (
                    <div className="pt-2 pb-2">
                      <BenchmarkAnalyzerWidget
                        plan={plan}
                        setPlan={setPlan}
                        formInputs={formInputs}
                        onInputChange={onInputChange}
                        largeTextMode={largeTextMode}
                        isLocked={isChapterLocked}
                      />
                    </div>
                  )}

                  {currentChapter === 4 && sec.key === 'business_rules' && (
                    <div className="pt-4">
                      <DomainRulesSection
                        rules={normalizeBusinessRules(formInputs[secKey]?.businessRules)}
                        onChange={(nextRules) => onBusinessRulesChange?.(currentChapter, sec.key, nextRules)}
                        largeTextMode={largeTextMode}
                        isParentLocked={isChapterLocked}
                      />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Unified Chapter Interactive Widget Section (Chapters 1-8) */}
        {chapterWidget && (
          <div
            aria-disabled={isChapterLocked}
            className="pt-12 border-t-2 border-t-[var(--theme-ink-strong)]"
          >
            {chapterWidget}
          </div>
        )}

        {/* Bottom Editorial Pagination (Chapter-to-Chapter) */}
        <div className="pt-10 border-t-2 border-t-[var(--theme-ink-strong)] flex items-center justify-between gap-4 flex-nowrap">
          <Tooltip content={pick({ ko: '이전 챕터', en: 'Previous Chapter', ja: '前の章', id: 'Bab Sebelumnya' })} position="top" disabled={isFirstChapter}>
            <button
              onClick={() => onNavigateSection('prev')}
              disabled={isFirstChapter}
              type="button"
              aria-label={pick({ ko: '이전 챕터', en: 'Previous Chapter', ja: '前の章', id: 'Bab Sebelumnya' })}
              className={`flex items-center justify-center rounded-none p-3 transition-colors border ${
                isFirstChapter
                  ? 'opacity-30 cursor-not-allowed text-[var(--theme-ink-muted)] border-[var(--theme-border-hairline)]'
                  : 'text-[var(--theme-ink-primary)] border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] hover:border-[var(--theme-hover-bg)] cursor-pointer'
              }`}
            >
              <ArrowLeft size={18} />
            </button>
          </Tooltip>

          <div className="hidden sm:flex items-center gap-2.5 text-[16px] font-bold tabular-nums tracking-[0.12em] uppercase text-[var(--theme-ink-secondary)]">
            <span>0{chapter.id} / 0{chapters.length}</span>
          </div>

          <Tooltip
            content={
              isNextReleaseHub
                ? pick({ ko: '배포 허브로 이동', en: 'Release Hub', ja: 'デプロイハブ', id: 'Hub Rilis' })
                : pick({ ko: '다음 챕터', en: 'Next Chapter', ja: '次の章', id: 'Bab Berikutnya' })
            }
            position="top"
          >
            <button
              onClick={() => onNavigateSection('next')}
              type="button"
              aria-label={
                isNextReleaseHub
                  ? pick({ ko: '배포 허브', en: 'Release Hub', ja: 'デプロイハブ', id: 'Hub Rilis' })
                  : pick({ ko: '다음 챕터', en: 'Next Chapter', ja: '次の章', id: 'Bab Berikutnya' })
              }
              className="flex items-center justify-center rounded-none p-3 bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] text-[var(--theme-btn-text)] transition-colors cursor-pointer"
            >
              {isNextReleaseHub ? <Rocket size={18} /> : <ArrowRight size={18} />}
            </button>
          </Tooltip>
        </div>
      </div>
    </section>
  );
};

