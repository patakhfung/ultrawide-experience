import SafariServices
import os

private let logger = Logger(subsystem: "com.kahangfung.ultrawide-fill", category: "detector")

/// Answers background.js: takes a video frame and returns the subjects found in it.
/// Frames are never stored or sent anywhere.
class SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling {
    private static let largestFrame = 1_000_000 // base64 characters

    func beginRequest(with context: NSExtensionContext) {
        let item = context.inputItems.first as? NSExtensionItem
        let response = NSExtensionItem()
        response.userInfo = [SFExtensionMessageKey: Self.answer(to: item?.userInfo?[SFExtensionMessageKey])]
        context.completeRequest(returningItems: [response], completionHandler: nil)
    }

    private static func answer(to message: Any?) -> [String: Any] {
        guard let image = (message as? [String: Any])?["image"] as? String,
              image.count <= largestFrame,
              let data = Data(base64Encoded: image) else {
            return ["error": "The message did not contain a video frame"]
        }
        do {
            let subjects = try JSONEncoder().encode(SubjectDetector.findSubjects(inJPEG: data))
            return ["subjects": try JSONSerialization.jsonObject(with: subjects)]
        } catch {
            logger.error("Could not read a frame: \(error.localizedDescription, privacy: .public)")
            return ["error": "Could not look for subjects in the video frame"]
        }
    }
}
