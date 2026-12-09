import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";

import { Button } from "@/components/ui/kit";
import { Text } from "@/components/ui/text";
import { Font, Radius, Space } from "@/constants/theme";
import { today } from "@/data/sample";
import { useTheme } from "@/hooks/use-theme";
import { tapped } from "@/lib/haptics";
import { addMonths, monthGrid, sameMonth } from "@/lib/schedule";

const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const dayNum = (iso: string) => String(parse(iso).getDate());
const monthTitle = (iso: string) =>
  parse(iso).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
const HEAD = ["M", "T", "W", "T", "F", "S", "S"];

/**
 * A full month calendar that pops up over the screen, for picking any date. Opens on the chosen
 * day's month; ‹ › change month; a dot marks a day that already has a shoot.
 */
export function DatePicker({
  visible,
  value,
  busy,
  title,
  onClose,
  onPick,
}: {
  visible: boolean;
  value: string;
  busy?: (iso: string) => boolean;
  title?: string;
  onClose: () => void;
  onPick: (iso: string) => void;
}) {
  const theme = useTheme();
  const [month, setMonth] = useState(value);
  // Open on the chosen day's month each time (set during render, not in an effect).
  const [opened, setOpened] = useState(visible);
  if (opened !== visible) {
    setOpened(visible);
    if (visible) setMonth(value);
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable
        accessibilityLabel="Close calendar"
        onPress={onClose}
        style={styles.scrim}
      >
        {/* Taps inside the card stay inside. */}
        <Pressable
          onPress={() => {}}
          style={[styles.card, { backgroundColor: theme.background }]}
        >
          {title ? (
            <Text
              variant="caption"
              tone="textSecondary"
              style={{ textAlign: "center", marginBottom: 4 }}
            >
              {title}
            </Text>
          ) : null}
          <View style={styles.monthNav}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              onPress={() => setMonth((m) => addMonths(m, -1))}
              hitSlop={8}
              style={styles.arrow}
            >
              <ChevronLeft size={20} strokeWidth={1.7} color={theme.text} />
            </Pressable>
            <Text variant="title">{monthTitle(month)}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next month"
              onPress={() => setMonth((m) => addMonths(m, 1))}
              hitSlop={8}
              style={styles.arrow}
            >
              <ChevronRight size={20} strokeWidth={1.7} color={theme.text} />
            </Pressable>
          </View>
          <View style={styles.grid}>
            {HEAD.map((h, i) => (
              <Text
                key={i}
                variant="micro"
                tone="textTertiary"
                style={styles.gridHead}
              >
                {h}
              </Text>
            ))}
            {monthGrid(month).map((d) => {
              const on = d === value;
              const inMonth = sameMonth(d, month);
              return (
                <Pressable
                  key={d}
                  accessibilityRole="button"
                  accessibilityLabel={parse(d).toDateString()}
                  onPress={() => {
                    tapped();
                    onPick(d);
                  }}
                  style={[
                    styles.cell,
                    on && { backgroundColor: theme.ink },
                    !on &&
                      d === today && { borderWidth: 1, borderColor: theme.ink },
                  ]}
                >
                  <Text
                    style={{
                      fontFamily: Font.medium,
                      fontSize: 15,
                      color: on
                        ? theme.onInk
                        : !inMonth
                          ? theme.textTertiary
                          : d < today
                            ? theme.textSecondary
                            : theme.text,
                      opacity: inMonth ? 1 : 0.5,
                    }}
                  >
                    {dayNum(d)}
                  </Text>
                  <View
                    style={[
                      styles.dot,
                      {
                        backgroundColor: busy?.(d)
                          ? on
                            ? theme.onInk
                            : theme.ink
                          : "transparent",
                      },
                    ]}
                  />
                </Pressable>
              );
            })}
          </View>
          <View
            style={{ flexDirection: "row", gap: Space.sm, marginTop: Space.lg }}
          >
            <Button
              title="Cancel"
              variant="outline"
              style={{ flex: 1 }}
              onPress={onClose}
            />
            <Button
              title="Today"
              style={{ flex: 1 }}
              onPress={() => onPick(today)}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: "rgba(20,20,20,0.45)",
    justifyContent: "center",
    padding: Space.lg,
  },
  card: {
    borderRadius: Radius.lg,
    padding: Space.lg,
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
  },
  arrow: {
    width: 32,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { width: 5, height: 5, borderRadius: 3 },
  monthNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Space.md,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 4 },
  gridHead: { width: `${100 / 7}%`, textAlign: "center", paddingBottom: 6 },
  cell: {
    width: `${100 / 7}%`,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    borderRadius: 14,
  },
});
