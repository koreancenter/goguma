import React, { useState, useRef, useEffect } from 'react';
import { Globe, ChevronDown, Check } from 'lucide-react';
import { useLanguage } from '../../../contexts/LanguageContext';
import { Language } from '../../../types';

interface RegionOption {
  id: string;
  defaultCurrency: string;
  defaultLanguage: Language;
  name: { en: string; ko: string; ja: string; id: string };
}

interface CurrencyOption {
  code: string;
  symbol: string;
  label: { en: string; ko: string; ja: string; id: string };
}

interface LanguageOption {
  id: Language;
  nativeName: string;
}

const REGIONS: RegionOption[] = [
  { id: 'global', defaultCurrency: 'USD', defaultLanguage: 'en', name: { en: 'Global', ko: '글로벌', ja: 'グローバル', id: 'Global' } },
  { id: 'korea', defaultCurrency: 'KRW', defaultLanguage: 'ko', name: { en: 'South Korea', ko: '대한민국', ja: '大韓民国', id: 'Korea Selatan' } },
  { id: 'namerica', defaultCurrency: 'USD', defaultLanguage: 'en', name: { en: 'North America', ko: '북미', ja: '北米', id: 'Amerika Utara' } },
  { id: 'europe', defaultCurrency: 'EUR', defaultLanguage: 'en', name: { en: 'Europe', ko: '유럽', ja: 'ヨーロッパ', id: 'Eropa' } },
  { id: 'japan', defaultCurrency: 'JPY', defaultLanguage: 'ja', name: { en: 'Japan', ko: '일본', ja: '日本', id: 'Jepang' } },
  { id: 'indonesia', defaultCurrency: 'IDR', defaultLanguage: 'id', name: { en: 'Indonesia', ko: '인도네시아', ja: 'インドネシア', id: 'Indonesia' } },
  { id: 'asiapacific', defaultCurrency: 'USD', defaultLanguage: 'en', name: { en: 'Asia Pacific', ko: '아시아 태평양', ja: 'アジア太平洋', id: 'Asia Pasifik' } },
];

const CURRENCIES: CurrencyOption[] = [
  { code: 'KRW', symbol: '₩', label: { en: 'KRW (₩)', ko: 'KRW (₩)', ja: 'KRW (₩)', id: 'KRW (₩)' } },
  { code: 'USD', symbol: '$', label: { en: 'USD ($)', ko: 'USD ($)', ja: 'USD ($)', id: 'USD ($)' } },
  { code: 'JPY', symbol: '¥', label: { en: 'JPY (¥)', ko: 'JPY (¥)', ja: 'JPY (¥)', id: 'JPY (¥)' } },
  { code: 'IDR', symbol: 'Rp', label: { en: 'IDR (Rp)', ko: 'IDR (Rp)', ja: 'IDR (Rp)', id: 'IDR (Rp)' } },
  { code: 'EUR', symbol: '€', label: { en: 'EUR (€)', ko: 'EUR (€)', ja: 'EUR (€)', id: 'EUR (€)' } },
];

const LANGUAGES: LanguageOption[] = [
  { id: 'ko', nativeName: '한국어' },
  { id: 'en', nativeName: 'English' },
  { id: 'ja', nativeName: '日本語' },
  { id: 'id', nativeName: 'Indonesia' },
];

interface RegionSelectorProps {
  variant?: 'dropdown' | 'inline';
}

