// App state: the connection, a serial write queue, and everything saved in this browser.
// The keyboard can't report its lighting, keymap, macros or settings, so what is saved
// here is the only record of them.
import { useEffect, useState } from 'preact/hooks';
import { requestKeyboard, restoreKeyboard, withScreen, type Connected } from '../lib/core/hid';
import { stopLive } from '../lib/core/live';
import { MockTransport } from '../lib/transport/mock';
import { dongleBatteryFrame } from '../lib/protocol/s75pro/clock';
import { DEFAULT_LIGHTING, parseLighting, type Lighting } from '../lib/protocol/s75pro/lighting';
import { parseKeyColors, type KeyColors } from '../lib/protocol/s75pro/perkey';
import { parseKeymap, type Keymap } from '../lib/protocol/s75pro/keymap';
import { parseMacros, type Macro } from '../lib/protocol/s75pro/macros';
import { DEFAULT_SETTINGS, parseSettings, type Settings } from '../lib/protocol/s75pro/settings';
import type { Transport } from '../lib/transport/types';

export interface Profile {
  lighting: Lighting;
  colors: KeyColors;
  perKeyBrightness: number;
  base: Keymap;
  fn: Keymap;
  macros: Macro[];
  settings: Settings;
}

const KEY = 's75studio.profile';

export function parseProfile(v: unknown): Profile {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const b = Number(o.perKeyBrightness ?? 5);
  return {
    lighting: parseLighting(o.lighting ?? DEFAULT_LIGHTING),
    colors: parseKeyColors(o.colors),
    perKeyBrightness: Number.isFinite(b) ? Math.min(5, Math.max(0, Math.round(b))) : 5,
    base: parseKeymap(o.base).map,
    fn: parseKeymap(o.fn).map,
    macros: parseMacros(o.macros),
    settings: parseSettings(o.settings ?? DEFAULT_SETTINGS),
  };
}

function load(): Profile {
  try { return parseProfile(JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { return parseProfile({}); }
}

// What was last sent from this browser, per section, to show which changes are still only here.
const SENT = 's75studio.sent';
function loadSent(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(SENT) ?? '{}') ?? {}; } catch { return {}; }
}

export interface State {
  sent: Record<string, string>;
  conn: Connected | null;
  battery: number | null;
  status: { text: string; tone: 'idle' | 'busy' | 'ok' | 'warn' | 'error' };
  profile: Profile;
}

let state: State = { conn: null, battery: null, status: { text: 'Not connected', tone: 'idle' }, profile: load(), sent: loadSent() };
const subs = new Set<() => void>();

export function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
}
export const get = () => state;

export function useStore(): State {
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump((n) => n + 1);
    subs.add(f);
    f();
    return () => void subs.delete(f);
  }, []);
  return state;
}

export function edit(patch: Partial<Profile>) {
  const profile = { ...state.profile, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(profile)); } catch {}
  set({ profile });
}

/** Call after a write succeeds. Demo writes are remembered only until disconnect. */
export function markSent(section: string, value: unknown) {
  const sent = { ...state.sent, [section]: JSON.stringify(value) };
  if (!state.conn?.transport.mock) try { localStorage.setItem(SENT, JSON.stringify(sent)); } catch {}
  set({ sent });
}

const say = (text: string, tone: State['status']['tone']) => set({ status: { text, tone } });
const message = (e: unknown) => (e as Error)?.message ?? String(e);

// ── Write queue ──
// Writes run one at a time. A newer write with the same key replaces one still waiting,
// so dragging a slider never builds up a backlog.
type Job = (t: Transport) => Promise<string | void>;
const pending = new Map<string, Job>();
let draining = false;
// When the keyboard last answered over 2.4 GHz. It can't fall asleep within a few seconds of that.
let awakeAt = 0;
const AWAKE_MS = 5000;

export function write(key: string, job: Job) {
  if (!state.conn) return say('Connect the keyboard first', 'warn');
  pending.set(key, job);
  void drain();
}

async function drain() {
  if (draining) return;
  draining = true;
  while (pending.size) {
    const [key, job] = pending.entries().next().value!;
    pending.delete(key);
    const t = state.conn?.transport;
    if (!t) break;
    say('Sending…', 'busy');
    try {
      await stopLive();
      // A sleeping keyboard drops writes silently; a battery read makes sure it is awake.
      if (t.kind === 'dongle' && Date.now() - awakeAt > AWAKE_MS) await readBattery(t);
      const note = await job(t);
      say(note || (t.kind === 'dongle' ? 'Sent over 2.4 GHz' : 'Saved to keyboard'), 'ok');
    } catch (e) {
      awakeAt = 0;
      say(message(e), 'error');
    }
  }
  draining = false;
}

async function readBattery(t: Transport) {
  const r = await t.request(dongleBatteryFrame(), { quiet: true });
  if (r.length > 3 && r[3] > 0 && r[3] <= 100) set({ battery: r[3] });
  if (r.length) awakeAt = Date.now();
}

// ── Connection ──
async function attach(conn: Connected) {
  await conn.transport.open();
  set({ conn, battery: null });
  say('Connected', 'ok');
  if (conn.transport.kind === 'dongle') await readBattery(conn.transport).catch((e) => say(message(e), 'warn'));
}

export async function connect() {
  try {
    const { conn } = await requestKeyboard();
    if (conn) await attach(conn);
  } catch (e) { say(message(e), 'error'); }
}

export async function reconnect() {
  try {
    const conn = await restoreKeyboard();
    if (conn) await attach(conn);
  } catch (e) { say(message(e), 'error'); }
}

export async function demo(kind: 'usb' | 'dongle') {
  await disconnect();
  const transport = new MockTransport(kind);
  await attach({ transport, device: null as never, model: { id: 'demo', name: 'Demo', transport: kind, vendorId: 0, productId: 0, usagePage: 0, usage: 0 } });
}

export async function grantScreen() {
  const c = state.conn;
  if (!c) return;
  const picked = await navigator.hid.requestDevice({ filters: [{ vendorId: c.model.vendorId, productId: c.model.productId }] });
  set({ conn: { ...(await withScreen(c, picked))! } });
}

export async function disconnect() {
  pending.clear();
  awakeAt = 0;
  await stopLive().catch(() => {});
  await state.conn?.transport.close().catch(() => {});
  set({ conn: null, battery: null, sent: loadSent() });
  say('Not connected', 'idle');
}

// Unplugging the cable or receiver drops the connection.
if ('hid' in navigator) navigator.hid.addEventListener('disconnect', (e) => {
  if (state.conn && e.device === state.conn.device) void disconnect();
});
