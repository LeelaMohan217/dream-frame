import { useRouter } from 'expo-router';
import { Upload } from 'lucide-react-native';

import { Label, List, ListRow, RowIcon } from '@/components/ui/kit';
import { bookings } from '@/data/sample';

/** A studio with no bookings yet: a pointer to adding the ones already taken. */
export function SetupCard() {
  const router = useRouter();
  if (bookings.length) return null;
  return (
    <>
      <Label>Already have bookings?</Label>
      <List>
        <ListRow last left={<RowIcon icon={Upload} />} title="Add them one by one" subtitle="Start with the upcoming shoots" chevron onPress={() => router.push('/booking/new')} />
      </List>
    </>
  );
}
