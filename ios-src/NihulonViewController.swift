// Registers the app's own plugin (Google sign-in) with Capacitor.
import UIKit
import Capacitor

class NihulonViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(NihulonGooglePlugin())
    }
}
