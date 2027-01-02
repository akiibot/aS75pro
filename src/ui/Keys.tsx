import { useEffect, useState } from 'preact/hooks';
import { FN_INDEX, S75PRO } from '../lib/devices/layouts/s75pro';
import { CONSUMER, KEYBOARD, MODS, byCode } from '../lib/protocol/keycodes';
import { MOUSE_ACTIONS, actionLabel, type KeyAction, type Layer } from '../lib/protocol/s75pro/keymap';
import { MAX_MACROS, MODES, MACRO_CAPACITY, macroBytes, tidy, type Macro, type Step } from '../lib/protocol/s75pro/macros';
import { writeKeymap } from '../lib/core/keymapWrite';
import { writeMacros } from '../lib/core/macroWrite';
import { Board } from './Board';
import { SentState, useUndo } from './Safety';
import { edit, markSent, useStore, write } from './store';

const KINDS: [KeyAction['t'], string][] = [['default', 'Default'], ['key', 'Key'], ['media', 'Media'], ['mouse', 'Mouse'], ['macro', 'Macro'], ['disabled', 'Disabled']];

export function KeysPage() {
  const { profile, conn } = useStore();
  const [layer, setLayer] = useState<Layer>('base');
  const [sel, setSel] = useState<number | null>(null);
  const map = profile[layer];
  const action: KeyAction = (sel !== null && map[sel]) || { t: 'default' };
  const name = S75PRO.rows.flat().find((d) => d.idx === sel);

  const assign = (a: KeyAction) => {
    if (sel === null) return;
    const next = { ...map };
    if (a.t === 'default') delete next[sel];
    else next[sel] = a;
    edit({ [layer]: next });
  };
  const start = (t: KeyAction['t']) => assign(
    t === 'key' ? { t, hid: 0x04, mods: 0 } : t === 'media' ? { t, usage: 0xcd } : t === 'mouse' ? { t, id: 1 } :
    t === 'macro' ? { t, index: 0, mode: 0, loops: 1 } : { t });

  const apply = () => {
    const name = layer === 'base' ? 'Base' : 'Fn';
    if (!confirm(`This replaces the whole ${name} layer on the keyboard with what you see here. Keys you haven't changed here go back to default. Continue?`)) return;
    write(`keys-${layer}`, async (t) => {
      await writeKeymap(t, layer, map);
      markSent(layer, map);
    });
  };
  const [offerUndo, undoBar] = useUndo([layer, map]);
  const reset = () => {
    const before = map;
    edit({ [layer]: {} });
    offerUndo('Layer reset to default', [layer, {}], () => edit({ [layer]: before }));
  };

  return (
    <>
      <section class="stage">
        <div class="chips center">
          {(['base', 'fn'] as const).map((x) => <button class={x === layer ? 'chip on' : 'chip'} onClick={() => setLayer(x)}>{x === 'base' ? 'Base layer' : 'Fn layer'}</button>)}
        </div>
        <Board selected={new Set(sel === null ? [] : [sel])} label={(i) => actionLabel(map[i]) || undefined}
          onKey={(i) => i !== FN_INDEX && setSel(i)} />
      </section>
      <section class="panel split">
        <div class="card">
          <h3>{sel === null ? 'Pick a key on the board' : `${name?.label || 'Space'} sends`}</h3>
          {sel !== null && <>
            <div class="chips">{KINDS.map(([t, n]) => <button class={action.t === t ? 'chip on' : 'chip'} onClick={() => start(t)}>{n}</button>)}</div>
            {action.t === 'key' && <>
              <select value={action.hid} onChange={(e) => assign({ ...action, hid: +e.currentTarget.value })}>
                {KEYBOARD.map((k) => <option value={k.hid}>{k.label}</option>)}
              </select>
              <div class="chips">{MODS.map((m) => <button class={action.mods & m.bit ? 'chip on' : 'chip'} onClick={() => assign({ ...action, mods: action.mods ^ m.bit })}>+ {m.label}</button>)}</div>
              <input placeholder="…or click here and press a key" readOnly onKeyDown={(e) => { e.preventDefault(); const k = byCode.get(e.code); if (k) assign({ ...action, hid: k.hid }); }} />
            </>}
            {action.t === 'media' && <select value={action.usage} onChange={(e) => assign({ ...action, usage: +e.currentTarget.value })}>{CONSUMER.map((k) => <option value={k.hid}>{k.label}</option>)}</select>}
            {action.t === 'mouse' && <select value={action.id} onChange={(e) => assign({ ...action, id: +e.currentTarget.value })}>{MOUSE_ACTIONS.map((m) => <option value={m.id}>{m.label}</option>)}</select>}
            {action.t === 'macro' && <>
              <select value={action.index} onChange={(e) => assign({ ...action, index: +e.currentTarget.value })}>
                {(profile.macros.length ? profile.macros : [{ name: 'Macro 1' }]).map((m, i) => <option value={i}>{m.name}</option>)}
              </select>
              <select value={action.mode} onChange={(e) => assign({ ...action, mode: +e.currentTarget.value })}>{MODES.map((m, i) => <option value={i}>{m}</option>)}</select>
              <label class="field"><span>Repeat count</span><input type="number" min="1" max="255" value={action.loops} onChange={(e) => assign({ ...action, loops: Math.min(255, Math.max(1, +e.currentTarget.value || 1)) })} /></label>
            </>}
          </>}
        </div>
        <div class="card">
          <h3>Apply</h3>
          <button class="primary" disabled={!conn} onClick={apply}>Apply {layer === 'base' ? 'Base' : 'Fn'} layer</button>
          <SentState section={layer} value={map} />
          <button disabled={!Object.keys(map).length} onClick={reset}>Reset layer here</button>
          {undoBar}
          <p class="muted">The keyboard can't report its current keys, so this page starts from defaults.{conn?.transport.kind === 'dongle' && ' Remapping over 2.4 GHz is experimental: test the key, and use USB if nothing changed.'}</p>
        </div>
      </section>
    </>
  );
}

