import { useEffect, useState } from 'preact/hooks';
import { SLEEP_OPTIONS, type Settings } from '../lib/protocol/s75pro/settings';
import { writeSettings } from '../lib/core/settingsWrite';
import { syncClock, fmtTime } from '../lib/core/clock';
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

export function TesterPage() {
  const [down, setDown] = useState(new Set<string>());
  const [seen, setSeen] = useState(new Set<string>());
  const [last, setLast] = useState('Press any key');
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      e.preventDefault();
      setLast(`${e.code}  (${e.type === 'keydown' ? 'down' : 'up'})`);
      setDown((d) => { const n = new Set(d); e.type === 'keydown' ? n.add(e.code) : n.delete(e.code); return n; });
      setSeen((s) => new Set(s).add(e.code));
    };
    const clear = () => setDown(new Set());
    window.addEventListener('keydown', handle);
    window.addEventListener('keyup', handle);
    window.addEventListener('blur', clear);
    return () => { window.removeEventListener('keydown', handle); window.removeEventListener('keyup', handle); window.removeEventListener('blur', clear); };
  }, []);
  return (
    <>
      <section class="stage"><Board pressed={down} /></section>
      <section class="panel"><div class="card"><h3>{last}</h3><p class="muted">{seen.size} different keys detected. Nothing is sent to the keyboard here.</p></div></section>
    </>
  );
}
