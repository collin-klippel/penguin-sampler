import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SamplerProvider } from '../src/store/SamplerContext';
import { COLORS } from '../src/constants/theme';
import { prewarmRecorder } from '../src/audio/Recorder';

export default function RootLayout() {
  useEffect(() => {
    // Pre-warm the recorder at app launch for faster recording start
    prewarmRecorder().catch(() => {
      // Silently handle errors; recording will still work but may be slower
    });
  }, []);

  return (
    <SamplerProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: COLORS.background },
        }}
      />
    </SamplerProvider>
  );
}
