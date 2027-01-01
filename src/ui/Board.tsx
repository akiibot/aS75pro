import { S75PRO, SCREEN_AREA } from '../lib/devices/layouts/s75pro';

export type Fx = 'static' | 'breath' | 'spectrum' | 'wave' | 'ripple' | 'twinkle';

interface Props {
  color?: (idx: number) => string | undefined;
  label?: (idx: number) => string | undefined;
  selected?: ReadonlySet<number>;
  pressed?: ReadonlySet<string>;
  /** on-screen animation only; approximates the keyboard's effect */
  fx?: Fx;
  speed?: number;
  rainbow?: boolean;
  /** called on press, and on drag across keys when painting */
  onKey?: (idx: number, dragging: boolean) => void;
}

const UNITS = S75PRO.units, ROWS = S75PRO.rows.length;
const pct = (v: number, of: number) => `${(v / of) * 100}%`;

// Delay as a fraction of one cycle, from the key's position.
function phase(fx: Fx, x: number, y: number) {
  if (fx === 'wave') return x / UNITS;
  if (fx === 'ripple') return Math.hypot(x - UNITS / 2, (y - ROWS / 2) * 2) / 9;
  if (fx === 'twinkle') return (Math.sin(x * 91.7 + y * 47.3) + 1) / 2;
  return 0;
}

export function Board({ color, label, selected, pressed, fx = 'static', speed = 3, rainbow, onKey }: Props) {
  return (
    <div class="chassis">
      <div class={`board fx-${fx}`} style={{ '--cycle': `${(6 - speed) * 0.55 + 0.9}s` }}>
        {S75PRO.rows.map((row, r) => {
          let u = 0;
          return (
            <div class="row">
              {row.map((d) => {
                const w = d.w ?? 1, x = u + w / 2;
                u += w;
                const style: Record<string, string | number> = { flexGrow: w, flexBasis: 0 };
                if (!d.label && d.code !== 'Space') return <span style={style} />;
                let c = d.idx !== undefined ? color?.(d.idx) : undefined;
                if (c && rainbow) c = `hsl(${Math.round((x / UNITS) * 320)} 95% 62%)`;
                if (c) { style['--glow'] = c; style['--delay'] = `calc(var(--cycle) * ${(phase(fx, x, r) - 2).toFixed(3)})`; }
                const over = d.idx !== undefined ? label?.(d.idx) : undefined;
                const cls = ['key', c && 'lit', d.round && 'knob', over && 'mapped',
                  d.idx !== undefined && selected?.has(d.idx) && 'sel', d.code && pressed?.has(d.code) && 'down'].filter(Boolean).join(' ');
                return (
                  <button class={cls} style={style} disabled={d.idx === undefined} title={d.label}
                    onPointerDown={(e) => { (e.target as Element).releasePointerCapture?.(e.pointerId); if (d.idx !== undefined) onKey?.(d.idx, false); }}
                    onPointerEnter={(e) => { if (e.buttons === 1 && d.idx !== undefined) onKey?.(d.idx, true); }}>
                    <span>{d.round ? '' : over || d.label}</span>
                  </button>
                );
              })}
            </div>
          );
        })}
        <div class="lcd" title="Keyboard screen" style={{ left: pct(SCREEN_AREA.x, UNITS), width: pct(SCREEN_AREA.w, UNITS), top: pct(SCREEN_AREA.row, ROWS), height: pct(SCREEN_AREA.rows, ROWS) }}><i /></div>
      </div>
    </div>
  );
}
