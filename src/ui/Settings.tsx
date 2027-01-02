import { useEffect, useState } from 'preact/hooks';
import { SLEEP_OPTIONS, type Settings } from '../lib/protocol/s75pro/settings';
import { writeSettings } from '../lib/core/settingsWrite';
import { syncClock, fmtTime } from '../lib/core/clock';
import { S75PRO } from '../lib/devices/layouts/s75pro';
import { Board } from './Board';
import { Slider } from './Lighting';
import { SentState } from './Safety';
import { edit, markSent, parseProfile, useStore, write } from './store';

const FLAGS = [['winLock', 'Lock the Windows key'], ['altF4', 'Block Alt + F4'], ['altTab', 'Block Alt + Tab'], ['fnToggle', 'Fn stays on until pressed again']] as const;

export function SettingsPage() {
  const { profile, conn } = useStore();
  const s = profile.settings;
  const change = (patch: Partial<Settings>) => edit({ settings: { ...s, ...patch } });
  const apply = () => {
    if (!confirm(`The keyboard can't report its current settings, so this replaces all of them with what is shown here, including "Sleep after: ${SLEEP_OPTIONS[s.sleep]}" and key response level ${s.response}. Continue?`)) return;
    write('settings', async (t) => {
      if (!(await writeSettings(t, s))) return 'Sent, but the keyboard did not confirm';
      markSent('settings', s);
    });
  };

  const save = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 's75-profile.json' });
    a.click();
    URL.revokeObjectURL(url);
  };
  const open = async (f?: File) => {
    if (!f) return;
    try { edit(parseProfile(JSON.parse(await f.text()))); } catch { alert('That file is not a profile.'); }
  };

  return (
    <section class="panel tall">
      <div class="card">
        <h3>Behaviour</h3>
        <p class="muted">These are not read from the keyboard. Check each one before applying.</p>
        {FLAGS.map(([k, n]) => <label class="check"><input type="checkbox" checked={s[k]} onChange={(e) => change({ [k]: e.currentTarget.checked })} />{n}</label>)}
        <label class="field"><span>Sleep after</span>
          <select value={s.sleep} onChange={(e) => change({ sleep: +e.currentTarget.value })}>{SLEEP_OPTIONS.map((o, i) => <option value={i}>{o}</option>)}</select>
        </label>
        <Slider label="Key response level" value={s.response} min={1} max={5} onInput={(response) => change({ response })} />
        <button class="primary" disabled={!conn} onClick={apply}>Apply settings</button>
        <SentState section="settings" value={s} />
      </div>
      <div class="card">
        <h3>Clock</h3>
        <button disabled={!conn} onClick={() => write('clock', async (t) => `Clock set to ${fmtTime(await syncClock(t))}`)}>Sync with this PC</button>
        <p class="muted">Syncing returns the keyboard's screen to its home page.</p>
        <h3>Profile</h3>
        <button onClick={save}>Export to file</button>
        <label class="field"><span>Import from file</span><input type="file" accept=".json" onChange={(e) => open(e.currentTarget.files?.[0])} /></label>
        <p class="muted">Importing changes this page only. Apply each section to send it.</p>
      </div>
    </section>
  );
}

// Keys a browser can see: not Fn (it never reaches the PC) and not the knob.
const TESTABLE = S75PRO.rows.flat().flatMap((d) => (d.code && !d.silent && !d.round ? [d.code] : []));

export function TesterPage() {
  const [testing, setTesting] = useState(true);
  const [down, setDown] = useState(new Set<string>());
  const [seen, setSeen] = useState(new Set<string>());
  const [last, setLast] = useState('Press any key');
  useEffect(() => {
    if (!testing) return;
    let escaped = -Infinity;
    const handle = (e: KeyboardEvent) => {
      e.preventDefault();
      setLast(`${e.code}  (${e.type === 'keydown' ? 'down' : 'up'})`);
      setDown((d) => { const n = new Set(d); e.type === 'keydown' ? n.add(e.code) : n.delete(e.code); return n; });
      setSeen((s) => new Set(s).add(e.code));
      // Testing swallows Tab and shortcuts, so there has to be a way out from the keyboard.
      if (e.type === 'keydown' && e.code === 'Escape' && !e.repeat) {
        if (e.timeStamp - escaped < 600) setTesting(false);
        escaped = e.timeStamp;
      }
    };
    const clear = () => setDown(new Set());
    window.addEventListener('keydown', handle);
    window.addEventListener('keyup', handle);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', handle);
      window.removeEventListener('keyup', handle);
      window.removeEventListener('blur', clear);
      clear();
    };
  }, [testing]);
  const done = TESTABLE.filter((c) => seen.has(c)).length;
  return (
    <>
      <section class="stage"><Board pressed={down} tested={seen} /></section>
      <section class="panel">
        <div class="card">
          <h3>{testing ? last : 'Testing paused'}</h3>
          <p class="muted" role="status">{done} of {TESTABLE.length} keys tested. Nothing is sent to the keyboard here.</p>
          <div class="chips">
            <button class="chip" onClick={(e) => { e.currentTarget.blur(); setTesting(!testing); }}>{testing ? 'Pause testing' : 'Resume testing'}</button>
            <button class="chip" disabled={!seen.size} onClick={(e) => { e.currentTarget.blur(); setSeen(new Set()); setLast('Press any key'); }}>Reset</button>
          </div>
          <p class="muted">{testing ? 'Tab and shortcuts are captured while testing. Press Esc twice to get them back.' : 'Your keyboard works normally on this page again.'}</p>
        </div>
      </section>
    </>
  );
}