function useRecorder(on: boolean, push: (s: Step) => void) {
  useEffect(() => {
    if (!on) return;
    let last = 0;
    const handle = (e: KeyboardEvent) => {
      e.preventDefault();
      const k = byCode.get(e.code);
      if (!k || e.repeat) return;
      if (last) push({ t: 'delay', ms: Math.max(10, Math.round(e.timeStamp - last)) });
      last = e.timeStamp;
      push({ t: e.type === 'keydown' ? 'down' : 'up', hid: k.hid });
    };
    window.addEventListener('keydown', handle, true);
    window.addEventListener('keyup', handle, true);
    return () => { window.removeEventListener('keydown', handle, true); window.removeEventListener('keyup', handle, true); };
  }, [on]);
}

const stepText = (s: Step) =>
  s.t === 'delay' ? `${s.ms} ms` : s.t === 'down' || s.t === 'up' ? `${s.t === 'down' ? '↓' : '↑'} ${KEYBOARD.find((k) => k.hid === s.hid)?.label ?? s.hid}` : `${s.t === 'mdown' ? '↓' : '↑'} mouse ${s.btn}`;

export function MacrosPage() {
  const { profile, conn } = useStore();
  const [at, setAt] = useState(0);
  const [rec, setRec] = useState<Step[] | null>(null);
  const macros = profile.macros;
  const m: Macro | undefined = macros[at];
  useRecorder(rec !== null, (s) => setRec((r) => (r ? [...r, s] : r)));

  const update = (patch: Partial<Macro>) => edit({ macros: macros.map((x, i) => (i === at ? { ...x, ...patch } : x)) });
  const [offerUndo, undoBar] = useUndo(macros);
  // A change to the macros that can be taken back.
  const destroy = (label: string, next: Macro[]) => {
    const before = macros;
    edit({ macros: next });
    offerUndo(label, next, () => edit({ macros: before }));
  };
  const replaceSteps = (label: string, steps: Step[]) => destroy(label, macros.map((x, i) => (i === at ? { ...x, steps } : x)));
  const add = () => { edit({ macros: [...macros, { name: `Macro ${macros.length + 1}`, steps: [] }] }); setAt(macros.length); };
  const remove = () => {
    if (!confirm(`Delete "${m!.name}"? Keys bound to later macros will point to the next one.`)) return;
    destroy('Macro deleted', macros.filter((_, i) => i !== at)); setAt(0);
  };
  const apply = () => {
    if (!confirm('This replaces every macro on the keyboard with the list here. Continue?')) return;
    write('macros', async (t) => {
      await writeMacros(t, macros);
      markSent('macros', macros);
    });
  };

  return (
    <section class="panel tall">
      <div class="card">
        <h3>Macros</h3>
        {macros.map((x, i) => <button class={i === at ? 'chip on' : 'chip'} onClick={() => { setRec(null); setAt(i); }}>{x.name}</button>)}
        <button onClick={add} disabled={macros.length >= MAX_MACROS}>+ New macro</button>
        <p class="muted">{macroBytes(macros)} of {MACRO_CAPACITY} bytes used</p>
        <button class="primary" disabled={!conn || macroBytes(macros) > MACRO_CAPACITY} onClick={apply}>Write all to keyboard</button>
        <SentState section="macros" value={macros} />
      </div>
      <div class="card wide">
        {!m ? <p class="muted">Create a macro, record it, then bind it to a key on the Keys page.</p> : <>
          <input value={m.name} onInput={(e) => update({ name: e.currentTarget.value })} />
          <div class="chips">
            <button class={rec ? 'chip rec' : 'chip'} onClick={(e) => { e.currentTarget.blur(); if (rec) { if (m.steps.length) replaceSteps('Recording replaced the old steps', tidy(rec)); else update({ steps: tidy(rec) }); setRec(null); } else setRec([]); }}>{rec ? '■ Stop recording' : '● Record'}</button>
            <button class="chip" disabled={!m.steps.length} onClick={() => replaceSteps('Steps cleared', [])}>Clear</button>
            <button class="chip" onClick={remove}>Delete macro</button>
          </div>
          <div class="steps">{(rec ?? m.steps).map((s, i) => (
            <button class="step" title="Remove step" onClick={() => !rec && replaceSteps('Step removed', m.steps.filter((_, j) => j !== i))}>{stepText(s)}</button>
          ))}</div>
        </>}
        {undoBar}
      </div>
    </section>
  );
}
