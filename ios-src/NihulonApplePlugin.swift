// Sign in with Apple inside the iPhone app (App Store guideline 4.8: an app that offers Google
// sign-in must also offer Sign in with Apple). JS: NihulonApple.signIn({ nonce }) -> { idToken, givenName, familyName }.
// The web app sends the identity token to the server, which checks it against Apple's public keys.
import Foundation
import Capacitor
import AuthenticationServices
import UIKit

@objc(NihulonApplePlugin)
public class NihulonApplePlugin: CAPPlugin, CAPBridgedPlugin, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    public let identifier = "NihulonApplePlugin"
    public let jsName = "NihulonApple"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise)
    ]

    private var pending: CAPPluginCall?

    @objc func signIn(_ call: CAPPluginCall) {
        guard let nonce = call.getString("nonce"), !nonce.isEmpty else {
            call.reject("MissingArguments")
            return
        }
        DispatchQueue.main.async {
            if let old = self.pending { old.reject("Canceled") }
            self.pending = call
            let request = ASAuthorizationAppleIDProvider().createRequest()
            request.requestedScopes = [.fullName, .email]
            request.nonce = nonce
            let controller = ASAuthorizationController(authorizationRequests: [request])
            controller.delegate = self
            controller.presentationContextProvider = self
            controller.performRequests()
        }
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let call = pending else { return }
        pending = nil
        guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
              let tokenData = credential.identityToken,
              let token = String(data: tokenData, encoding: .utf8) else {
            call.reject("NoToken")
            return
        }
        call.resolve([
            "idToken": token,
            "givenName": credential.fullName?.givenName ?? "",
            "familyName": credential.fullName?.familyName ?? ""
        ])
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        guard let call = pending else { return }
        pending = nil
        if let err = error as? ASAuthorizationError, err.code == .canceled {
            call.reject("Canceled")
        } else {
            call.reject("AppleError: " + error.localizedDescription)
        }
    }

    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        return bridge?.viewController?.view.window ?? ASPresentationAnchor()
    }
}
