import React, { useState, useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronRight, ChevronLeft, X, SkipForward, Check } from 'lucide-react';
import { useTutorial } from '../../contexts/TutorialContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useStudioHeader } from '../../contexts/StudioHeaderContext';
import { Tooltip } from './Tooltip';

export const OnboardingTutorial: React.FC = () => {
  const { isActive, currentStepIndex, steps, nextStep, prevStep, stopTutorial } = useTutorial();
  const { t, pick } = useLanguage();
  const { currentChapter, onSelectChapter, currentUser } = useStudioHeader();
  const navigate = useNavigate();
  const location = useLocation();
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const currentStep = steps[currentStepIndex];

  // Auto-sync route & active chapter so every spotlight target actually exists in DOM
  useEffect(() => {
    if (!isActive || !currentStep) return;
    if (!currentUser) {
      stopTutorial();
      return;
    }

    if (currentStep.route && location.pathname !== currentStep.route) {
      navigate(currentStep.route);
    }
    if (typeof currentStep.chapterId === 'number' && currentChapter !== currentStep.chapterId) {
      onSelectChapter(currentStep.chapterId);
    }
  }, [isActive, currentStep, currentUser, location.pathname, currentChapter, navigate, onSelectChapter, stopTutorial]);

  // Escape key closes the onboarding tour
  useEffect(() => {
    if (!isActive) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopTutorial();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isActive, stopTutorial]);

  // Scroll target into view when step changes
  useEffect(() => {
    if (!isActive || !currentStep?.targetId || currentStep.position === 'center') return;
    const timer = window.setTimeout(() => {
      const el = document.getElementById(currentStep.targetId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [isActive, currentStepIndex, currentStep]);

  const measureTarget = useCallback(() => {
    if (!isActive || !currentStep?.targetId) {
      setTargetRect(null);
      return;
    }
    const element = document.getElementById(currentStep.targetId);
    if (element) {
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setTargetRect(rect);
        return;
      }
    }
    setTargetRect(null);
  }, [isActive, currentStep]);

  useEffect(() => {
    if (!isActive) {
      setTargetRect(null);
      return;
    }

    measureTarget();
    window.addEventListener('resize', measureTarget);
    // Use capture=true so scrolling inside WritingCanvas or SpecPreviewPanel panes updates the spotlight
    window.addEventListener('scroll', measureTarget, true);
    const interval = window.setInterval(measureTarget, 250);

    return () => {
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
      window.clearInterval(interval);
    };
  }, [isActive, measureTarget]);

  if (!isActive || !currentStep) return null;

  const getTooltipStyle = (): React.CSSProperties => {
    const tooltipWidth = Math.min(380, window.innerWidth - 32);
    const estHeight = 250;
    const pad = 16;

    if (currentStep.position === 'center' || !targetRect) {
      return {
        position: 'fixed',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        width: `${tooltipWidth}px`,
        zIndex: 10002,
      };
    }

    const gap = 16;
    let top = window.innerHeight / 2 - estHeight / 2;
    let left = window.innerWidth / 2 - tooltipWidth / 2;

    switch (currentStep.position) {
      case 'bottom': {
        const belowTop = targetRect.bottom + gap;
        if (belowTop + estHeight <= window.innerHeight - pad) {
          top = belowTop;
        } else {
          top = Math.max(pad, targetRect.top - estHeight - gap);
        }
        left = targetRect.left + targetRect.width / 2 - tooltipWidth / 2;
        break;
      }
      case 'top': {
        const aboveTop = targetRect.top - estHeight - gap;
        if (aboveTop >= pad) {
          top = aboveTop;
        } else {
          top = Math.min(window.innerHeight - estHeight - pad, targetRect.bottom + gap);
        }
        left = targetRect.left + targetRect.width / 2 - tooltipWidth / 2;
        break;
      }
      case 'left': {
        const leftPos = targetRect.left - tooltipWidth - gap;
        if (leftPos >= pad) {
          left = leftPos;
          top = targetRect.top + targetRect.height / 2 - estHeight / 2;
        } else {
          left = targetRect.left + targetRect.width / 2 - tooltipWidth / 2;
          top = Math.max(pad, targetRect.bottom + gap);
        }
        break;
      }
      case 'right': {
        const rightPos = targetRect.right + gap;
        if (rightPos + tooltipWidth <= window.innerWidth - pad) {
          left = rightPos;
          top = targetRect.top + targetRect.height / 2 - estHeight / 2;
        } else {
          left = targetRect.left + targetRect.width / 2 - tooltipWidth / 2;
          top = Math.max(pad, targetRect.bottom + gap);
        }
        break;
      }
    }

    const clampedLeft = Math.max(pad, Math.min(left, window.innerWidth - tooltipWidth - pad));
    const clampedTop = Math.max(pad, Math.min(top, window.innerHeight - estHeight - pad));

    return {
      position: 'fixed',
      top: `${clampedTop}px`,
      left: `${clampedLeft}px`,
      width: `${tooltipWidth}px`,
      zIndex: 10002,
    };
  };

  return (
    <div
      className="fixed inset-0 z-[10000] pointer-events-none"
      role="dialog"
      aria-modal="true"
      aria-label={t(currentStep.titleKey)}
    >
      <AnimatePresence>
        {/* Spotlight Backdrop */}
        <motion.div
          key="tutorial-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 bg-black/45 pointer-events-auto"
          onClick={stopTutorial}
          style={{
            clipPath:
              targetRect && currentStep.position !== 'center'
                ? `polygon(
                    0% 0%, 0% 100%,
                    ${Math.max(0, targetRect.left - 4)}px 100%,
                    ${Math.max(0, targetRect.left - 4)}px ${Math.max(0, targetRect.top - 4)}px,
                    ${Math.min(window.innerWidth, targetRect.right + 4)}px ${Math.max(0, targetRect.top - 4)}px,
                    ${Math.min(window.innerWidth, targetRect.right + 4)}px ${Math.min(window.innerHeight, targetRect.bottom + 4)}px,
                    ${Math.max(0, targetRect.left - 4)}px ${Math.min(window.innerHeight, targetRect.bottom + 4)}px,
                    ${Math.max(0, targetRect.left - 4)}px 100%,
                    100% 100%, 100% 0%
                  )`
                : undefined,
          }}
        />

        {/* Crisp Rectangular Highlight Frame */}
        {targetRect && currentStep.position !== 'center' && (
          <motion.div
            key="tutorial-highlight"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'fixed',
              top: Math.max(0, targetRect.top - 6),
              left: Math.max(0, targetRect.left - 6),
              width: targetRect.width + 12,
              height: targetRect.height + 12,
              border: '2px solid var(--theme-ink-strong)',
              zIndex: 10001,
              pointerEvents: 'none',
            }}
            transition={{ duration: 0.18 }}
          />
        )}

        {/* Editorial Guide Card */}
        <motion.div
          key={`tutorial-tooltip-${currentStepIndex}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.16 }}
          className="pointer-events-auto"
          style={getTooltipStyle()}
        >
          <div className="bg-[var(--theme-elevated)] rounded-none p-6 shadow-2xl border-2 border-[var(--theme-ink-strong)] text-[var(--theme-ink-primary)] font-sans">
            <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-[var(--theme-border-hairline)]">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--theme-ink-secondary)]">
                <span className="font-mono tabular-nums text-[var(--theme-ink-strong)]">
                  0{currentStepIndex + 1} / 0{steps.length}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {pick({
                    ko: '스튜디오 사용 가이드',
                    en: 'Studio Guide',
                    ja: 'スタジオガイド',
                    id: 'Panduan Studio',
                  })}
                </span>
              </div>
              <Tooltip content={t('skip_tutorial')} position="bottom">
                <button
                  type="button"
                  onClick={stopTutorial}
                  className="p-1.5 text-[var(--theme-ink-muted)] hover:text-[var(--theme-ink-strong)] transition-colors cursor-pointer"
                  aria-label={t('skip_tutorial')}
                >
                  <X size={16} />
                </button>
              </Tooltip>
            </div>

            <h3 className="text-[18px] font-extrabold text-[var(--theme-ink-strong)] tracking-tight leading-snug mb-2">
              {t(currentStep.titleKey)}
            </h3>
            <p className="text-[14px] text-[var(--theme-ink-secondary)] leading-[1.65] mb-6">
              {t(currentStep.descriptionKey)}
            </p>

            <div className="flex items-center justify-between gap-3 pt-4 border-t border-[var(--theme-border-hairline)]">
              <Tooltip content={t('skip_tutorial')} position="top">
                <button
                  type="button"
                  onClick={stopTutorial}
                  aria-label={t('skip_tutorial')}
                  className="p-2 border border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)] text-[var(--theme-ink-muted)] hover:text-[var(--theme-ink-strong)] transition-colors cursor-pointer"
                >
                  <SkipForward size={14} />
                </button>
              </Tooltip>

              <div className="flex items-center gap-2 shrink-0">
                {currentStepIndex > 0 && (
                  <Tooltip content={pick({ ko: '이전 단계', en: 'Prev', ja: '前へ', id: 'Sebelumnya' })} position="top">
                    <button
                      type="button"
                      onClick={prevStep}
                      aria-label={pick({ ko: '이전 단계', en: 'Prev', ja: '前へ', id: 'Sebelumnya' })}
                      className="inline-flex items-center justify-center p-2 rounded-none border border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)] text-[var(--theme-ink-primary)] transition-colors cursor-pointer"
                    >
                      <ChevronLeft size={15} />
                    </button>
                  </Tooltip>
                )}
                <Tooltip
                  content={
                    currentStepIndex === steps.length - 1
                      ? t('start_exploring')
                      : pick({ ko: '다음 단계', en: 'Next', ja: '次へ', id: 'Berikutnya' })
                  }
                  position="top"
                >
                  <button
                    type="button"
                    onClick={nextStep}
                    aria-label={
                      currentStepIndex === steps.length - 1
                        ? t('start_exploring')
                        : pick({ ko: '다음 단계', en: 'Next', ja: '次へ', id: 'Berikutnya' })
                    }
                    className="inline-flex items-center justify-center bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] p-2.5 rounded-none text-[var(--theme-btn-text)] transition-colors cursor-pointer"
                  >
                    {currentStepIndex === steps.length - 1 ? <Check size={15} /> : <ChevronRight size={15} />}
                  </button>
                </Tooltip>
              </div>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
