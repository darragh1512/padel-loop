import type { CapacitorConfig } from "@capacitor/cli";

// The iPhone app's settings (Capacitor wraps the web app in a real iPhone app).
//
// HOW IT WORKS: the iPhone app opens the live Padel Loop site inside its own
// window, with the phone's features (push notifications, the share sheet)
// switched on. So every website update reaches the iPhone app straight away,
// with no new App Store release, unless the native side itself changes.
//
// appId is the app's permanent ID in Apple's systems and can't be changed after
// the first upload. It should match the company's domain written backwards;
// "ie.padelloop.app" assumes the domain padelloop.ie. Change it before the first
// upload if the domain is different.
const config: CapacitorConfig = {
  appId: "ie.padelloop.app",
  appName: "Padel Loop",
  // A small built-in page, shown only if the live site can't be reached when
  // the app first opens.
  webDir: "native/www",
  server: {
    // The live site. Switch to the custom domain once it's set up.
    url: "https://padel-loop-one.vercel.app",
    // Links to these addresses stay inside the app; anything else opens in Safari.
    allowNavigation: ["padel-loop-one.vercel.app", "padelloop.ie", "*.padelloop.ie"],
  },
  android: {
    // Matches the app's light background while the site loads.
    backgroundColor: "#F2F2F7",
  },
  ios: {
    // The app draws its own space for the notch and home bar (see layout.tsx).
    contentInset: "never",
    // Matches the app's light background while the site loads.
    backgroundColor: "#F2F2F7",
    // Swiping from the left edge goes back, like every iPhone app.
    allowsLinkPreview: false,
  },
  plugins: {
    PushNotifications: {
      // Show a banner, play the sound and update the badge even while the app is open.
      presentationOptions: ["badge", "sound", "alert"],
    },
  },
};

export default config;
