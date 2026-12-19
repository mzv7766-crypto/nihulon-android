// Android 13+ hides the foreground-service notification ("ניהולון: המשמרת פעילה") unless the
// app holds POST_NOTIFICATIONS at runtime. The location plugin declares it but never asks, so
// the app asks once when it opens.
import fs from 'node:fs';

const mainActivity = 'android/app/src/main/java/com/base69f37ca4dc4d858f352045a0/app/MainActivity.java';
let src = fs.readFileSync(mainActivity, 'utf8');
if (!src.includes('POST_NOTIFICATIONS')) {
  const at = 'super.onCreate(savedInstanceState);';
  if (!src.includes(at)) { console.error('[notifications] super.onCreate not found'); process.exit(1); }
  src = src.replace(at, `${at}
        if (android.os.Build.VERSION.SDK_INT >= 33 &&
                androidx.core.content.ContextCompat.checkSelfPermission(this, "android.permission.POST_NOTIFICATIONS")
                    != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            androidx.core.app.ActivityCompat.requestPermissions(this, new String[] { "android.permission.POST_NOTIFICATIONS" }, 4711);
        }`);
  fs.writeFileSync(mainActivity, src);
}
console.log('[notifications] permission request added');
