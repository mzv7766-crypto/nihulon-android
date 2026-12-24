// iPhone version of ניהולון: Info.plist texts, background location, the app's own
// Google sign-in plugin, the app icon. Run after `npx cap add ios`.
// The iOS Google client id comes from the env var IOS_GOOGLE_CLIENT_ID (not a secret).
import fs from 'node:fs';
import path from 'node:path';
import { writeShortRing } from './short-ring.mjs';

const appDir = path.join('ios', 'App', 'App');
const plistPath = path.join(appDir, 'Info.plist');
if (!fs.existsSync(plistPath)) {
  console.error('[ios] ios/App/App/Info.plist not found; run `npx cap add ios` first.');
  process.exit(1);
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
let plist = fs.readFileSync(plistPath, 'utf8');
const setKey = (key, valueXml) => {
  const re = new RegExp(`\\s*<key>${key}</key>\\s*(<string>[^<]*</string>|<array>[\\s\\S]*?</array>|<true/>|<false/>)`);
  plist = plist.replace(re, '');
  const end = plist.lastIndexOf('</dict>');
  plist = plist.slice(0, end) + `\t<key>${key}</key>\n\t${valueXml}\n` + plist.slice(end);
};

setKey('CFBundleDisplayName', '<string>ניהולון</string>');
setKey('CFBundleDevelopmentRegion', '<string>he</string>');
setKey('NSLocationWhenInUseUsageDescription',
  `<string>${esc('ניהולון משתמש במיקום כדי לרשום כניסה ויציאה מהמשמרת, ובזמן משמרת כדי להציג למנהל איפה אתה.')}</string>`);
setKey('NSLocationAlwaysAndWhenInUseUsageDescription',
  `<string>${esc('בזמן משמרת המיקום ממשיך להתעדכן גם כשהמסך כבוי. המעקב נעצר כשאתה לוחץ יציאה.')}</string>`);
setKey('UIBackgroundModes', '<array>\n\t\t<string>location</string>\n\t</array>');
setKey('ITSAppUsesNonExemptEncryption', '<false/>');
const iosClient = (process.env.IOS_GOOGLE_CLIENT_ID || '').trim();
setKey('NihulonGoogleIOSClientId', `<string>${esc(iosClient)}</string>`);
fs.writeFileSync(plistPath, plist);
console.log(`[ios] Info.plist patched (Google iOS client: ${iosClient ? 'set' : 'NOT SET, in-app Google sign-in will say so'})`);

// The app's own Swift files (added to the Xcode target by scripts/add-ios-files.rb).
for (const f of ['NihulonGooglePlugin.swift', 'NihulonApplePlugin.swift', 'NihulonViewController.swift', 'App.entitlements']) {
  fs.copyFileSync(path.join('ios-src', f), path.join(appDir, f));
}

// Push notifications: the short ring, and Apple's device address handed to the plugin.
writeShortRing(path.join(appDir, 'nihulon_short.wav'));
const delegatePath = path.join(appDir, 'AppDelegate.swift');
let delegate = fs.readFileSync(delegatePath, 'utf8');
if (!delegate.includes('capacitorDidRegisterForRemoteNotifications')) {
  const end = delegate.lastIndexOf('}');
  delegate = `${delegate.slice(0, end)}
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }
}
`;
  fs.writeFileSync(delegatePath, delegate);
}

// Use our view controller so the Google plugin is registered.
const sbPath = path.join(appDir, 'Base.lproj', 'Main.storyboard');
let sb = fs.readFileSync(sbPath, 'utf8');
const before = sb;
sb = sb.replace(/customClass="CAPBridgeViewController" customModule="Capacitor"/,
  'customClass="NihulonViewController" customModule="App" customModuleProvider="target"');
if (sb === before && !sb.includes('NihulonViewController')) {
  console.error('[ios] Main.storyboard: CAPBridgeViewController not found');
  process.exit(1);
}
fs.writeFileSync(sbPath, sb);

// App icon: one 1024x1024 image (Xcode makes the other sizes).
const iconSet = path.join(appDir, 'Assets.xcassets', 'AppIcon.appiconset');
for (const f of fs.readdirSync(iconSet)) if (f.endsWith('.png')) fs.unlinkSync(path.join(iconSet, f));
fs.copyFileSync(path.join('assets', 'ios-icon-1024.png'), path.join(iconSet, 'AppIcon-1024.png'));
fs.writeFileSync(path.join(iconSet, 'Contents.json'), JSON.stringify({
  images: [{ filename: 'AppIcon-1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }],
  info: { author: 'xcode', version: 1 }
}, null, 2));
console.log('[ios] storyboard, Swift files and icon done');
