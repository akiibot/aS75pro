const PATHS: Record<string, string> = {
  Lighting: 'M12 3v2M5.6 5.6 7 7M3 12h2M19 12h2M17 7l1.4-1.4M12 8a4 4 0 0 1 2.5 7.1V18h-5v-2.9A4 4 0 0 1 12 8ZM10 21h4',
  'Per-key': 'M14 4l6 6-9 9H5v-6l9-9ZM12 6l6 6',
  Keys: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M7 14h10',
  Macros: 'M5 5l8 7-8 7V5ZM17 5v14',
  Screen: 'M7 3h10v18H7zM10 18h4',
  Tester: 'M3 12h4l2-6 4 12 2-6h6',
  Settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
};

export const Icon = ({ name }: { name: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);
