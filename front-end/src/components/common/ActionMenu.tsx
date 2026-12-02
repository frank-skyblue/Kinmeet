import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

export type ActionMenuItem = {
  /** Rendered label. Callers compute transient text themselves (e.g. "Blocking…"). */
  label: string;
  onSelect: () => void;
  variant?: 'default' | 'destructive';
  disabled?: boolean;
};

export type ActionMenuProps = {
  /** Accessible name for the trigger, e.g. `More actions for ${firstName}`. */
  label: string;
  items: ActionMenuItem[];
  /** `sm` suits dense card grids; `md` is the default elsewhere. */
  size?: 'sm' | 'md';
  /** Applied to the positioning wrapper — use for layout fixes like `self-start`. */
  className?: string;
  /**
   * `down` always opens below the trigger (default).
   * `auto` measures space against the nearest clipping ancestor and flips up only when needed.
   */
  placement?: 'down' | 'auto';
};

const getClippingParent = (element: HTMLElement): HTMLElement | null => {
  let node: HTMLElement | null = element.parentElement;
  while (node) {
    const { overflowY } = window.getComputedStyle(node);
    if (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'hidden') {
      return node;
    }
    node = node.parentElement;
  }
  return null;
};

const TRIGGER_SIZE: Record<'sm' | 'md', string> = {
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
};

const MENU_WIDTH: Record<'sm' | 'md', string> = {
  sm: 'min-w-36',
  md: 'min-w-44',
};

const ITEM_VARIANT: Record<'default' | 'destructive', string> = {
  default: 'text-foreground hover:bg-surface-muted focus-visible:bg-canvas',
  destructive: 'text-kin-coral-700 hover:bg-kin-coral-50 focus-visible:bg-kin-coral-50',
};

const ActionMenu: React.FC<ActionMenuProps> = ({
  label,
  items,
  size = 'md',
  className = '',
  placement = 'down',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [fixedStyle, setFixedStyle] = useState<React.CSSProperties | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const reactId = useId();
  const triggerId = `action-menu-trigger-${reactId}`;
  const menuId = `action-menu-${reactId}`;

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (!(e.target instanceof Node)) return;
      const node = containerRef.current;
      if (node && !node.contains(e.target)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  useLayoutEffect(() => {
    if (!isOpen || placement !== 'auto') {
      setOpenUpward(false);
      setFixedStyle(null);
      return;
    }

    const container = containerRef.current;
    const menu = menuRef.current;
    if (!container || !menu) {
      setOpenUpward(false);
      setFixedStyle(null);
      return;
    }

    const place = () => {
      const triggerRect = container.getBoundingClientRect();
      const menuRect = menu.getBoundingClientRect();
      const menuHeight = menuRect.height;
      const menuWidth = menuRect.width;
      const clipParent = getClippingParent(container);
      const clipRect = clipParent?.getBoundingClientRect();
      const topBound = Math.max(0, clipRect?.top ?? 0);
      const bottomBound = Math.min(window.innerHeight, clipRect?.bottom ?? window.innerHeight);
      const spaceBelow = bottomBound - triggerRect.bottom;
      const spaceAbove = triggerRect.top - topBound;
      const fitsBelow = spaceBelow >= menuHeight + 4;
      const fitsAbove = spaceAbove >= menuHeight + 4;

      if (fitsBelow) {
        setOpenUpward(false);
        setFixedStyle(null);
        return;
      }
      if (fitsAbove) {
        setOpenUpward(true);
        setFixedStyle(null);
        return;
      }

      const openUp = triggerRect.top > window.innerHeight - triggerRect.bottom;
      let top = openUp
        ? triggerRect.top - menuHeight - 4
        : triggerRect.bottom + 4;
      top = Math.max(8, Math.min(top, window.innerHeight - menuHeight - 8));
      let left = triggerRect.right - menuWidth;
      left = Math.max(8, Math.min(left, window.innerWidth - menuWidth - 8));
      setOpenUpward(openUp);
      setFixedStyle({ top, left });
    };

    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [isOpen, placement, items, size]);

  // Keep menu actions independent of any surrounding navigation.
  const swallow = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleSelect = (e: React.MouseEvent, item: ActionMenuItem) => {
    swallow(e);
    setIsOpen(false);
    item.onSelect();
  };

  return (
    <div ref={containerRef} className={`absolute shrink-0 ${className}`.trim()}>
      <button
        type="button"
        id={triggerId}
        aria-label={label}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-controls={menuId}
        onClick={(e) => {
          swallow(e);
          setIsOpen((open) => !open);
        }}
        className={`flex ${TRIGGER_SIZE[size]} items-center justify-center rounded-kin-sm text-foreground transition hover:bg-surface-hover cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`}
      >
        <span className="sr-only">Open menu</span>
        <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </button>

      {isOpen ? (
        <ul
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-labelledby={triggerId}
          style={fixedStyle ?? undefined}
          className={`${fixedStyle ? 'fixed' : 'absolute right-0'} z-20 ${MENU_WIDTH[size]} rounded-kin-sm border border-border bg-surface py-1 shadow-kin-strong ${
            fixedStyle ? '' : openUpward ? 'bottom-full mb-1' : 'top-full mt-1'
          }`}
        >
          {items.map((item) => (
            <li key={item.label} role="presentation">
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={(e) => handleSelect(e, item)}
                className={`w-full px-4 py-2.5 text-left text-sm font-inter cursor-pointer transition focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 ${
                  ITEM_VARIANT[item.variant ?? 'default']
                }`}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
};

export default ActionMenu;
