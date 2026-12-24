// Push notifications: the short ring, the status-bar icon and the notification channel.
// google-services.json (Firebase) is written by the workflow from a repository secret, never from git.
import fs from 'node:fs';
import { writeShortRing } from './short-ring.mjs';

const res = 'android/app/src/main/res';
fs.mkdirSync(`${res}/raw`, { recursive: true });
writeShortRing(`${res}/raw/nihulon_short.wav`);
fs.mkdirSync(`${res}/drawable`, { recursive: true });
// Android draws the status-bar icon in one colour, so it needs its own simple shape.
fs.writeFileSync(`${res}/drawable/ic_stat_nihulon.xml`, `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp" android:height="24dp" android:viewportWidth="48" android:viewportHeight="48">
    <path android:strokeColor="#FFFFFFFF" android:strokeWidth="4" android:pathData="M14,6h20a4,4 0,0 1,4 4v28a4,4 0,0 1,-4 4H14a4,4 0,0 1,-4 -4V10a4,4 0,0 1,4 -4z"/>
    <path android:strokeColor="#FFFFFFFF" android:strokeWidth="4" android:strokeLineCap="round" android:strokeLineJoin="round" android:pathData="M17,25l5,5 10,-11"/>
</vector>
`);

const manifest = 'android/app/src/main/AndroidManifest.xml';
let xml = fs.readFileSync(manifest, 'utf8');
if (!xml.includes('default_notification_icon')) {
  if (!xml.includes('</application>')) { console.error('[push] </application> not found'); process.exit(1); }
  xml = xml.replace('</application>', `    <meta-data android:name="com.google.firebase.messaging.default_notification_icon" android:resource="@drawable/ic_stat_nihulon" />
        <meta-data android:name="com.google.firebase.messaging.default_notification_channel_id" android:value="nihulon_alerts" />
    </application>`);
  fs.writeFileSync(manifest, xml);
}
console.log(`[push] ready, Firebase file: ${fs.existsSync('android/app/google-services.json') ? 'present' : 'MISSING (notifications stay off in this build)'}`);
