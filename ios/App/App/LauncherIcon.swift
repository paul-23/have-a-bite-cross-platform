import UIKit
import Capacitor

final class BiteViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(LauncherIconPlugin())
    }
}

@objc(LauncherIconPlugin)
public final class LauncherIconPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LauncherIconPlugin"
    public let jsName = "LauncherIcon"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "apply", returnType: CAPPluginReturnPromise)
    ]

    @objc func apply(_ call: CAPPluginCall) {
        guard let id = call.getString("id"),
              ["classic", "winter", "bite", "cards", "summer", "halloween"].contains(id) else {
            call.reject("Unknown icon")
            return
        }
        let name: String? = id == "classic" ? nil : "Bite_" + id
        DispatchQueue.main.async {
            let app = UIApplication.shared
            guard app.supportsAlternateIcons else {
                call.reject("Alternate icons unavailable")
                return
            }
            guard app.alternateIconName != name else {
                call.resolve()
                return
            }
            guard app.applicationState == .active else {
                call.reject("Application inactive", "INACTIVE")
                return
            }
            app.setAlternateIconName(name) { error in
                if let error = error {
                    call.reject(error.localizedDescription)
                } else {
                    call.resolve()
                }
            }
        }
    }
}
