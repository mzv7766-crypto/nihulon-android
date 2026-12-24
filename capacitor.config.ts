import 'dotenv/config';
import type { CapacitorConfig } from '@capacitor/cli';

const appUrl = process.env.NIHULON_APP_URL || 'https://nihulon.m-zaida.com';

const config: CapacitorConfig = {
  appId: 'com.base69f37ca4dc4d858f352045a0.app',
  appName: 'ניהולון',
  webDir: 'www',
  server: {
    url: appUrl,
    cleartext: false,
    allowNavigation: ['nihulon.m-zaida.com', 'neolon.base44.app', '*.base44.app']
  },
  android: {
    allowMixedContent: false,
    // Keeps background location updates flowing after 5 minutes in the background
    // (see @capacitor-community/background-geolocation README).
    useLegacyBridge: true,
    // Keep the native WebView white while the remote app is loading.
    backgroundColor: '#FFFFFF'
  },
  ios: {
    // Keep the native view white while the remote app is loading.
    backgroundColor: '#FFFFFF',
    contentInset: 'automatic'
  },
  plugins: {
    PushNotifications: {
      // Show and ring also while the app is open.
      presentationOptions: ['sound', 'alert']
    },
    SplashScreen: {
      // The Android launch screen itself must be white.
      backgroundColor: '#FFFFFF',
      launchShowDuration: 900,
      launchAutoHide: true,
      launchFadeOutDuration: 180,
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER',
      showSpinner: false,
      splashFullScreen: false,
      splashImmersive: false
    }
  }
};

export default config;
