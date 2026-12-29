import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Machine } from '../types/models';

const SCHEDULE_MAP_KEY = 'wc_scheduled_notifications';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function requestNotificationPermission(): Promise<boolean> {
  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) return true;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

async function getScheduleMap(): Promise<Record<string, string>> {
  const raw = await AsyncStorage.getItem(SCHEDULE_MAP_KEY);
  return raw ? (JSON.parse(raw) as Record<string, string>) : {};
}

async function saveScheduleMap(map: Record<string, string>): Promise<void> {
  await AsyncStorage.setItem(SCHEDULE_MAP_KEY, JSON.stringify(map));
}

export async function scheduleMachineServiceReminder(
  machine: Machine,
  daysBefore = 7
): Promise<void> {
  const granted = await requestNotificationPermission();
  if (!granted || machine.status === 'retired') return;

  const map = await getScheduleMap();
  const prevId = map[machine.id];
  if (prevId) {
    await Notifications.cancelScheduledNotificationAsync(prevId).catch(() => undefined);
  }

  const nextDate = new Date(`${machine.next_service_date}T09:00:00`);
  const reminderDate = new Date(nextDate.getTime() - daysBefore * 86400 * 1000);
  if (reminderDate.getTime() <= Date.now()) {
    return;
  }

  const notifId = await Notifications.scheduleNotificationAsync({
    content: {
      title: `Service Reminder: ${machine.name}`,
      body: `${machine.machine_code} is scheduled for servicing on ${machine.next_service_date}.`,
      data: { machineId: machine.id },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: reminderDate,
    },
  });

  map[machine.id] = notifId;
  await saveScheduleMap(map);
}
