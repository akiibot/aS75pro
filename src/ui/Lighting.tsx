import { useRef, useState } from 'preact/hooks';
import { DIRECTIONS, EFFECTS, dongleLightingFrame, dongleSideLightFrame, hexColor, parseColor, usbLightingPackets, usbSideLightPackets, type Lighting as L } from '../lib/protocol/s75pro/lighting';
import { runUsb } from '../lib/protocol/s75pro/session';
import { donglePerKeyFrames, usbPerKeyPackets, type KeyColors } from '../lib/protocol/s75pro/perkey';
import { readKeyColors } from '../lib/core/readColors';
import { S75PRO } from '../lib/devices/layouts/s75pro';
import { Board, type Fx } from './Board';
import { SentState, useUndo } from './Safety';
import { edit, markSent, useStore, write } from './store';

export function Slider(p: { label: string; value: number; min?: number; max: number; onInput: (v: number) => void }) {
  return (
    <label class="field">
      <span>{p.label}<b>{p.value}</b></span>
      <input type="range" min={p.min ?? 0} max={p.max} value={p.value} style={{ '--p': `${((p.value - (p.min ?? 0)) / (p.max - (p.min ?? 0))) * 100}%` }} onInput={(e) => p.onInput(+e.currentTarget.value)} />
    </label>
  );
}

export const SWATCHES = ['#ff3b30', '#ff9500', '#ffd60a', '#34c759', '#00c7be', '#0a84ff', '#5e5ce6', '#bf5af2', '#ff2d92', '#ffffff'];

export function ColorPick(p: { value: string; onInput: (v: string) => void }) {
  return (
    <div class="swatches">
      {SWATCHES.map((c) => <button class={c === p.value ? 'swatch on' : 'swatch'} style={{ background: c }} title={c} onClick={() => p.onInput(c)} />)}
      <input type="color" value={p.value} onInput={(e) => p.onInput(e.currentTarget.value)} title="Custom colour" />
    </div>
  );
}

// Writes wait until the control has been still for a moment, to spare the keyboard's flash.
function useSettle(ms = 250) {
  const t = useRef<number | undefined>(undefined);
  return (fn: () => void, wait = ms) => { clearTimeout(t.current); t.current = window.setTimeout(fn, wait); };
}

// Effect id → on-screen animation.
const fxOf = (mode: number): Fx =>
  mode === 7 ? 'breath' : mode === 6 || mode === 8 ? 'spectrum' : [10, 11, 12, 16, 18, 19].includes(mode) ? 'wave' :
  [9, 13, 14, 15].includes(mode) ? 'ripple' : [2, 3, 4, 5, 17].includes(mode) ? 'twinkle' : 'static';

export function LightingPage() {
  const { profile, conn } = useStore();
  const l = profile.lighting;
  const settle = useSettle();

  const change = (patch: Partial<L>, wait = 0) => {
    const next = { ...l, ...patch };
    edit({ lighting: next });
    if (conn) settle(() => write('light', async (t) => {
      if (t.kind === 'usb') await runUsb(t, usbLightingPackets(next));
      else await t.request(dongleLightingFrame(next));
    }), wait);
  };
  const side = (code: number) => write('side', async (t) => {
    if (t.kind === 'usb') await runUsb(t, usbSideLightPackets(code));
    else await t.request(dongleSideLightFrame(code));
  });

  const preview = l.mode === 0 || l.brightness === 0 ? undefined : () => (l.rainbow ? 'var(--rainbow)' : hexColor(l.color));

  return (
    <>
      <section class="stage">
        <Board color={preview} fx={fxOf(l.mode)} speed={l.speed} rainbow={l.rainbow} />
        <p class="muted caption">{EFFECTS[l.mode]?.name} · on-screen preview is approximate</p>
      </section>
      <section class="panel">
        <div class="card wide">
          <h3>Effect</h3>
          <div class="effects">
            {EFFECTS.map((e) => <button class={e.id === l.mode ? 'chip on' : 'chip'} onClick={() => change({ mode: e.id })}>{e.name}</button>)}
          </div>
        </div>
        <div class="card">
          <h3>Colour</h3>
          <ColorPick value={hexColor(l.color)} onInput={(v) => change({ color: parseColor(v), rainbow: false }, SWATCHES.includes(v) ? 0 : 250)} />
          <label class="check"><input type="checkbox" checked={l.rainbow} onChange={(e) => change({ rainbow: e.currentTarget.checked })} />Cycle through colours</label>
        </div>
        <div class="card">
          <h3>Motion</h3>
          <Slider label="Brightness" value={l.brightness} max={5} onInput={(brightness) => change({ brightness }, 250)} />
          <Slider label="Speed" value={l.speed} max={5} onInput={(speed) => change({ speed }, 250)} />
          <div class="segment">
            {DIRECTIONS.map((d, i) => <button class={i === l.direction ? 'on' : ''} title={d} aria-label={d} onClick={() => change({ direction: i })}>{'←→↑↓'[i]}</button>)}
          </div>
        </div>
        <div class="card">
          <h3>Side and bottom lights</h3>
          <div class="chips"><button class="chip" onClick={() => side(0x20)}>On</button><button class="chip" onClick={() => side(0x24)}>Off</button></div>
          <p class="muted">Experimental: these buttons don't work on every S75 Pro. The keyboard's own shortcuts:</p>
          <p class="muted">Side and bottom: Fn + Right Shift (effect), Fn + / (colour, in effect 3), Fn + Right Alt (brightness), Fn + Right Ctrl (speed).<br />Top light bar: Fn + Z.</p>
        </div>
      </section>
    </>
  );
}

