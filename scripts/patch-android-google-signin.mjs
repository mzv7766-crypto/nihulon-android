// Google sign-in from inside the app (no browser needed): a small Capacitor plugin,
// NihulonGoogle.signIn({ clientId, nonce }) -> { idToken }, built on Android's Credential Manager.
// The web app sends the ID token to the server, which checks it (see the web repo, server/lib/auth.ts).
import fs from 'node:fs';
import path from 'node:path';

const pkgDir = 'android/app/src/main/java/com/base69f37ca4dc4d858f352045a0/app';
const mainActivity = path.join(pkgDir, 'MainActivity.java');
if (!fs.existsSync(mainActivity)) {
  console.error('[google-signin] MainActivity.java not found; run the external-links patch first.');
  process.exit(1);
}

fs.writeFileSync(path.join(pkgDir, 'NihulonGooglePlugin.java'), `package com.base69f37ca4dc4d858f352045a0.app;

import android.os.CancellationSignal;

import androidx.core.content.ContextCompat;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialException;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

@CapacitorPlugin(name = "NihulonGoogle")
public class NihulonGooglePlugin extends Plugin {
    @PluginMethod
    public void signIn(final PluginCall call) {
        String clientId = call.getString("clientId");
        String nonce = call.getString("nonce");
        if (clientId == null || clientId.isEmpty() || nonce == null || nonce.isEmpty()) {
            call.reject("MissingArguments");
            return;
        }
        GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(clientId).setNonce(nonce).build();
        GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(option).build();
        CredentialManager manager = CredentialManager.create(getActivity());
        manager.getCredentialAsync(getActivity(), request, new CancellationSignal(),
            ContextCompat.getMainExecutor(getContext()),
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override
                public void onResult(GetCredentialResponse response) {
                    Credential credential = response.getCredential();
                    if (credential instanceof CustomCredential &&
                            GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                        try {
                            GoogleIdTokenCredential google = GoogleIdTokenCredential.Companion.createFrom(((CustomCredential) credential).getData());
                            JSObject result = new JSObject();
                            result.put("idToken", google.getIdToken());
                            call.resolve(result);
                        } catch (Exception e) {
                            call.reject("BadCredential: " + e.getMessage());
                        }
                    } else {
                        call.reject("UnexpectedCredential");
                    }
                }

                @Override
                public void onError(GetCredentialException e) {
                    call.reject(e.getClass().getSimpleName() + ": " + e.getMessage());
                }
            });
    }
}
`);

let src = fs.readFileSync(mainActivity, 'utf8');
if (!src.includes('registerPlugin(NihulonGooglePlugin.class)')) {
  const at = 'super.onCreate(savedInstanceState);';
  if (!src.includes(at)) { console.error('[google-signin] super.onCreate not found in MainActivity'); process.exit(1); }
  src = src.replace(at, `registerPlugin(NihulonGooglePlugin.class);\n        ${at}`);
  fs.writeFileSync(mainActivity, src);
}

const gradle = 'android/app/build.gradle';
let g = fs.readFileSync(gradle, 'utf8');
if (!g.includes('androidx.credentials:credentials:')) {
  g = g.replace(/dependencies \{/, `dependencies {
    implementation "androidx.credentials:credentials:1.3.0"
    implementation "androidx.credentials:credentials-play-services-auth:1.3.0"
    implementation "com.google.android.libraries.identity.googleid:googleid:1.1.1"`);
  fs.writeFileSync(gradle, g);
}
console.log('[google-signin] plugin added');
