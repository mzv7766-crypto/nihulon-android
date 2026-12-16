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

if (lines) {
  xml = xml.replace('</manifest>', `${lines}\n</manifest>`);
  fs.writeFileSync(manifestPath, xml);
}
console.log('Location hardware marked optional');
