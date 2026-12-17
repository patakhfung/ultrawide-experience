import CoreGraphics
import Foundation
import ImageIO
import Vision

/// Something worth keeping in view. Positions are fractions of the frame, from its top left.
struct Subject: Codable {
    enum Kind: String, Codable {
        case face, person, salient
    }

    let kind: Kind
    let x: Double
    let y: Double
    let width: Double
    let height: Double

    init(kind: Kind, visionBox box: CGRect) {
        self.kind = kind
        x = box.minX
        y = 1 - box.maxY // Vision measures from the bottom
        width = box.width
        height = box.height
    }
}

/// Finds the main subjects of a video frame with Apple's Vision framework, on this Mac.
enum SubjectDetector {
    enum Failure: Error {
        case unreadableImage
    }

    private static let minimumConfidence: Float = 0.5

    /// Returns faces if there are any, otherwise people, otherwise whatever draws the eye.
    static func findSubjects(inJPEG data: Data) throws -> [Subject] {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
              let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else {
            throw Failure.unreadableImage
        }
        let handler = VNImageRequestHandler(cgImage: image)

        let faces = VNDetectFaceRectanglesRequest()
        let people = VNDetectHumanRectanglesRequest()
        people.upperBodyOnly = true
        try handler.perform([faces, people])
        let found = subjects(.face, faces.results) + subjects(.person, people.results)
        if let best = found.first {
            return found.filter { $0.kind == best.kind }
        }

        let saliency = VNGenerateAttentionBasedSaliencyImageRequest()
        try handler.perform([saliency])
        return subjects(.salient, saliency.results?.first?.salientObjects)
    }

    private static func subjects(_ kind: Subject.Kind, _ results: [VNDetectedObjectObservation]?) -> [Subject] {
        (results ?? [])
            .filter { $0.confidence >= minimumConfidence }
            .map { Subject(kind: kind, visionBox: $0.boundingBox) }
    }
}
