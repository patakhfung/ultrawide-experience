import Cocoa
import SafariServices
import WebKit
import os

private let extensionBundleIdentifier = "com.kahangfung.ultrawide-fill.Extension"
private let logger = Logger(subsystem: "com.kahangfung.ultrawide-fill", category: "app")

/// The app's only window: shows whether the extension is on, and links to Safari's settings.
class ViewController: NSViewController, WKNavigationDelegate, WKScriptMessageHandler {
    @IBOutlet var webView: WKWebView!

    override func viewDidLoad() {
        super.viewDidLoad()
        guard let page = Bundle.main.url(forResource: "Main", withExtension: "html"),
              let resources = Bundle.main.resourceURL else {
            logger.error("Main.html is missing from the app")
            return
        }
        webView.navigationDelegate = self
        webView.configuration.userContentController.add(self, name: "controller")
        webView.loadFileURL(page, allowingReadAccessTo: resources)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        SFSafariExtensionManager.getStateOfSafariExtension(withIdentifier: extensionBundleIdentifier) { state, error in
            guard let isEnabled = state?.isEnabled else {
                // The page already says how to turn the extension on, so leave it as it is.
                logger.error("Could not read the extension's state: \(String(describing: error), privacy: .public)")
                return
            }
            DispatchQueue.main.async {
                webView.evaluateJavaScript("show(\(isEnabled))")
            }
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.body as? String == "open-settings" else { return }
        SFSafariApplication.showPreferencesForExtension(withIdentifier: extensionBundleIdentifier) { error in
            if let error {
                logger.error("Could not open Safari's settings: \(error.localizedDescription, privacy: .public)")
                return
            }
            DispatchQueue.main.async {
                NSApplication.shared.terminate(nil)
            }
        }
    }
}
