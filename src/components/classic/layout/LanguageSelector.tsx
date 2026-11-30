import React, { useState, useRef, useEffect } from 'react';
import { Globe, ChevronDown, Check } from 'lucide-react';
import { useLanguage } from '../../../contexts/LanguageContext';
import { Language } from '../../../types';

interface LanguageOption {
  id: Language;
  nativeName: string;
  shortCode: string;
}

const LANGUAGES: LanguageOption[] = [
  { id: 'ko', nativeName: '한국어', shortCode: 'KO' },
  { id: 'en', nativeName: 'English', shortCode: 'EN' },
  { id: 'ja', nativeName: '日本語', shortCode: 'JA' },
  { id: 'id', nativeName: 'Indonesia', shortCode: 'ID' },
];

export default function LanguageSelector() {
  const { language, systemLanguage, isSystemLanguage, setLanguage, pick } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const activeLangOption = LANGUAGES.find((l) => l.id === language) || LANGUAGES[0];
  const systemLangOption = LANGUAGES.find((l) => l.id === systemLanguage) || LANGUAGES[0];

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={pick({
          ko: '인터페이스 언어 선택',
          en: 'Select interface language',
          ja: 'インターフェース言語を選択',
          id: 'Pilih bahasa antarmuka',
        })}
        className="h-11 px-4 flex items-center justify-between gap-3 bg-[var(--theme-elevated)] hover:bg-[var(--theme-stage)] rounded-none border border-[var(--theme-border-strong)] transition-colors cursor-pointer min-w-[168px] whitespace-nowrap"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Globe size={15} className="text-[var(--theme-ink-strong)] shrink-0" />
          <span className="text-[13px] font-bold text-[var(--theme-ink-strong)] truncate">
            {activeLangOption.nativeName}
          </span>
          {isSystemLanguage && (
            <>
              <span className="text-[var(--theme-border-strong)]" aria-hidden="true">·</span>
              <span className="text-[12px] font-semibold text-[var(--theme-ink-secondary)] shrink-0">
                {pick({ ko: '자동', en: 'Auto', ja: '自動', id: 'Otomatis' })}
              </span>
            </>
          )}
        </div>
        <ChevronDown
          size={15}
          className={`text-[var(--theme-ink-secondary)] transition-transform shrink-0 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label={pick({ ko: '언어 목록', en: 'Language list', ja: '言語一覧', id: 'Daftar bahasa' })}
          className="absolute bottom-full right-0 sm:left-0 sm:right-auto mb-1 w-64 max-w-[90vw] bg-[var(--theme-elevated)] rounded-none shadow-xl border border-[var(--theme-ink-strong)] z-50 divide-y divide-[var(--theme-border-hairline)]"
        >
          <button
            type="button"
            role="option"
            aria-selected={isSystemLanguage}
            onClick={() => {
              setLanguage('system');
              setIsOpen(false);
            }}
            className={`w-full px-4 py-3 text-left rounded-none flex items-center justify-between gap-3 transition-colors cursor-pointer ${
              isSystemLanguage
                ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                : 'text-[var(--theme-ink-primary)] hover:bg-[var(--theme-stage)]'
            }`}
          >
            <div className="min-w-0">
              <div className="text-[13px] font-bold truncate">
                {pick({ ko: 'OS / 브라우저 기본값', en: 'OS / Browser Default', ja: 'OS / ブラウザ標準', id: 'Default OS / Browser' })}
              </div>
              <div className={`text-[11px] font-medium mt-0.5 truncate ${isSystemLanguage ? 'opacity-80' : 'text-[var(--theme-ink-secondary)]'}`}>
                {systemLangOption.nativeName} ({systemLangOption.shortCode})
              </div>
            </div>
            {isSystemLanguage && <Check size={14} className="shrink-0" />}
          </button>

          {LANGUAGES.map((opt) => {
            const isManualSelected = !isSystemLanguage && language === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="option"
                aria-selected={isManualSelected}
                onClick={() => {
                  setLanguage(opt.id);
                  setIsOpen(false);
                }}
                className={`w-full px-4 py-2.5 text-left text-[13px] font-bold rounded-none flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  isManualSelected
                    ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)]'
                    : 'text-[var(--theme-ink-primary)] hover:bg-[var(--theme-stage)]'
                }`}
              >
                <span className="truncate">{opt.nativeName}</span>
                <span className="flex items-center gap-2 shrink-0">
                  <span className={`text-[11px] font-mono ${isManualSelected ? 'opacity-80' : 'text-[var(--theme-ink-secondary)]'}`}>
                    {opt.shortCode}
                  </span>
                  {isManualSelected && <Check size={13} className="shrink-0" />}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
