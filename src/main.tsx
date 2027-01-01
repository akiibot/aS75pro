import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { hidSupported } from './lib/core/hid';
import { onWakeWait } from './lib/core/wake';
import { LightingPage, PerKeyPage } from './ui/Lighting';
import { KeysPage, MacrosPage } from './ui/Keys';
import { ScreenPage } from './ui/Screen';
import { SettingsPage, TesterPage } from './ui/Settings';
import { Icon } from './ui/icons';
import { Install } from './ui/Install';
import { connect, demo, disconnect, reconnect, useStore } from './ui/store';
import './ui/style.css';

const PAGES = [
  ['Lighting', 'Effects, colour and motion', LightingPage],
  ['Per-key', 'Paint each key its own colour', PerKeyPage],
  ['Keys', 'Choose what every key sends', KeysPage],
  ['Macros', 'Record sequences and bind them to keys', MacrosPage],
  ['Screen', 'Pictures and GIFs for the built-in display', ScreenPage],
  ['Tester', 'Check that every key registers', TesterPage],
  ['Settings', 'Behaviour, clock and profiles', SettingsPage],
] as const;

function App() {
  const { conn, status, battery } = useStore();
  const [page, setPage] = useState(0);
  const [waking, setWaking] = useState(false);
  useEffect(() => { if (hidSupported()) void reconnect(); return onWakeWait(setWaking); }, []);
  const [name, about, Page] = PAGES[page];

  return (
    <div class="app">
      <aside>
        <h1>S75<span>Studio</span></h1>
        <nav>{PAGES.map(([n], i) => <button class={i === page ? 'on' : ''} aria-current={i === page ? 'page' : undefined} onClick={() => setPage(i)}><Icon name={n} />{n}</button>)}</nav>
        <Install />
        <div class={conn ? 'device on' : 'device'}>
          <strong><i />{conn ? (conn.transport.mock ? 'Demo keyboard' : 'AULA S75 Pro') : 'No keyboard'}</strong>
          {conn ? <>
            <span class="muted">{conn.transport.kind === 'usb' ? 'USB cable' : '2.4 GHz wireless'}</span>
            {battery !== null && <>
              <div class="meter"><b style={{ width: `${battery}%` }} class={battery < 20 ? 'low' : ''} /></div>
              <span class="muted">Battery {battery}%</span>
            </>}
            <button onClick={disconnect}>Disconnect</button>
          </> : <span class="muted">Plug in the cable or receiver</span>}
        </div>
      </aside>
      <main>
        <header>
          <div><h2>{name}</h2><p class="muted">{about}</p></div>
          <div class={`status ${waking ? 'warn' : status.tone}`} role="status"><i />{waking ? 'Keyboard asleep — press any key on it' : status.text}</div>
        </header>
        {!hidSupported() && <p class="banner">This browser can't talk to the keyboard. Use Chrome or Edge.</p>}
        {!conn && hidSupported() && (
          <div class="hero">
            <div><strong>Connect your S75 Pro</strong><p class="muted">You can look around first. Nothing is sent until a keyboard is connected.</p></div>
            <button onClick={() => demo('usb')}>Try demo</button>
            <button class="primary" onClick={connect}>Connect keyboard</button>
          </div>
        )}
        <div class="page" key={name}><Page /></div>
      </main>
    </div>
  );
}

render(<App />, document.getElementById('app')!);

// Offline support for the installed app (built version only).
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js');
