import { useEffect, useState } from 'preact/hooks';

interface InstallEvent extends Event { prompt(): Promise<unknown> }

// The browser fires this early, so catch it at load rather than when the button mounts.
let offer: InstallEvent | null = null;
const subs = new Set<() => void>();
const notify = () => subs.forEach((f) => f());
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e as InstallEvent; notify(); });
window.addEventListener('appinstalled', () => { offer = null; notify(); });

export function Install() {
  const [, bump] = useState(0);
  const [help, setHelp] = useState(false);
  useEffect(() => { const f = () => bump((n) => n + 1); subs.add(f); f(); return () => void subs.delete(f); }, []);
  // Already running as the installed app.
  if (matchMedia('(display-mode: standalone)').matches) return null;

  const click = async () => {
    if (!offer) return setHelp(!help);
    const e = offer;
    offer = null;
    await e.prompt();
  };
  return (
    <div class="install">
      <button onClick={click}>Install app</button>
      {help && !offer && <p class="muted">Your browser isn't offering it right now. In Chrome: ⋮ → Cast, save and share → Install page as app. In Edge: ⋯ → Apps → Install this site as an app. It may already be installed.</p>}
    </div>
  );
}
