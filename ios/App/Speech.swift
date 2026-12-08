import AVFoundation
import Foundation

/// Text-to-speech for English words with the voice chosen in Settings (en-US / en-GB).
@MainActor
final class Speech {
    static let shared = Speech()

    private let synthesizer = AVSpeechSynthesizer()
    private var sessionConfigured = false

    func speak(_ text: String, voice: String? = nil) {
        let language = voice ?? SharedSettings.shared.voice
        if synthesizer.isSpeaking {
            synthesizer.stopSpeaking(at: .immediate)
        }
        configureSessionIfNeeded()
        let utterance = AVSpeechUtterance(string: text)
        utterance.voice = AVSpeechSynthesisVoice(language: language) ?? AVSpeechSynthesisVoice(language: "en-US")
        utterance.rate = AVSpeechUtteranceDefaultSpeechRate * 0.9
        synthesizer.speak(utterance)
    }

    /// Play even with the silent switch on, mixed with any audio already playing.
    private func configureSessionIfNeeded() {
        guard !sessionConfigured else { return }
        let session = AVAudioSession.sharedInstance()
        do {
            try session.setCategory(.playback, mode: .spokenAudio, options: [.mixWithOthers])
            try session.setActive(true)
            sessionConfigured = true
        } catch {
            // Speech still works with the default session.
        }
    }
}
