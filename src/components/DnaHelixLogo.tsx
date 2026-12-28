import { motion } from 'framer-motion';

interface DnaHelixLogoProps {
  size?: number;
}

/**
 * Compact animated SVG DNA double helix mark adapted to active theme tokens.
 */
export function DnaHelixLogo({ size = 32 }: DnaHelixLogoProps) {
  const rungs = [0, 1, 2, 3, 4, 5, 6];

  return (
    <div
      className="relative flex items-center justify-center shrink-0 rounded-lg bg-[var(--hv-input-bg)] border border-[var(--hv-accent-border)] overflow-hidden"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 36 36" width={size - 4} height={size - 4} className="overflow-visible">
        {rungs.map((i) => {
          const y = 4 + i * 4.6;
          const phase = i * 0.72;
          const xStart = 18 + Math.sin(phase) * 9;
          const xEnd = 18 - Math.sin(phase) * 9;
          return (
            <motion.g
              key={i}
              initial={{ opacity: 0.75 }}
              animate={{
                opacity: [0.55, 1, 0.55],
                x: [0, Math.cos(phase) * 1.6, 0, -Math.cos(phase) * 1.6, 0],
              }}
              transition={{
                duration: 2.8,
                repeat: Infinity,
                ease: 'easeInOut',
                delay: i * 0.14,
              }}
            >
              <line
                x1={xStart}
                y1={y}
                x2={xEnd}
                y2={y}
                stroke={i % 2 === 0 ? 'var(--hv-accent)' : 'var(--hv-accent-2)'}
                strokeWidth="1.4"
                strokeLinecap="round"
                opacity="0.75"
              />
              <circle cx={xStart} cy={y} r="2" fill="var(--hv-accent)" />
              <circle cx={xEnd} cy={y} r="2" fill="var(--hv-accent-2)" />
            </motion.g>
          );
        })}
      </svg>
    </div>
  );
}
