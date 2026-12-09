import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';

export type TooltipPosition = 'top' | 'bottom' | 'left' | 'right';

interface TooltipProps {
  content: string;
  children: React.ReactNode;
  position?: TooltipPosition;
  className?: string;
  disabled?: boolean;
}

export const Tooltip: React.FC<TooltipProps> = ({
  content,
  children,
  position = 'top',
  className = '',
  disabled = false,
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; resolvedPos: TooltipPosition } | null>(null);
  const triggerRef = useRef<HTMLSpanElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  const computePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const tipRect = tooltipRef.current?.getBoundingClientRect();
    const tipW = tipRect?.width ?? Math.min(260, Math.max(80, content.length * 7.5 + 20));
    const tipH = tipRect?.height ?? 28;
    const gap = 8;
    const pad = 8;

    let resolvedPos = position;
    if (position === 'top' && rect.top - tipH - gap < pad && window.innerHeight - rect.bottom > tipH + gap) {
      resolvedPos = 'bottom';
    } else if (position === 'bottom' && rect.bottom + tipH + gap > window.innerHeight - pad && rect.top > tipH + gap) {
      resolvedPos = 'top';
    } else if (position === 'left' && rect.left - tipW - gap < pad && window.innerWidth - rect.right > tipW + gap) {
      resolvedPos = 'right';
    } else if (position === 'right' && rect.right + tipW + gap > window.innerWidth - pad && rect.left > tipW + gap) {
      resolvedPos = 'left';
    }

    let top = 0;
    let left = 0;

    if (resolvedPos === 'top') {
      top = rect.top - tipH - gap;
      left = rect.left + rect.width / 2 - tipW / 2;
    } else if (resolvedPos === 'bottom') {
      top = rect.bottom + gap;
      left = rect.left + rect.width / 2 - tipW / 2;
    } else if (resolvedPos === 'left') {
      top = rect.top + rect.height / 2 - tipH / 2;
      left = rect.left - tipW - gap;
    } else {
      top = rect.top + rect.height / 2 - tipH / 2;
      left = rect.right + gap;
    }

    left = Math.max(pad, Math.min(left, window.innerWidth - tipW - pad));
    top = Math.max(pad, Math.min(top, window.innerHeight - tipH - pad));

    setCoords({ top, left, resolvedPos });
  }, [content, position]);

  useEffect(() => {
    if (!isVisible || disabled || !content) {
      setCoords(null);
      return;
    }

    computePosition();
    const raf = requestAnimationFrame(() => computePosition());

    const handleScroll = () => setIsVisible(false);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsVisible(false);
    };
    const handleResize = () => computePosition();

    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isVisible, disabled, content, computePosition]);

  const trimmed = content?.trim();

  return (
    <>
      <span
        ref={triggerRef}
        className={`inline-flex items-center justify-center shrink-0 ${className}`}
        onMouseEnter={() => {
          if (!disabled && trimmed) setIsVisible(true);
        }}
        onMouseLeave={() => setIsVisible(false)}
        onFocusCapture={() => {
          if (!disabled && trimmed) setIsVisible(true);
        }}
        onBlurCapture={() => setIsVisible(false)}
      >
        {children}
      </span>

      {isVisible &&
        !disabled &&
        trimmed &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            style={{
              position: 'fixed',
              top: coords?.top ?? -9999,
              left: coords?.left ?? -9999,
              visibility: coords ? 'visible' : 'hidden',
            }}
            className="z-[10050] pointer-events-none max-w-[280px] px-2.5 py-1.5 bg-[var(--theme-elevated)] text-[var(--theme-ink-strong)] text-[11px] font-sans font-semibold leading-snug tracking-tight rounded-[2px] border border-[var(--theme-ink-strong)] shadow-[0_10px_28px_-6px_rgba(0,0,0,0.3)] whitespace-nowrap"
          >
            {trimmed}
          </div>,
          document.body
        )}
    </>
  );
};

interface IconButtonProps {
  icon: React.ElementType;
  tooltip: string;
  label?: string;
  onClick?: (e: React.MouseEvent) => void;
  type?: 'button' | 'submit' | 'reset';
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'ai' | 'warning';
  size?: 'sm' | 'md' | 'lg';
  position?: TooltipPosition;
  isLoading?: boolean;
  disabled?: boolean;
  className?: string;
  wrapperClassName?: string;
  ariaPressed?: boolean;
}

