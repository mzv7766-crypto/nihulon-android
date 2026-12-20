// The personal link a worker gets on WhatsApp (https://nihulon.m-zaida.com/portal?worker_id=…)
// opens the ניהולון app directly when it is installed (Android App Links, verified through
// https://nihulon.m-zaida.com/.well-known/assetlinks.json). The app then loads that same page,
// so the first sign-in links the worker's card even on a phone without a browser.
// Run after patch-android-external-links.mjs, which rewrites MainActivity.
import fs from 'node:fs';

const manifest = 'android/app/src/main/AndroidManifest.xml';
let xml = fs.readFileSync(manifest, 'utf8');
if (!xml.includes('android:host="nihulon.m-zaida.com"')) {
  const main = xml.indexOf('android:name=".MainActivity"');
  if (main < 0) { console.error('[app-links] MainActivity not found in manifest'); process.exit(1); }
  const end = xml.indexOf('</intent-filter>', main);
  if (end < 0) { console.error('[app-links] launcher intent-filter not found'); process.exit(1); }
  const at = end + '</intent-filter>'.length;
  xml = xml.slice(0, at) + `
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="nihulon.m-zaida.com" android:pathPrefix="/portal" />
            </intent-filter>` + xml.slice(at);
  fs.writeFileSync(manifest, xml);
}

const mainActivity = 'android/app/src/main/java/com/base69f37ca4dc4d858f352045a0/app/MainActivity.java';
let src = fs.readFileSync(mainActivity, 'utf8');
if (!src.includes('openAppLink(')) {
  const at = 'super.onCreate(savedInstanceState);';
  if (!src.includes(at)) { console.error('[app-links] super.onCreate not found'); process.exit(1); }
  src = src.replace(at, `${at}
        openAppLink(getIntent());`);
  const marker = '    private boolean handleExternalUrl(';
  if (!src.includes(marker)) { console.error('[app-links] handleExternalUrl not found'); process.exit(1); }
  src = src.replace(marker, `    @Override
    protected void onNewIntent(android.content.Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        openAppLink(intent);
    }

    // Loads a verified ניהולון link (only https://nihulon.m-zaida.com/portal…) inside the app.
    private void openAppLink(android.content.Intent intent) {
        if (intent == null || !android.content.Intent.ACTION_VIEW.equals(intent.getAction())) return;
        final Uri uri = intent.getData();
        if (uri == null || !"https".equalsIgnoreCase(uri.getScheme())) return;
        if (!APP_HOST.equalsIgnoreCase(uri.getHost())) return;
        String path = uri.getPath() == null ? "" : uri.getPath();
        if (!path.equals("/portal") && !path.startsWith("/portal/")) return;
        final WebView webView = getBridge() == null ? null : getBridge().getWebView();
        if (webView == null) return;
        webView.postDelayed(() -> webView.loadUrl(uri.toString()), 300);
    }

${marker}`);
  fs.writeFileSync(mainActivity, src);
}
console.log('[app-links] app links added');
