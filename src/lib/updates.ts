import Constants from 'expo-constants';
import * as Updates from 'expo-updates';

import { whenSaved } from '@/data/store';

/**
 * Over-the-air updates, as in Roomly.
 *
 * The installed APK and the JS bundle it runs are two different things: an
 * update published with `eas update --channel production` replaces the bundle
 * without a new APK. Native changes (a new library, app.json plugins) still
 * need a fresh APK, and bumping `version` in app.json starts a new runtime, so
 * older APKs stop receiving updates meant for it.
 */

/** e.g. "0.1.0", or "0.1.0 · update 1a2b3c4d" once a downloaded update is running. */
export function versionLabel(): string {
  const version = Constants.expoConfig?.version ?? '?';
  // isEmbeddedLaunch, not updateId: the bundle inside the APK has an id of its own.
  if (!Updates.isEnabled || Updates.isEmbeddedLaunch || !Updates.updateId) return version;
  return `${version} · update ${Updates.updateId.slice(0, 8)}`;
}

export type CheckOutcome =
  /** expo-updates is off: web, Expo Go or a dev build. */
  | { kind: 'unavailable' }
  | { kind: 'none' }
  | { kind: 'downloaded' }
  /**
   * Already downloaded in the background on launch and waiting for a restart.
   * The server rightly says nothing newer is available, which is the opposite
   * of what the person needs to hear, so it is checked first.
   */
  | { kind: 'pending' }
  /** Reachable but nothing has been published to the channel yet. */
  | { kind: 'nothing-published' }
  | { kind: 'offline' };

/** Ask for an update now. Never restarts on its own: the person decides. */
export async function checkForUpdate(alreadyPending = false): Promise<CheckOutcome> {
  if (!Updates.isEnabled) return { kind: 'unavailable' };
  if (alreadyPending) return { kind: 'pending' };
  try {
    const result = await Updates.checkForUpdateAsync();
    if (!result.isAvailable) return { kind: 'none' };
    await Updates.fetchUpdateAsync();
    return { kind: 'downloaded' };
  } catch (e) {
    const message = (e instanceof Error ? e.message : String(e)).toLowerCase();
    const offline = ['network', 'fetch', 'internet', 'timeout', 'unreachable'].some((w) => message.includes(w));
    return offline ? { kind: 'offline' } : { kind: 'nothing-published' };
  }
}

/**
 * Restart onto the downloaded update. Changes still on their way to the server
 * live only in memory, so the restart waits for them first.
 */
export async function applyUpdate(): Promise<void> {
  await whenSaved();
  await Updates.reloadAsync();
}
