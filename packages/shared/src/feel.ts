import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const on = Platform.OS !== 'web';
export const tick = () => { if (on) void Haptics.selectionAsync(); };
export const thud = () => { if (on) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); };
export const done = () => { if (on) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); };

// A swipe between tabs must never also count as a tap on what was under the finger.
let swipedAt = 0;
export const markSwipe = () => { swipedAt = Date.now(); };
export const justSwiped = () => Date.now() - swipedAt < 250;
