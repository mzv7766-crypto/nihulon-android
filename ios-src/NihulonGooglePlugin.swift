// Google sign-in from inside the iPhone app.
// Same JS API as the Android plugin: NihulonGoogle.signIn({ nonce }) -> { idToken }.
// Uses Apple's sign-in sheet (ASWebAuthenticationSession) with the app's own iOS OAuth client
// (Info.plist key NihulonGoogleIOSClientId) and PKCE, so no client secret is needed in the app.
// The web app sends the ID token to the server, which checks it.
import Foundation
import Capacitor
import AuthenticationServices
import CryptoKit
import UIKit

@objc(NihulonGooglePlugin)
public class NihulonGooglePlugin: CAPPlugin, CAPBridgedPlugin, ASWebAuthenticationPresentationContextProviding {
    public let identifier = "NihulonGooglePlugin"
    public let jsName = "NihulonGoogle"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise)
    ]

    private var session: ASWebAuthenticationSession?
    private static let suffix = ".apps.googleusercontent.com"

    @objc func signIn(_ call: CAPPluginCall) {
        guard let nonce = call.getString("nonce"), !nonce.isEmpty else {
            call.reject("MissingArguments")
            return
        }
        guard let clientId = Bundle.main.object(forInfoDictionaryKey: "NihulonGoogleIOSClientId") as? String,
              clientId.hasSuffix(NihulonGooglePlugin.suffix) else {
            call.reject("NotConfigured: no iOS Google client id in this build")
            return
        }
        let prefix = String(clientId.dropLast(NihulonGooglePlugin.suffix.count))
        let scheme = "com.googleusercontent.apps." + prefix
        let redirect = scheme + ":/oauth2redirect"
        let verifier = NihulonGooglePlugin.randomString(64)
        let challenge = NihulonGooglePlugin.base64url(Data(SHA256.hash(data: Data(verifier.utf8))))
        let state = NihulonGooglePlugin.randomString(24)

        var comps = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
        comps.queryItems = [
            URLQueryItem(name: "client_id", value: clientId),
            URLQueryItem(name: "redirect_uri", value: redirect),
            URLQueryItem(name: "response_type", value: "code"),
            URLQueryItem(name: "scope", value: "openid email profile"),
            URLQueryItem(name: "code_challenge", value: challenge),
            URLQueryItem(name: "code_challenge_method", value: "S256"),
            URLQueryItem(name: "state", value: state),
            URLQueryItem(name: "nonce", value: nonce),
            URLQueryItem(name: "prompt", value: "select_account")
        ]
        guard let authURL = comps.url else {
            call.reject("BadURL")
            return
        }

        DispatchQueue.main.async {
            let s = ASWebAuthenticationSession(url: authURL, callbackURLScheme: scheme) { [weak self] url, error in
                self?.session = nil
                if let err = error as? ASWebAuthenticationSessionError, err.code == .canceledLogin {
                    call.reject("Canceled")
                    return
                }
                if let error = error {
                    call.reject("AuthError: " + error.localizedDescription)
                    return
                }
                guard let url = url,
                      let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems else {
                    call.reject("NoCallback")
                    return
                }
                func item(_ name: String) -> String? { items.first(where: { $0.name == name })?.value }
                if let e = item("error") {
                    call.reject(e == "access_denied" ? "Canceled" : "GoogleError: " + e)
                    return
                }
                guard item("state") == state, let code = item("code") else {
                    call.reject("BadState")
                    return
                }
                NihulonGooglePlugin.exchange(code: code, clientId: clientId, redirect: redirect, verifier: verifier) { idToken, err in
                    if let idToken = idToken {
                        call.resolve(["idToken": idToken])
                    } else {
                        call.reject(err ?? "TokenError")
                    }
                }
            }
            s.presentationContextProvider = self
            s.prefersEphemeralWebBrowserSession = false
            self.session = s
            if !s.start() {
                self.session = nil
                call.reject("AuthError: could not open the sign-in window")
            }
        }
    }

    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        return bridge?.viewController?.view.window ?? ASPresentationAnchor()
    }

    private static func exchange(code: String, clientId: String, redirect: String, verifier: String,
                                 done: @escaping (String?, String?) -> Void) {
        var req = URLRequest(url: URL(string: "https://oauth2.googleapis.com/token")!)
        req.httpMethod = "POST"
        req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        let fields = [
            ("code", code), ("client_id", clientId), ("redirect_uri", redirect),
            ("grant_type", "authorization_code"), ("code_verifier", verifier)
        ]
        var allowed = CharacterSet.alphanumerics
        allowed.insert(charactersIn: "-._~")
        req.httpBody = fields
            .map { $0.0 + "=" + ($0.1.addingPercentEncoding(withAllowedCharacters: allowed) ?? "") }
            .joined(separator: "&")
            .data(using: .utf8)
        URLSession.shared.dataTask(with: req) { data, _, error in
            if let error = error {
                done(nil, "TokenError: " + error.localizedDescription)
                return
            }
            guard let data = data,
                  let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
                done(nil, "TokenError: bad response")
                return
            }
            if let idToken = json["id_token"] as? String {
                done(idToken, nil)
            } else {
                done(nil, "TokenError: " + String(describing: json["error"] ?? "no id_token"))
            }
        }.resume()
    }

    private static func randomString(_ length: Int) -> String {
        let chars = Array("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")
        var out = ""
        for _ in 0..<length { out.append(chars[Int.random(in: 0..<chars.count)]) }
        return out
    }

    private static func base64url(_ data: Data) -> String {
        return data.base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }
}
