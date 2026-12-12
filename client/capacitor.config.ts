import type { CapacitorConfig } from '@capacitor/cli';

/**
 * The Android (and later iOS) app: the same React app as the website, built into `dist` and shown in a
 * native web view. Inside the app, data is stored on the phone (see src/native/phone-database.ts).
 */
const config: CapacitorConfig = {
  appId: 'com.anshulnimmala.salarysplit.app',
  appName: 'Salary Split',
  webDir: 'dist',
  plugins: {
    // The page draws under the status and navigation bars; CSS pads with env(safe-area-inset-*).
    SystemBars: { insetsHandling: 'css' },
  },
};

export default config;
