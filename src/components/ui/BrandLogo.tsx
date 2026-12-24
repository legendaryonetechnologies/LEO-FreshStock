import { useState } from 'react';
import { Sprout } from 'lucide-react';
import { BRAND } from '@/lib/brand';
import { cn } from '@/lib/utils';

interface BrandLogoProps {
  compact?: boolean;
  inverted?: boolean;
  className?: string;
}

export function BrandLogo({ compact = false, inverted = false, className }: BrandLogoProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <div className={cn('flex items-center gap-2.5 select-none', className)}>
      <div
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border',
          inverted
            ? 'border-limefresh-400/30 bg-white/95'
            : 'border-forest-900/10 bg-white dark:border-forest-100/15'
        )}
      >
        {!imgError ? (
          <img
            src={BRAND.logoUrl}
            alt={`${BRAND.company} logo`}
            className="h-7 w-7 object-contain"
            onError={() => setImgError(true)}
          />
        ) : (
          <Sprout className="h-5 w-5 text-forest-800" aria-hidden="true" />
        )}
      </div>
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div
            className={cn(
              'truncate text-sm font-bold tracking-tight',
              inverted ? 'text-white' : 'text-forest-950 dark:text-white'
            )}
          >
            {BRAND.product}
          </div>
          <div
            className={cn(
              'truncate text-[10px] font-medium uppercase tracking-wider',
              inverted ? 'text-limefresh-300' : 'text-forest-700 dark:text-limefresh-300'
            )}
          >
            {BRAND.company}
          </div>
        </div>
      )}
    </div>
  );
}
