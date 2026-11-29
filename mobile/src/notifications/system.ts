import {Platform} from 'react-native';
import {Channel, NotificationContent, channels} from './content';

type Expo = typeof import('expo-notifications');

/** Loaded lazily, so a build without the native module still starts. */
function load(): Expo | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy on purpose
    return require('expo-notifications') as Expo;
  } catch {
    return null;
  }
}

const categoryOf = (content: NotificationContent) =>
  content.actions.length > 0
    ? `cs-${content.actions.map(a => a.key).join('-')}`
    : undefined;

/**
 * Creates the four Android channels. Call once at start-up. Returns false
 * when notifications are unavailable or the user has not allowed them.
 */
export async function setupNotifications(): Promise<boolean> {
  const N = load();
  if (!N) {
    return false;
  }
  try {
    N.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    if (Platform.OS === 'android') {
      const importance = {
        max: N.AndroidImportance.MAX,
        high: N.AndroidImportance.HIGH,
        default: N.AndroidImportance.DEFAULT,
        low: N.AndroidImportance.LOW,
      };
      for (const id of Object.keys(channels) as Channel[]) {
        const c = channels[id];
        await N.setNotificationChannelAsync(id, {
          name: c.name,
          importance: importance[c.importance],
          bypassDnd: c.bypassDnd,
        });
      }
    }
    const status = await N.requestPermissionsAsync();
    return status.granted;
  } catch {
    return false;
  }
}

/** Shows a notification now. One with the same id replaces the last. */
export async function showNotification(
  content: NotificationContent,
): Promise<boolean> {
  const N = load();
  if (!N) {
    return false;
  }
  try {
    const category = categoryOf(content);
    if (category) {
      await N.setNotificationCategoryAsync(
        category,
        content.actions.map(a => ({
          identifier: a.key,
          buttonTitle: a.label,
          options: {opensAppToForeground: true},
        })),
      );
    }
    const body = content.expanded ? content.expanded.join('\n') : content.body;
    await N.scheduleNotificationAsync({
      identifier: content.id,
      content: {
        title: content.title,
        body,
        categoryIdentifier: category,
        sticky: content.ongoing,
        data: {channel: content.channel},
      },
      trigger: Platform.OS === 'android' ? {channelId: content.channel} : null,
    });
    return true;
  } catch {
    return false;
  }
}
