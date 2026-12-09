import { useSyncExternalStore } from 'react';
import { useColorScheme as useSystemScheme } from 'react-native';

/** Auto follows the phone; Light and Dark pin it. Set from Profile → Appearance. */
export type Appearance = 'auto' | 'light' | 'dark';

let chosen: Appearance = 'auto';
const listeners = new Set<() => void>();

export function setAppearance(a: Appearance) {
  chosen = a;
  listeners.forEach((l) => l());
}

export function useAppearance(): Appearance {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => chosen,
    () => chosen,
  );
}

export function useColorScheme(): 'light' | 'dark' {
  const system = useSystemScheme();
  const a = useAppearance();
  if (a !== 'auto') return a;
  return system === 'dark' ? 'dark' : 'light';
}
