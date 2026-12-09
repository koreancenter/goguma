import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, X } from 'lucide-react';
import {
  TECH_GLOSSARY,
  TechGlossaryId,
  CHAPTER_GLOSSARY_IDS,
  tokenizeGlossaryTerms,
} from '../../lib/techGlossary';
import { useLanguage } from '../../contexts/LanguageContext';
import { Tooltip } from './Tooltip';

interface TermBadgeProps {
  termId: TechGlossaryId;
  label?: string;
  compact?: boolean;
}

export const TermBadge: React.FC<TermBadgeProps> = ({
  termId,
  label,
  compact = false,
}) => {
  const { language, pick } = useLanguage();
  const entry = TECH_GLOSSARY[termId];
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placeAbove: boolean }>({
    top: 0,
    left: 0,
    placeAbove: false,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popoverWidth = Math.min(360, window.innerWidth - 24);
    const spaceBelow = window.innerHeight - rect.bottom;
    const placeAbove = spaceBelow < 290 && rect.top > 290;

    let left = rect.left;
    if (left + popoverWidth > window.innerWidth - 12) {
      left = window.innerWidth - popoverWidth - 12;
    }
    if (left < 12) left = 12;

    const top = placeAbove ? Math.max(12, rect.top - 8) : Math.min(window.innerHeight - 12, rect.bottom + 8);
    setCoords({ top, left, placeAbove });
  };

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        popoverRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    const handleReposition = () => updatePosition();

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [isOpen]);

  if (!entry) return null;

  const localized = entry.copy[language] || entry.copy.en;
  const displayLabel = label ?? entry.term;

  return (
    <>
      <span
        className={`inline-flex items-center gap-1 align-baseline font-medium whitespace-nowrap shrink-0 ${
          compact
            ? 'text-[var(--theme-ink-strong)] underline decoration-dotted underline-offset-4'
            : 'px-2 py-0.5 text-[12px] border border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] text-[var(--theme-ink-strong)] rounded-[2px]'
        }`}
      >
        {displayLabel && <span>{displayLabel}</span>}
        <Tooltip content={`${entry.term} — ${localized.title}`} position="top">
          <button
            ref={triggerRef}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsOpen((prev) => !prev);
            }}
            aria-expanded={isOpen}
            aria-label={`${entry.term} — ${localized.title}`}
            className="inline-flex items-center justify-center p-0.5 rounded-[2px] text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]"
          >
            <HelpCircle size={compact ? 13 : 12} className="shrink-0" />
          </button>
        </Tooltip>
      </span>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={entry.term}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              transform: coords.placeAbove ? 'translateY(-100%)' : 'none',
              width: 'min(360px, calc(100vw - 24px))',
            }}
            className="z-[1200] bg-[var(--theme-elevated)] border border-[var(--theme-border-strong)] rounded-[2px] shadow-[0_16px_40px_-8px_rgba(0,0,0,0.28)] text-[var(--theme-ink-primary)] font-sans"
          >
            {/* Header */}
            <div className="px-4 py-3 border-b border-[var(--theme-border-hairline)] bg-[var(--theme-stage)] flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-mono font-bold text-[var(--theme-ink-strong)]">
                  {entry.term}
                </div>
                <div className="text-[12.5px] font-semibold text-[var(--theme-ink-secondary)] leading-snug mt-0.5">
                  {localized.title}
                </div>
              </div>
              <Tooltip content={pick({ ko: '닫기', en: 'Close', ja: '閉じる', id: 'Tutup' })} position="left">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-1 text-[var(--theme-ink-muted)] hover:text-[var(--theme-ink-strong)] cursor-pointer shrink-0"
                  aria-label={pick({ ko: '닫기', en: 'Close', ja: '閉じる', id: 'Tutup' })}
                >
                  <X size={14} />
                </button>
              </Tooltip>
            </div>

            {/* 3-tier non-developer explanation */}
            <div className="p-4 space-y-3 text-xs leading-relaxed">
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-[var(--theme-ink-muted)] tabular-nums">
                  01 · {pick({ ko: '쉬운 비유', en: 'Plain Analogy', ja: 'やさしい例え', id: 'Analogi Sederhana' })}
                </div>
                <p className="text-[var(--theme-ink-strong)] font-medium">{localized.analogy}</p>
              </div>

              <div className="pt-2.5 border-t border-[var(--theme-border-hairline)] space-y-1">
                <div className="text-[11px] font-bold text-[var(--theme-ink-muted)] tabular-nums">
                  02 · {pick({ ko: '내 서비스에서의 역할', en: 'Role in Your App', ja: 'サービスでの役割', id: 'Peran di Aplikasi' })}
                </div>
                <p className="text-[var(--theme-ink-primary)]">{localized.roleInApp}</p>
              </div>

              <div className="pt-2.5 border-t border-[var(--theme-border-hairline)] space-y-1">
                <div className="text-[11px] font-bold text-[var(--theme-ink-muted)] tabular-nums">
                  03 · {pick({ ko: '비용 · 복잡도 트레이드오프', en: 'Cost & Trade-off', ja: 'コスト・トレードオフ', id: 'Biaya & Kompromi' })}
                </div>
                <p className="text-[var(--theme-ink-secondary)]">{localized.tradeoff}</p>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

interface InlineGlossaryTextProps {
  text: string;
}

export const InlineGlossaryText: React.FC<InlineGlossaryTextProps> = ({ text }) => {
  const tokens = tokenizeGlossaryTerms(text);
  return (
    <>
      {tokens.map((tok, idx) =>
        tok.type === 'term' ? (
          <TermBadge key={`${tok.termId}-${idx}`} termId={tok.termId} label={tok.value} compact />
        ) : (
          <React.Fragment key={idx}>{tok.value}</React.Fragment>
        )
      )}
    </>
  );
};

interface ChapterGlossaryBarProps {
  chapterId: number;
}

export const ChapterGlossaryBar: React.FC<ChapterGlossaryBarProps> = ({ chapterId }) => {
  const { pick } = useLanguage();
  const termIds = CHAPTER_GLOSSARY_IDS[chapterId] || [];
  if (termIds.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--theme-border-hairline)]">
      <span className="text-[12px] font-semibold text-[var(--theme-ink-muted)] whitespace-nowrap mr-1">
        {pick({
          ko: '이 장의 기술 용어 해설',
          en: 'Key Terms Explained',
          ja: 'この章の用語ガイド',
          id: 'Istilah Teknis Bab Ini',
        })}
      </span>
      {termIds.map((id) => (
        <TermBadge key={id} termId={id} />
      ))}
    </div>
  );
};
