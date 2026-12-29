interface QuireMarkProps {
  size?: number;
  className?: string;
}

interface QuireLogoProps {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}

/**
 * Custom geometric Quire brand mark (Twin-Facet Fold):
 * Two mirrored folded geometric facets meeting at an interlocking diagonal seam.
 * Uses currentColor so it adapts seamlessly across dark, light, and exported card themes.
 */
export function QuireMark({ size = 24, className = "" }: QuireMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Upper folded facet */}
      <path
        d="M5.5 7.2C5.5 5.43 6.93 4 8.7 4H25.2C26.55 4 27.22 5.63 26.27 6.58L17.4 15.45C16.85 16 16.1 16.3 15.32 16.3H5.5V7.2Z"
        fill="currentColor"
      />
      {/* Lower mirrored folded facet */}
      <path
        d="M26.5 24.8C26.5 26.57 25.07 28 23.3 28H6.8C5.45 28 4.78 26.37 5.73 25.42L14.6 16.55C15.15 16 15.9 15.7 16.68 15.7H26.5V24.8Z"
        fill="currentColor"
        opacity="0.45"
      />
      {/* Interlocking fold shadow plane */}
      <path
        d="M16.2 15.7H26.5V19.6L16.2 15.7Z"
        fill="currentColor"
        opacity="0.22"
      />
    </svg>
  );
}

export function QuireLogo({
  size = 22,
  showWordmark = true,
  className = "",
}: QuireLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <QuireMark size={size} className="shrink-0 text-[var(--color-text-primary)]" />
      {showWordmark && (
        <span className="text-[15px] font-semibold tracking-[-0.02em] text-[var(--color-text-primary)]">
          Quire
        </span>
      )}
    </span>
  );
}