export function PerKeyPage() {
  const { profile, conn } = useStore();
  const [brush, setBrush] = useState('#0a84ff');
  const [erase, setErase] = useState(false);
  const colors = profile.colors;
  // Latest colours, so a fast drag doesn't paint onto a stale copy.
  const latest = useRef(colors);
  latest.current = colors;

  const put = (next: KeyColors) => { latest.current = next; edit({ colors: next }); };
  const paint = (idx: number) => {
    const next = { ...latest.current };
    if (erase) delete next[idx];
    else next[idx] = parseColor(brush);
    put(next);
  };
  const [offerUndo, undoBar] = useUndo(colors);
  const fill = (c?: string) => {
    const before = latest.current;
    const next: KeyColors = c ? Object.fromEntries(S75PRO.rows.flat().filter((d) => d.idx !== undefined).map((d) => [d.idx!, parseColor(c)])) : {};
    put(next);
    offerUndo(c ? 'Filled all keys' : 'Cleared all keys', next, () => put(before));
  };

  const apply = () => {
    const { colors: c, perKeyBrightness: b } = profile;
    write('perkey', async (t) => {
      if (t.kind === 'usb') await runUsb(t, usbPerKeyPackets(c, b));
      else for (const f of donglePerKeyFrames(c, b)) await t.request(f);
      markSent('perkey', [c, b]);
    });
  };
  const readBack = () => write('read', async (t) => {
    const keep = new Set(S75PRO.rows.flat().flatMap((d) => (d.idx === undefined ? [] : [d.idx])));
    put(await readKeyColors(t, keep));
    return 'Loaded colours from keyboard';
  });

  return (
    <>
      <section class="stage"><Board color={(i) => (colors[i] ? hexColor(colors[i]) : undefined)} onKey={paint} /></section>
      <section class="panel">
        <div class="card">
          <h3>Brush</h3>
          <ColorPick value={brush} onInput={(v) => { setBrush(v); setErase(false); }} />
          <div class="chips">
            <button class={erase ? 'chip on' : 'chip'} onClick={() => setErase(!erase)}>Eraser</button>
            <button class="chip" onClick={() => fill(brush)}>Fill all</button>
            <button class="chip" onClick={() => fill()}>Clear</button>
          </div>
          <p class="muted">Click or drag across keys to paint.</p>
          {undoBar}
        </div>
        <div class="card">
          <h3>Apply</h3>
          <Slider label="Brightness" value={profile.perKeyBrightness} max={5} onInput={(perKeyBrightness) => edit({ perKeyBrightness })} />
          <button class="primary" disabled={!conn} onClick={apply}>Apply to keyboard</button>
          <SentState section="perkey" value={[colors, profile.perKeyBrightness]} />
          <button disabled={!conn || conn.transport.kind !== 'usb'} onClick={readBack}>Load from keyboard (USB)</button>
        </div>
      </section>
    </>
  );
}
