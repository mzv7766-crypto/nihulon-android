// Mark location hardware as optional so Play keeps offering the app to
// tablets and other devices without GPS (the location plugin declares it).
import fs from 'node:fs';
import path from 'node:path';

const manifestPath = path.join(process.cwd(), 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
let xml = fs.readFileSync(manifestPath, 'utf8');

if (!xml.includes('xmlns:tools=')) {
  xml = xml.replace('<manifest ', '<manifest xmlns:tools="http://schemas.android.com/tools" ');
}

const features = ['android.hardware.location', 'android.hardware.location.gps', 'android.hardware.location.network'];
const lines = features
  .filter((name) => !xml.includes(`android:name="${name}" android:required="false"`))
  .map((name) => `    <uses-feature android:name="${name}" android:required="false" tools:replace="android:required" />`)
  .join('\n');

// The worker portal asks for the location at check-in (navigator.geolocation), and the
// WebView can only grant it when the app declares these. Foreground only: no background
// location and no location foreground service.
const perms = ['android.permission.ACCESS_COARSE_LOCATION', 'android.permission.ACCESS_FINE_LOCATION']
  .filter((name) => !xml.includes(`android:name="${name}"`))
  .map((name) => `    <uses-permission android:name="${name}" />`)
  .join('\n');

const extra = [lines, perms].filter(Boolean).join('\n');
if (extra) {
  xml = xml.replace('</manifest>', `${extra}\n</manifest>`);
  fs.writeFileSync(manifestPath, xml);
}
console.log('Location hardware marked optional');
