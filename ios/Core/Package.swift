// swift-tools-version: 5.9
import PackageDescription

// Pure-Foundation core shared by the app and the Safari extension: FSRS scheduler, extension message protocol,
// queue and stats logic. Builds and tests on Linux (`swift test`), so keep Apple-only frameworks out of here.
let package = Package(
    name: "VocabCore",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [
        .library(name: "VocabCore", targets: ["VocabCore"]),
    ],
    targets: [
        .target(name: "VocabCore"),
        .testTarget(name: "VocabCoreTests", dependencies: ["VocabCore"]),
    ]
)
