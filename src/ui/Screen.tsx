import { useEffect, useRef, useState } from 'preact/hooks';
import { uploadScreen } from '../lib/core/screen';
import { SCREEN_H, SCREEN_W, screenImage } from '../lib/protocol/s75pro/screen';
import type { Fit, Rotation, RgbaFrame } from '../lib/media/types';
import { grantScreen, useStore, write } from './store';

export function ScreenPage() {
  const { conn } = useStore();
  const [file, setFile] = useState<File | null>(null);
  const [fit, setFit] = useState<Fit>('cover');
  const [rotate, setRotate] = useState<Rotation>(0);
  const [frames, setFrames] = useState<RgbaFrame[]>([]);
  const [info, setInfo] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!file) return;
    setFrames([]); setInfo('Preparing…');
    const w = new Worker(new URL('../lib/media/worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e) => {
      const { progress, result, error } = e.data;
      if (progress) setInfo(`${progress.stage} ${progress.done}/${progress.total}`);
      else if (error) setInfo(`Couldn't read that file: ${error}`);
      else { setFrames(result.frames); setInfo(`${result.frames.length} frame(s), ${Math.round(result.stats.output.bytes / 1024)} KB`); }
    };
    w.postMessage({ id: 1, input: file, options: { fit, rotate, trimBorders: false } });
    return () => w.terminate();
  }, [file, fit, rotate]);

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, SCREEN_W, SCREEN_H);
    let i = 0, timer = 0;
    const draw = () => {
      const f = frames[i++ % frames.length];
      ctx.putImageData(new ImageData(new Uint8ClampedArray(f.rgba), SCREEN_W, SCREEN_H), 0, 0);
      if (frames.length > 1) timer = window.setTimeout(draw, f.delayMs);
    };
    if (frames.length) draw();
    return () => clearTimeout(timer);
  }, [frames]);

  const usb = conn?.transport.kind === 'usb';
  const upload = () => write('screen', async (t) => {
    await uploadScreen(t, conn!.screen!, screenImage(frames), (d, n) => setInfo(`Uploading ${d}/${n}`));
    setInfo('Done');
    return 'Screen updated';
  });

  return (
    <section class="panel tall">
      <div class={frames.length ? 'card screen-preview' : 'card screen-preview empty'} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer?.files[0]; if (f) setFile(f); }}>
        <div class="bezel"><canvas ref={canvas} width={SCREEN_W} height={SCREEN_H} /></div>
        <p class="muted">{info || 'Drop an image or GIF here'}</p>
      </div>
      <div class="card">
        <h3>Picture</h3>
        <input type="file" accept="image/*" onChange={(e) => setFile(e.currentTarget.files?.[0] ?? null)} />
        <div class="chips">{(['cover', 'contain', 'stretch'] as const).map((f) => <button class={fit === f ? 'chip on' : 'chip'} onClick={() => setFit(f)}>{f}</button>)}</div>
        <button onClick={() => setRotate(((rotate + 90) % 360) as Rotation)}>Rotate 90°</button>
        <button class="primary" disabled={!usb || !conn?.screen || !frames.length} onClick={upload}>Upload to keyboard</button>
        {!usb && <p class="muted">The screen can only be updated over the USB cable.</p>}
        {usb && !conn?.screen && !conn?.transport.mock && <button onClick={grantScreen}>Grant screen access</button>}
        <p class="muted">Uploading replaces the current screen image. The factory animation can be restored with AULA's software.</p>
      </div>
    </section>
  );
}