export const IconButton: React.FC<IconButtonProps> = ({
  icon: Icon,
  tooltip,
  label,
  onClick,
  type = 'button',
  variant = 'primary',
  size = 'md',
  position = 'top',
  isLoading = false,
  disabled = false,
  className = '',
  wrapperClassName = '',
  ariaPressed,
}) => {
  const getVariantClasses = () => {
    switch (variant) {
      case 'primary':
        return 'bg-[var(--theme-btn-bg)] text-[var(--theme-btn-text)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] border border-[var(--theme-ink-strong)] font-semibold shadow-xs';
      case 'secondary':
        return 'bg-[var(--theme-stage)] text-[var(--theme-ink-primary)] hover:bg-[var(--theme-subtle)] hover:text-[var(--theme-ink-strong)] border border-[var(--theme-border-hairline)] hover:border-[var(--theme-ink-strong)]';
      case 'danger':
        return 'bg-[var(--theme-danger-bg)] text-[var(--theme-danger)] hover:opacity-90 border border-[var(--theme-danger)]/40';
      case 'warning':
        return 'bg-[var(--theme-warning-bg)] text-[var(--theme-warning)] hover:opacity-90 border border-[var(--theme-warning)]/40';
      case 'ai':
        return 'bg-[var(--theme-btn-bg)] text-[var(--theme-btn-text)] hover:bg-[var(--theme-hover-bg)] hover:text-[var(--theme-hover-text)] border border-[var(--theme-ink-strong)] font-semibold shadow-xs';
      case 'ghost':
        return 'bg-transparent text-[var(--theme-ink-secondary)] hover:text-[var(--theme-ink-strong)] hover:bg-[var(--theme-subtle)] border border-transparent shadow-none';
      default:
        return 'bg-[var(--theme-btn-bg)] text-[var(--theme-btn-text)] border border-[var(--theme-ink-strong)]';
    }
  };

  const getSizeClasses = () => {
    if (label) {
      switch (size) {
        case 'sm':
          return 'px-2.5 py-1.5 rounded-[2px] gap-1.5 text-xs';
        case 'md':
          return 'px-3.5 py-2 rounded-[2px] gap-2 text-xs font-semibold';
        case 'lg':
          return 'px-5 py-3 rounded-[2px] gap-2.5 text-sm font-semibold';
        default:
          return 'px-3.5 py-2 rounded-[2px] gap-2 text-xs font-semibold';
      }
    }
    switch (size) {
      case 'sm':
        return 'p-1.5 rounded-[2px]';
      case 'md':
        return 'p-2 rounded-[2px]';
      case 'lg':
        return 'p-3 rounded-[2px]';
      default:
        return 'p-2 rounded-[2px]';
    }
  };

  const getIconSize = () => {
    switch (size) {
      case 'sm':
        return 14;
      case 'md':
        return 16;
      case 'lg':
        return 20;
      default:
        return 16;
    }
  };

  return (
    <Tooltip content={tooltip} position={position} className={wrapperClassName}>
      <button
        type={type}
        aria-label={tooltip}
        aria-pressed={ariaPressed}
        onClick={(e) => {
          e.stopPropagation();
          if (onClick) {
            onClick(e);
          }
        }}
        disabled={disabled || isLoading}
        className={`
          inline-flex items-center justify-center shrink-0
          transition-colors duration-150 cursor-pointer
          focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-ink-strong)]
          disabled:opacity-40 disabled:cursor-not-allowed
          ${getVariantClasses()} ${getSizeClasses()} ${className}
        `}
      >
        {isLoading ? (
          <div className="flex items-center gap-2">
            <div className="animate-spin">
              <svg className="w-4 h-4 text-current" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            </div>
            {label && <span className="font-sans text-[11px] uppercase tracking-wider">{label}</span>}
          </div>
        ) : (
          <>
            <Icon size={getIconSize()} />
            {label && <span className="font-sans text-[11px] uppercase tracking-wider">{label}</span>}
          </>
        )}
      </button>
    </Tooltip>
  );
};
