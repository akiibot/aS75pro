import { useState } from 'preact/hooks';
import { useStore } from './store';

/** Says whether what is on the page has been sent to the keyboard. */
export function SentState({ section, value }: { section: string; value: unknown }) {
  const last = useStore().sent[section];
  const same = last === JSON.stringify(value);
  return (
    <p class={same ? 'sent' : 'sent pending'} role="status">
      {same ? 'Sent to the keyboard' : last === undefined ? 'Not sent from this browser yet' : 'Changes not sent yet'}
    </p>
  );
}

/**
 * One step of undo after a destructive action. The offer disappears as soon as the
 * value changes again, so undoing never throws away newer work.
 */
export function useUndo(current: unknown) {
  const [last, setLast] = useState<{ label: string; after: string; restore: () => void } | null>(null);
  const offer = (label: string, after: unknown, restore: () => void) => setLast({ label, after: JSON.stringify(after), restore });
  const bar = last && last.after === JSON.stringify(current) && (
    <div class="undo" role="status">
      <span>{last.label}</span>
      <button onClick={() => { last.restore(); setLast(null); }}>Undo</button>
    </div>
  );
  return [offer, bar] as const;
}
