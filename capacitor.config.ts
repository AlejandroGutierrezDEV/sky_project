import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.skyproject.app',
  appName: 'SkyProject',
  webDir: 'dist',
  backgroundColor: '#020617',
  android: {
    backgroundColor: '#020617',
    allowMixedContent: false,
  },
};

export default config;
