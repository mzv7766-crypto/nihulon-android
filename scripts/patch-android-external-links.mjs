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

    private boolean handleExternalUrl(Uri uri) {
        if (uri == null) return false;

        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase();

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
