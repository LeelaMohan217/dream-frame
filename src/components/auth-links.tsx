import * as Linking from 'expo-linking';
import { useEffect } from 'react';
import { Alert } from 'react-native';

import { PasswordSheet } from '@/components/sheets/account';
import { openAuthLink } from '@/data/session';

/**
 * Email links (confirm account, sign in, reset password, save account) open
 * the app with a session in the URL. This signs in with it, says so if the
 * link was stale, and asks for a password when one is wanted next.
 */
export function AuthLinks() {
  const url = Linking.useLinkingURL();
  useEffect(() => {
    if (!url) return;
    void openAuthLink(url).then((problem) => {
      if (problem) Alert.alert('That link didn’t work', problem);
    });
  }, [url]);
  return <PasswordSheet />;
}
