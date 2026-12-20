import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.orionhedera.orion',
  appName: 'Orion',
  webDir: 'dist',
  server: {
    url: 'https://orion-hedera.app',
    cleartext: false
  },
  android: { webContentsDebuggingEnabled: false, allowMixedContent: false },
  ios: {
    webContentsDebuggingEnabled: false,
    contentInset: 'never',
    scrollEnabled: true
  }
};

export default config;
