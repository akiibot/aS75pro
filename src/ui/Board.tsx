import { useEffect, useState } from 'preact/hooks';
import { S75PRO, SCREEN_AREA } from '../lib/devices/layouts/s75pro';
import type { KeyDef } from '../lib/devices/layouts/types';

export type Fx = 'static' | 'breath' | 'spectrum' | 'wave' | 'ripple' | 'twinkle';

interface Props {
  color?: (idx: number) => string | undefined;
  label?: (idx: number) => string | undefined;
  selected?: ReadonlySet<number>;
  pressed?: ReadonlySet<string>;
  /** key codes already seen by the tester */
  tested?: ReadonlySet<string>;
  /** on-screen animation only; approximates the keyboard's effect */
  fx?: Fx;
  speed?: number;
  rainbow?: boolean;
  /** called on press, and on drag across keys when painting */
  onKey?: (idx: number, dragging: boolean) => void;
}

const UNITS = S75PRO.units, ROWS = S75PRO.rows.length;
const pct = (v: number, of: number) => `${(v / of) * 100}%`;

// ── Colourway: which physical version to draw. Only changes the picture. ──
const WAYS = [['white', 'White'], ['black', 'Black & pink'], ['grey', 'Grey']] as const;
type Way = (typeof WAYS)[number][0];
const WAY_KEY = 's75studio.colorway';
const saved = (): Way => {
  try { const v = localStorage.getItem(WAY_KEY); if (WAYS.some(([id]) => id === v)) return v as Way; } catch {}
  return 'white';
};

// Keycap groups, as on the real sets.
function group(d: KeyDef) {
  const c = d.code ?? '';
  if (c === 'Escape' || c === 'Space' || c.startsWith('Arrow')) return 'accent';
  if (c === 'Enter') return 'enter';
  if (/^F([5-8])$/.test(c) || /^(Tab|CapsLock|Shift|Control|Meta|Alt|Backspace|Home|End|Delete)/.test(c) || d.label === 'Fn') return 'mod';
  return 'alpha';
}

// Printed legends: [top] or [top, bottom].
const LEGENDS: Record<string, string[]> = {
  Escape: ['Esc'], Delete: ['Delete'], Backquote: ['~', '`'], Minus: ['—', '-'], Equal: ['+', '='],
  Digit1: ['!', '1'], Digit2: ['@', '2'], Digit3: ['#', '3'], Digit4: ['$', '4'], Digit5: ['%', '5'],
  Digit6: ['^', '6'], Digit7: ['&', '7'], Digit8: ['*', '8'], Digit9: ['(', '9'], Digit0: [')', '0'],
  BracketLeft: ['{', '['], BracketRight: ['}', ']'], Backslash: ['|', '\\'], Semicolon: [':', ';'], Quote: ['"', "'"],
  Comma: ['<', ','], Period: ['>', '.'], Slash: ['?', '/'],
  Tab: ['⇤ Tab ⇥'], CapsLock: ['Caps Lock'], ShiftLeft: ['⇧ Shift'], ShiftRight: ['⇧ Shift'],
  Backspace: ['← Backspace'], Enter: ['↵ Enter'],
};

// Delay as a fraction of one cycle, from the key's position.
function phase(fx: Fx, x: number, y: number) {
  if (fx === 'wave') return x / UNITS;
  if (fx === 'ripple') return Math.hypot(x - UNITS / 2, (y - ROWS / 2) * 2) / 9;
  if (fx === 'twinkle') return (Math.sin(x * 91.7 + y * 47.3) + 1) / 2;
  return 0;
}

// Keys with the position of their centre, for arrow-key movement.
const GRID = S75PRO.rows.map((row) => {
  let u = 0;
  return row.flatMap((d) => {
    const w = d.w ?? 1, x = u + w / 2;
    u += w;
    return d.idx === undefined ? [] : [{ idx: d.idx, x }];
  });
});

/** The key an arrow press moves to from `idx`, if there is one that way. */
function neighbour(idx: number, key: string): number | undefined {
  const r = GRID.findIndex((row) => row.some((k) => k.idx === idx));
  const at = GRID[r].findIndex((k) => k.idx === idx);
  if (key === 'ArrowLeft' || key === 'ArrowRight') return GRID[r][at + (key === 'ArrowLeft' ? -1 : 1)]?.idx;
  const row = GRID[r + (key === 'ArrowUp' ? -1 : 1)];
  const x = GRID[r][at].x;
  return row?.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)).idx;
}

