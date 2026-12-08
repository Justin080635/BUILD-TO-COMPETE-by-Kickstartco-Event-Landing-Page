import type { CSSProperties, ReactNode } from 'react';

export interface MarqueeItemData {
  name: string;
  url?: string;
}

export type MarqueeInputItem = string | MarqueeItemData;

export interface MarqueeProps {
  items: MarqueeInputItem[];
  direction?: 'ltr' | 'rtl';
  duration?: number;
  separator?: ReactNode;
  ariaLabel?: string;
  itemClassName?: string;
  itemPaddingClassName?: string;
  separatorClassName?: string;
}

function normalizeItem(item: MarqueeInputItem): MarqueeItemData {
  return typeof item === 'string' ? { name: item } : item;
}

function MarqueeLabel({
  item,
  className,
  tabIndex,
}: {
  item: MarqueeItemData;
  className: string;
  tabIndex?: number;
}) {
  const trimmedUrl = item.url?.trim();
  if (trimmedUrl) {
    return (
      <a
        href={trimmedUrl}
        target="_blank"
        rel="noopener noreferrer"
        tabIndex={tabIndex}
        className={`${className} focus-visible:text-[#A78BFA]`}
      >
        {item.name}
      </a>
    );
  }

  return <span className={className}>{item.name}</span>;
}

export function Marquee({
  items,
  direction = 'rtl',
  duration = 35,
  separator = '◆',
  ariaLabel,
  itemClassName = 'font-display text-sm font-semibold tracking-tight text-white/70 sm:text-base',
  itemPaddingClassName = 'px-6 sm:px-9',
  separatorClassName = 'text-[10px] text-[#8B5CF6]',
}: MarqueeProps) {
  if (!items || items.length === 0) {
    return null;
  }

  const normalized = items.map(normalizeItem);

  // Repeat enough times inside each group so a single group is always wider than ultrawide viewports (2560px+)
  const repeatCount = Math.max(6, Math.ceil(24 / normalized.length));
  const groupItems = Array.from({ length: repeatCount }, () => normalized).flat();

  const trackDirectionClass = direction === 'ltr' ? 'track--ltr' : 'track--rtl';
  const trackStyle = {
    '--marquee-duration': `${duration}s`,
    '--marquee-reduced-duration': `${duration * 3}s`,
  } as CSSProperties;

  return (
    <div className="marquee" aria-label={ariaLabel}>
      <div className={`track ${trackDirectionClass}`} style={trackStyle}>
        {/* Group 1 */}
        <div className="group">
          {groupItems.map((item, idx) => (
            <div key={`g1-${item.name}-${idx}`} className="marquee-item">
              <div className={itemPaddingClassName}>
                <MarqueeLabel item={item} className={`whitespace-nowrap ${itemClassName}`} />
              </div>
              <span aria-hidden="true" className={`shrink-0 select-none ${separatorClassName}`}>
                {separator}
              </span>
            </div>
          ))}
        </div>

        {/* Group 2 (exact duplicate for seamless -50% <-> 0% loop) */}
        <div className="group" aria-hidden="true">
          {groupItems.map((item, idx) => (
            <div key={`g2-${item.name}-${idx}`} className="marquee-item">
              <div className={itemPaddingClassName}>
                <MarqueeLabel
                  item={item}
                  tabIndex={-1}
                  className={`whitespace-nowrap ${itemClassName}`}
                />
              </div>
              <span aria-hidden="true" className={`shrink-0 select-none ${separatorClassName}`}>
                {separator}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