export default function RegionSelector({ variant = 'dropdown' }: RegionSelectorProps) {
  const { language, setLanguage, region, setRegion, currency, setCurrency, t, pick } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selectedRegion = REGIONS.find((r) => r.id === region) || REGIONS[0];

  const handleRegionChange = (nextRegion: RegionOption, syncLanguage: boolean) => {
    setRegion(nextRegion.id);
    setCurrency(nextRegion.defaultCurrency);
    if (syncLanguage) {
      setLanguage(nextRegion.defaultLanguage);
    }
  };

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

  if (variant === 'inline') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {REGIONS.map((r) => {
            const active = selectedRegion.id === r.id;
            return (
              <button
                key={r.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleRegionChange(r, false)}
                className={`px-3.5 py-2 rounded-none text-[14px] font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border-[var(--theme-ink-strong)]'
                    : 'bg-[var(--theme-canvas)] text-[var(--theme-ink-primary)] border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)]'
                }`}
              >
                {pick(r.name)}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-bold text-[var(--theme-ink-secondary)] mr-1">
            {pick({ ko: '기본 통화:', en: 'Default Currency:', ja: '基準通貨:', id: 'Mata Uang:' })}
          </span>
          {CURRENCIES.map((c) => {
            const active = currency === c.code;
            return (
              <button
                key={c.code}
                type="button"
                aria-pressed={active}
                onClick={() => setCurrency(c.code)}
                className={`px-3 py-1.5 rounded-none text-[13px] font-mono font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border-[var(--theme-ink-strong)]'
                    : 'bg-[var(--theme-stage)] text-[var(--theme-ink-primary)] border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)]'
                }`}
              >
                {pick(c.label)}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={pick({
          ko: '리전 · 통화 · 언어 선택',
          en: 'Select region, currency, and language',
          ja: '地域・通貨・言語を選択',
          id: 'Pilih wilayah, mata uang, dan bahasa',
        })}
        className="h-11 px-4 flex items-center justify-between gap-3 bg-[var(--theme-elevated)] hover:bg-[var(--theme-stage)] rounded-none border border-[var(--theme-border-strong)] transition-colors cursor-pointer min-w-[200px]"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Globe size={15} className="text-[var(--theme-ink-strong)] shrink-0" />
          <span className="text-[13px] font-bold text-[var(--theme-ink-strong)] truncate">
            {pick(selectedRegion.name)}
          </span>
          <span className="text-[var(--theme-border-strong)]" aria-hidden="true">·</span>
          <span className="text-[12px] font-mono font-bold text-[var(--theme-ink-secondary)] shrink-0">
            {currency}
          </span>
          <span className="text-[var(--theme-border-strong)]" aria-hidden="true">·</span>
          <span className="text-[12px] font-mono font-bold text-[var(--theme-ink-strong)] shrink-0">
            {language.toUpperCase()}
          </span>
        </div>
        <ChevronDown
          size={15}
          className={`text-[var(--theme-ink-secondary)] transition-transform shrink-0 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label={t('select_region')}
          className="absolute bottom-full right-0 sm:left-0 sm:right-auto mb-1 w-80 max-w-[90vw] bg-[var(--theme-elevated)] rounded-none shadow-xl border border-[var(--theme-ink-strong)] z-50 p-5 space-y-5"
        >
          {/* Region Selection */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-extrabold text-[var(--theme-ink-strong)]">
              {t('select_region')}
            </h4>
            <div className="grid grid-cols-2 gap-1.5">
              {REGIONS.map((r) => {
                const active = selectedRegion.id === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleRegionChange(r, true)}
                    className={`text-left px-3 py-2 rounded-none text-xs font-bold border transition-colors cursor-pointer truncate ${
                      active
                        ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border-[var(--theme-ink-strong)]'
                        : 'bg-[var(--theme-stage)] text-[var(--theme-ink-body)] border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)] hover:text-[var(--theme-ink-strong)]'
                    }`}
                  >
                    {pick(r.name)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Currency Selection */}
          <div className="space-y-2">
            <h4 className="text-xs font-extrabold text-[var(--theme-ink-strong)]">
              {pick({ ko: '통화 단위', en: 'Currency', ja: '通貨単位', id: 'Mata Uang' })}
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {CURRENCIES.map((c) => {
                const active = currency === c.code;
                return (
                  <button
                    key={c.code}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCurrency(c.code)}
                    className={`px-2.5 py-1.5 rounded-none text-xs font-mono font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border-[var(--theme-ink-strong)]'
                        : 'bg-[var(--theme-stage)] text-[var(--theme-ink-body)] border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)]'
                    }`}
                  >
                    {c.code}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Language Selection */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-extrabold text-[var(--theme-ink-strong)]">
              {t('select_language')}
            </h4>
            <div className="grid grid-cols-2 gap-1.5">
              {LANGUAGES.map((l) => {
                const active = language === l.id;
                return (
                  <button
                    key={l.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setLanguage(l.id)}
                    className={`flex items-center justify-between px-3 py-2 rounded-none text-xs font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] border-[var(--theme-ink-strong)]'
                        : 'bg-[var(--theme-stage)] text-[var(--theme-ink-body)] border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)] hover:text-[var(--theme-ink-strong)]'
                    }`}
                  >
                    <span>{l.nativeName}</span>
                    {active && <Check size={12} className="shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--theme-border-hairline)]">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="w-full py-2.5 bg-[var(--theme-btn-bg)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] text-[var(--theme-btn-text)] rounded-none text-xs font-bold transition-colors cursor-pointer"
            >
              {t('confirm')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
