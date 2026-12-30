import { RankInfo } from '../game/types';

interface RankBadgeProps {
  rank: RankInfo;
  size?: 'sm' | 'md' | 'lg';
}

export function RankBadge({ rank, size = 'md' }: RankBadgeProps) {
  const dims = size === 'sm' ? 'w-8 h-5 text-[10px]' : size === 'lg' ? 'w-14 h-9 text-sm' : 'w-11 h-7 text-xs';
  return (
    <div className={`relative flex items-center justify-center shrink-0 ${dims}`} title={rank.name}>
      <svg viewBox="0 0 64 38" className="absolute inset-0 w-full h-full">
        <polygon
          points="6,2 58,2 62,19 58,36 6,36 2,19"
          fill="#151921"
          stroke={rank.color}
          strokeWidth="2.5"
        />
        <polygon
          points="10,6 54,6 57,19 54,32 10,32 7,19"
          fill={rank.color}
          fillOpacity="0.22"
        />
        {rank.tier === 'global' || rank.tier === 'eagle' || rank.tier === 'supreme' ? (
          <path d="M12,19 L22,12 L32,19 L42,12 L52,19" fill="none" stroke={rank.color} strokeWidth="2" opacity="0.65" />
        ) : (
          <line x1="12" y1="27" x2="52" y2="27" stroke={rank.color} strokeWidth="2" opacity="0.65" />
        )}
      </svg>
      <span className="relative font-display font-bold tracking-wider" style={{ color: rank.color }}>
        {rank.shortName}
      </span>
    </div>
  );
}
