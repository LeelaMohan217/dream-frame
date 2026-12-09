import { CheckCheck } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionRow } from '@/components/alerts/action-row';
import { ActivityRow } from '@/components/alerts/activity-row';
import { FilterPills } from '@/components/ui/filter-pills';
import { IconButton, Surface } from '@/components/ui/primitives';
import { ScreenHeader } from '@/components/ui/screen-header';
import { Text } from '@/components/ui/text';
import { Space } from '@/constants/theme';
import { activity as sampleActivity, bookings, joinRequests, memberName, today, type Activity } from '@/data/sample';
import { useStudio } from '@/data/store';
import { useMe } from '@/data/session';
import { useTheme } from '@/hooks/use-theme';
import { actionItems } from '@/lib/attention';
import { relativeDay, time } from '@/lib/format';

type Filter = 'all' | 'action' | 'activity';

/** The signed-in member, until there is a session. */

/** Activity grouped under Today / Yesterday / a date, newest first. */
function groupByDay(items: Activity[]) {
  const groups: { day: string; items: Activity[] }[] = [];
  for (const a of items) {
    const day = a.at.slice(0, 10);
    const g = groups.find((x) => x.day === day);
    if (g) g.items.push(a);
    else groups.push({ day, items: [a] });
  }
  return groups;
}

export default function AlertsScreen() {
  const ME = useMe().member?.id;
  useStudio();
  const theme = useTheme();
  const [filter, setFilter] = useState<Filter>('all');
  const [activity, setActivity] = useState(sampleActivity);

  const actions = actionItems(bookings, joinRequests, today);
  const unread = activity.filter((a) => a.unread).length;
  const groups = groupByDay([...activity].sort((a, b) => b.at.localeCompare(a.at)));

  const showActions = filter !== 'activity';
  const showActivity = filter !== 'action';

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.background }}>
      <ScreenHeader
        title="Alerts"
        right={
          unread ? (
            <IconButton
              icon={CheckCheck}
              label="Mark all as read"
              onPress={() => setActivity((xs) => xs.map((a) => ({ ...a, unread: false })))}
            />
          ) : null
        }
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <FilterPills
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'action', label: 'Needs action', count: actions.length },
            { value: 'activity', label: 'Activity', count: unread },
          ]}
        />

        {showActions ? (
          <>
            <Text variant="caption" tone="textSecondary" style={styles.label}>
              NEEDS ACTION
            </Text>
            {actions.length ? (
              <Surface style={styles.list}>
                {actions.map((item, i) => (
                  <ActionRow key={item.id} item={item} last={i === actions.length - 1} />
                ))}
              </Surface>
            ) : (
              <Surface>
                <Text tone="textSecondary">Nothing needs you right now.</Text>
              </Surface>
            )}
          </>
        ) : null}

        {showActivity
          ? groups.map((g) => (
              <View key={g.day}>
                <Text variant="caption" tone="textSecondary" style={styles.label}>
                  {relativeDay(g.day, today).toUpperCase()}
                </Text>
                <Surface style={styles.list}>
                  {g.items.map((a, i) => (
                    <ActivityRow
                      key={a.id}
                      item={a}
                      actorName={a.actor === ME ? 'You' : a.actor ? memberName(a.actor).split(' ')[0] : undefined}
                      time={time(a.at.slice(11, 16))}
                      last={i === g.items.length - 1}
                    />
                  ))}
                </Surface>
              </View>
            ))
          : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Space.xl, paddingBottom: Space.xxl * 2 },
  label: { letterSpacing: 0.6, fontSize: 11, marginTop: Space.xl, marginBottom: Space.sm, marginLeft: 4 },
  list: { paddingVertical: Space.xs },
});
