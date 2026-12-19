import fs from 'node:fs';
import path from 'node:path';

const candidates = [
  'android/app/src/main/java/com/base69f37ca4dc4d858f352045a0/app/MainActivity.java',
  'android/app/src/main/kotlin/com/base69f37ca4dc4d858f352045a0/app/MainActivity.kt'
];
const file = candidates.find(fs.existsSync);
if (!file) {
  console.error('[external-links] MainActivity not found. Run "npm run android:add" first.');
  process.exit(1);
}

if (file.endsWith('.kt')) {
  console.error('[external-links] Kotlin MainActivity detected; this patch currently expects Capacitor Java.');
  process.exit(1);
}

const source = `package com.base69f37ca4dc4d858f352045a0.app;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {
    private static final String APP_HOST = "nihulon.m-zaida.com";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        WebView webView = getBridge().getWebView();
        handleAuthIntent(getIntent());
        // Extend Capacitor's own client so the native bridge (plugins) keeps working.
        webView.setWebViewClient(new BridgeWebViewClient(getBridge()) {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handleExternalUrl(request.getUrl());
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleExternalUrl(Uri.parse(url));
            }
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleAuthIntent(intent);
    }

    // Google sign-in runs in the phone's browser; the browser sends the user back here with a
    // one-time code, and the session is opened in this app's web view.
    private void handleAuthIntent(Intent intent) {
        if (intent == null) return;
        Uri data = intent.getData();
        if (data == null) return;
        if (!getPackageName().equalsIgnoreCase(data.getScheme()) || !"auth".equalsIgnoreCase(data.getHost())) return;
        String code = data.getQueryParameter("t");
        if (code == null || code.isEmpty() || code.length() > 100) return;
        intent.setData(null);
        final String url = "https://" + APP_HOST + "/api/auth/app/finish?t=" + Uri.encode(code);
        final WebView webView = getBridge().getWebView();
        webView.post(() -> webView.loadUrl(url));
    }

    private boolean handleExternalUrl(Uri uri) {
        if (uri == null) return false;

        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase();

        // Google sign-in started by the app: open it in the browser and tell the server which app
        // to come back to.
        if ("https".equals(scheme) && APP_HOST.equals(host) && "/api/auth/google/login".equals(uri.getPath()) &&
                uri.getQueryParameter("app_login") != null) {
            Uri withApp = uri.buildUpon().appendQueryParameter("app_scheme", getPackageName()).build();
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, withApp));
            } catch (Exception ignored) {
                return false;
            }
            return true;
        }

        // Keep ניהולון (new server) and the old Base44 pages (shipping) inside the WebView.
        if (("http".equals(scheme) || "https".equals(scheme)) &&
                (APP_HOST.equals(host) || "neolon.base44.app".equals(host) || host.endsWith(".base44.app"))) {
            return false;
        }

        // WhatsApp: always hand off to Android instead of trying to render it.
        if ("whatsapp".equals(scheme) || "intent".equals(scheme) ||
                "wa.me".equals(host) || "api.whatsapp.com".equals(host) ||
                "www.whatsapp.com".equals(host)) {
            return launchExternal(uri);
        }

        // tel:, mailto:, sms: and other non-web schemes belong to Android apps.
        if (!"http".equals(scheme) && !"https".equals(scheme)) {
            return launchExternal(uri);
        }

        // Other external web links go to the system browser.
        return launchExternal(uri);
    }

    private boolean launchExternal(Uri uri) {
        try {
            if ("intent".equalsIgnoreCase(uri.getScheme())) {
                Intent intent = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME);
                String fallback = intent.getStringExtra("browser_fallback_url");
                try {
                    startActivity(intent);
                    return true;
                } catch (ActivityNotFoundException ignored) {
                    if (fallback != null && !fallback.isEmpty()) {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(fallback)));
                        return true;
                    }
                    return true;
                }
            }

            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            if ("whatsapp".equalsIgnoreCase(uri.getScheme()) ||
                    "wa.me".equalsIgnoreCase(uri.getHost()) ||
                    "api.whatsapp.com".equalsIgnoreCase(uri.getHost())) {
                intent.setPackage("com.whatsapp");
                try {
                    startActivity(intent);
                    return true;
                } catch (ActivityNotFoundException ignored) {
                    intent.setPackage(null);
                }
            }
            startActivity(intent);
            return true;
        } catch (Exception ignored) {
            return true;
        }
    }
}
`;

fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, source, 'utf8');
console.log(`[external-links] Patched ${file}`);

// The browser comes back to the app at <applicationId>://auth?t=… after Google sign-in.
const manifestPath = 'android/app/src/main/AndroidManifest.xml';
let manifest = fs.readFileSync(manifestPath, 'utf8');
if (!manifest.includes('android:host="auth"')) {
  const filter = `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="\${applicationId}" android:host="auth" />
            </intent-filter>
`;
  const marker = '</intent-filter>';
  const at = manifest.indexOf(marker);
  if (at < 0) { console.error('[external-links] no intent-filter in the manifest'); process.exit(1); }
  manifest = manifest.slice(0, at + marker.length) + filter + manifest.slice(at + marker.length);
  fs.writeFileSync(manifestPath, manifest);
  console.log('[external-links] Added the sign-in return link to the manifest');
}
