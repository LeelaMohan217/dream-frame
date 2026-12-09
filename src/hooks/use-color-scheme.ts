import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { useColorScheme as useSystemScheme } from 'react-native';

/** Auto follows the phone; Light and Dark pin it. Set from Profile → Appearance. */
export type Appearance = 'auto' | 'light' | 'dark';

const KEY = 'dreamframe.appearance';
let chosen: Appearance = 'auto';
let touched = false;
const listeners = new Set<() => void>();

function apply(a: Appearance) {
  chosen = a;
  listeners.forEach((l) => l());
}

export function setAppearance(a: Appearance) {
  touched = true;
  apply(a);
  void AsyncStorage.setItem(KEY, a).catch(() => {});
}

/** Restore the saved choice at startup. Resolves once it is applied (or on any failure). */
export const appearanceReady: Promise<void> = AsyncStorage.getItem(KEY)
  .then((saved) => {
    if (!touched && (saved === 'light' || saved === 'dark' || saved === 'auto')) apply(saved);
  })
  .catch(() => {});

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
