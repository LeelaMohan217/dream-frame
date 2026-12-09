import { usePathname } from 'expo-router';
import * as Updates from 'expo-updates';
import { useUpdates } from 'expo-updates';
import { DownloadCloud } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, View } from 'react-native';

import { Button, ListRow, RowIcon, Sheet } from '@/components/ui/kit';
import { Text } from '@/components/ui/text';
import { Space } from '@/constants/theme';
import { applyUpdate, checkForUpdate, versionLabel } from '@/lib/updates';

/**
 * "Update ready · Restart now" as soon as a new version has downloaded.
 *
 * expo-updates checks on every launch and downloads in the background, but
 * only uses what it fetched on the NEXT cold start, and says nothing. This
 * offers the restart straight away instead.
 *
 * Only on the tabs, so it never lands on someone half-way through a booking
 * or a call sheet. "Later" lasts until they leave the app; coming back asks
 * again. Like Roomly, it also looks for a new version while the app is open
 * (every few minutes) and each time it comes back to the front, so a
 * published update pops up without closing the app.
 *
 * Mounted once in the tabs layout. Off on web and in development.
 */
const TABS = new Set(['/', '/schedule', '/bookings', '/team', '/me']);
/** While the app is open, look for a new version this often. */
const POLL_MS = 5 * 60 * 1000;
/** Coming back to the app looks again, unless it looked this recently. */
const RECHECK_MS = 60 * 1000;
/** Lets the screen draw and settle before anything slides up. */
const SHOW_AFTER_MS = 1200;

export function UpdatePrompt() {
  const pathname = usePathname();
  const { isUpdatePending, downloadedUpdate } = useUpdates();
  const [deferred, setDeferred] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const lastCheck = useRef(0);

  useEffect(() => {
    if (!Updates.isEnabled) return;
    // The launch check (checkAutomatically ON_LOAD) has just run.
    lastCheck.current = Date.now();
    let busy = false;
    const look = async () => {
      if (busy) return;
      busy = true;
      lastCheck.current = Date.now();
      try {
        const result = await Updates.checkForUpdateAsync();
        // Downloading flips isUpdatePending, which opens the sheet.
        if (result.isAvailable) await Updates.fetchUpdateAsync();
      } catch {
        // Offline, or a fetch from launch still running: the next look tries again.
      } finally {
        busy = false;
      }
    };
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      setDeferred(null);
      if (Date.now() - lastCheck.current >= RECHECK_MS) void look();
    });
    const poll = setInterval(() => {
      if (AppState.currentState === 'active') void look();
    }, POLL_MS);
    return () => {
      sub.remove();
      clearInterval(poll);
    };
  }, []);

  const updateId = isUpdatePending ? (downloadedUpdate?.updateId ?? 'pending') : null;
  const onTab = TABS.has(pathname);

  useEffect(() => {
    if (!updateId || !onTab || deferred === updateId || open) return;
    const timer = setTimeout(() => setOpen(true), SHOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [updateId, onTab, deferred, open]);

  const later = () => {
    setOpen(false);
    setDeferred(updateId);
  };

  return (
    <Sheet
      visible={open && !!updateId}
      onClose={later}
      title="Update ready"
      subtitle="A new version of Dream Frame has downloaded. Restart to use it — it takes a second.">
      <View style={{ flexDirection: 'row', gap: Space.sm, marginTop: Space.lg }}>
        <Button title="Later" variant="outline" style={{ flex: 1 }} onPress={later} />
        <Button
          title={restarting ? 'Restarting…' : 'Restart now'}
          style={{ flex: 1 }}
          onPress={() => {
            if (restarting) return;
            setRestarting(true);
            void applyUpdate().catch(() => setRestarting(false));
          }}
        />
      </View>
    </Sheet>
  );
}

/** Version and "Check for updates", for the App section of Profile and Me. */
export function UpdateRows({ last }: { last?: boolean }) {
  const { isUpdatePending } = useUpdates();
  const [checking, setChecking] = useState(false);

  async function look() {
    setChecking(true);
    const outcome = await checkForUpdate(isUpdatePending);
    setChecking(false);

    if (outcome.kind === 'downloaded' || outcome.kind === 'pending') {
      Alert.alert(
        'Update ready',
        outcome.kind === 'pending' ? 'A newer version is already downloaded. Restart the app to use it?' : 'Restart the app to use it?',
        [
          { text: 'Later', style: 'cancel' },
          { text: 'Restart now', onPress: () => void applyUpdate() },
        ],
      );
      return;
    }

    const running = `\n\nRunning ${versionLabel()}.`;
    const message =
      outcome.kind === 'none'
        ? `You’re on the latest version.${running}`
        : outcome.kind === 'unavailable'
          ? `This build can’t receive updates.${running}`
          : outcome.kind === 'offline'
            ? `Couldn’t reach the update server. Check your connection and try again.${running}`
            : `No update has been published yet, so this is the newest version.${running}`;
    Alert.alert(outcome.kind === 'offline' ? 'Couldn’t check' : 'Updates', message);
  }

  return (
    <>
      <ListRow
        left={<RowIcon icon={DownloadCloud} />}
        title={checking ? 'Checking…' : 'Check for updates'}
        onPress={checking ? undefined : () => void look()}
        right={
          isUpdatePending ? (
            <Text variant="caption" tone="textSecondary">
              Ready
            </Text>
          ) : undefined
        }
      />
      <ListRow
        last={last}
        title="Version"
        right={
          <Text variant="caption" tone="textSecondary">
            {versionLabel()}
          </Text>
        }
      />
    </>
  );
}
