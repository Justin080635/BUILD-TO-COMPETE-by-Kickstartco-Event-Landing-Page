interface CurvedDividerProps {
  from: 'dark' | 'light';
  to: 'dark' | 'light';
}

export function CurvedDivider({ from, to }: CurvedDividerProps) {
  const fromColor = from === 'dark' ? '#0A0A0F' : '#F5F3FF';
  const toColor = to === 'dark' ? '#0A0A0F' : '#F5F3FF';

  return (
    <div
      aria-hidden="true"
      style={{ backgroundColor: fromColor }}
      className="relative -my-px w-full overflow-hidden leading-none"
    >
      <svg
        viewBox="0 0 1440 72"
        preserveAspectRatio="none"
        className="block h-10 w-full sm:h-14 lg:h-[72px]"
      >
        <path
          d="M0,72 L0,24 C360,72 1080,0 1440,36 L1440,72 Z"
          fill={toColor}
        />
      </svg>
    </div>
  );
}
