// Runs the app's SubjectDetector outside Safari, so the live tests can use the real thing.
// Reads one base64 JPEG per line and answers each with one line of JSON.
import Foundation

while let line = readLine() {
    do {
        guard let image = Data(base64Encoded: line) else { throw SubjectDetector.Failure.unreadableImage }
        let subjects = try SubjectDetector.findSubjects(inJPEG: image)
        print(String(decoding: try JSONEncoder().encode(subjects), as: UTF8.self))
    } catch {
        FileHandle.standardError.write(Data("\(error)\n".utf8))
        print("[]")
    }
    fflush(stdout)
}
