import UIKit
import Capacitor

@objc(OrionBridgeViewController)
final class OrionBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(OrionBiometricVault())
    }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        // Keep a single window/bridge. UIKit may already have created one from Main.storyboard.
        let hostWindow = window ?? windowScene.windows.first ?? UIWindow(windowScene: windowScene)
        if !(hostWindow.rootViewController is OrionBridgeViewController) {
            hostWindow.rootViewController = OrionBridgeViewController()
        }
        window = hostWindow
        hostWindow.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
