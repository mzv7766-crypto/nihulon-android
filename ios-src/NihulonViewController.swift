// Registers the app's own plugins (Google and Apple sign-in) with Capacitor.
import UIKit
import Capacitor

class NihulonViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(NihulonGooglePlugin())
        bridge?.registerPluginInstance(NihulonApplePlugin())
    }
}
