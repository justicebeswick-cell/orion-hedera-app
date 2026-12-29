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
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 2800,
      launchFadeOutDuration: 0,
      backgroundColor: '#000000',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true
    }
  }
};

export default config;
