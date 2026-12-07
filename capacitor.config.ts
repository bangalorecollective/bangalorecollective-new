import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.banglorecolletive.app',
  appName: 'Banglore Colletive',
  webDir: 'capacitor-www',
  server: {
    url: 'https://www.bangalorecollective.com/',
    cleartext: true,
    errorPath: 'offline.html',
    allowNavigation: [
      'bangalorecollective.com',
      '*.bangalorecollective.com',
      'www.bangalorecollective.com'
    ]
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 2000,
      backgroundColor: "#FFFFFF",
      showSpinner: false,
      androidScaleType: "CENTER_INSIDE"
    }
  }
};
export default config;
