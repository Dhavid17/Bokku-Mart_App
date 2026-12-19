import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { readPass } from '@bokku/shared/pass';
import { live } from '@bokku/shared/server';
import { color } from '@bokku/shared/theme';
import { useStaff } from '@/lib/store';

// Opened by the shopper app on the same phone, so one person can show both sides in a pitch.
// The live app ignores it: a real pass is only ever read by the camera or typed in.
export default function Incoming() {
  const { p } = useLocalSearchParams<{ p?: string }>();
  useEffect(() => {
    if (!live && typeof p === 'string' && readPass(p)) useStaff.setState({ incoming: p });
    // Back to the tabs that are already open, not a second copy of them.
    const t = setTimeout(() => router.dismissTo('/door'), 0);
    return () => clearTimeout(t);
  }, [p]);
  return <View style={{ flex: 1, backgroundColor: color.ink }} />;
}
