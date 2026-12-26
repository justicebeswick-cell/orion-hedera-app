import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.orionhedera.orion',
  appName: 'Orion',
  webDir: 'dist-native',
  android: { webContentsDebuggingEnabled: false, allowMixedContent: false },
  ios: {
    webContentsDebuggingEnabled: false,
    contentInset: 'never',
    scrollEnabled: true
  }
};

export default config;