/** The little display, showing the time as the real one does on its home page. */
function Lcd() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  const two = (n: number) => String(n).padStart(2, '0');
  return (
    <div class="lcd" title="Keyboard screen" style={{ left: pct(SCREEN_AREA.x, UNITS), width: pct(SCREEN_AREA.w, UNITS), top: pct(SCREEN_AREA.row, ROWS), height: pct(SCREEN_AREA.rows, ROWS) }}>
      <div>
        <b>{two(now.getHours())}:{two(now.getMinutes())}:{two(now.getSeconds())}</b>
        <span>{now.getFullYear()}/{two(now.getMonth() + 1)}/{two(now.getDate())}</span>
        <em /><i><u>WIN</u><u>A</u><u>1</u></i>
      </div>
    </div>
  );
}

export function Board({ color, label, selected, pressed, fx = 'static', speed = 3, rainbow, onKey, tested }: Props) {
  // The whole board is one Tab stop; arrow keys move between keys.
  const [stop, setStop] = useState(GRID[0][0].idx);
  const move = (e: KeyboardEvent, idx: number) => {
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    const next = neighbour(idx, e.key);
    if (next !== undefined) (e.currentTarget as Element).closest('.board')?.querySelector<HTMLElement>(`[data-idx="${next}"]`)?.focus();
  };
  const [way, setWay] = useState(saved);
  const pick = (w: Way) => { setWay(w); try { localStorage.setItem(WAY_KEY, w); } catch {} };

  return (
    <>
      <div class={`chassis way-${way}`}>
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
                  if (c && rainbow) c = `hsl(${Math.round((x / UNITS) * 320)} 95% 58%)`;
                  if (c) { style['--glow'] = c; style['--delay'] = `calc(var(--cycle) * ${(phase(fx, x, r) - 2).toFixed(3)})`; }
                  const over = d.idx !== undefined ? label?.(d.idx) : undefined;
                  const legend = LEGENDS[d.code ?? ''] ?? [d.label ?? ''];
                  const cls = ['key', `cap-${group(d)}`, c && 'lit', d.round && 'knob', over && 'mapped', !over && legend.length > 1 && 'dual',
                    d.idx !== undefined && selected?.has(d.idx) && 'sel', d.code && tested?.has(d.code) && 'tested', d.code && pressed?.has(d.code) && 'down'].filter(Boolean).join(' ');
                  return (
                    <button class={cls} style={style} disabled={d.idx === undefined} title={d.label} aria-label={over ? `${d.label || 'Space'}, sends ${over}` : d.label || 'Space'}
                      data-idx={d.idx} tabIndex={onKey && d.idx === stop ? 0 : -1} aria-pressed={selected && d.idx !== undefined ? selected.has(d.idx) : undefined}
                      onFocus={() => { if (d.idx !== undefined) setStop(d.idx); }}
                      onKeyDown={onKey && d.idx !== undefined ? (e) => move(e, d.idx!) : undefined}
                      // Enter and Space arrive as a click with no mouse press behind it.
                      onClick={(e) => { if (e.detail === 0 && d.idx !== undefined) onKey?.(d.idx, false); }}
                      onPointerDown={(e) => { (e.currentTarget as Element).releasePointerCapture?.(e.pointerId); if (d.idx !== undefined) onKey?.(d.idx, false); }}
                      onPointerEnter={(e) => { if (e.buttons === 1 && d.idx !== undefined) onKey?.(d.idx, true); }}>
                      {!d.round && <span>{over ? over : legend.map((t) => <span>{t}</span>)}</span>}
                    </button>
                  );
                })}
              </div>
            );
          })}
          <div class="strip" style={{ left: pct(15, UNITS), top: pct(1.12, ROWS), height: pct(1.76, ROWS) }} />
          <Lcd />
        </div>
      </div>
      <div class="ways" role="radiogroup" aria-label="Keyboard colour">
        {WAYS.map(([id, name]) => (
          <button role="radio" aria-checked={id === way} class={id === way ? 'on' : ''} onClick={() => pick(id)}><i class={`dot ${id}`} />{name}</button>
        ))}
      </div>
    </>
  );
}
