#pragma once
#include "../VoiceManager/VoiceManager.hpp"
#include "../Effects/EffectsEngine.hpp"
#include <cmath>
#include <algorithm>

namespace minilogue_xd {

// Unified real-time, OS-independent Korg minilogue xd engine shared across
// Web (WASM / AudioWorklet port), Desktop Standalone, VST3, Android, and iOS.
class MinilogueXDEngine {
public:
    void prepare(float sampleRate) {
        sampleRate_ = std::max(8000.0f, sampleRate);
        voices_.prepare(sampleRate_);
        effects_.prepare(sampleRate_);
    }

    SynthParams& params() noexcept { return params_; }
    const SynthParams& params() const noexcept { return params_; }

    void noteOn(int midiNote, float velocity) noexcept {
        voices_.noteOn(midiNote, velocity, params_);
    }

    void noteOff(int midiNote) noexcept {
        voices_.noteOff(midiNote, params_);
    }

    void allNotesOff() noexcept {
        voices_.allNotesOff();
    }

    void processStereo(float* outL, float* outR, size_t numSamples) noexcept {
        const float master = std::clamp(params_.masterLevel, 0.0f, 1.0f);
        for (size_t i = 0; i < numSamples; ++i) {
            float mono = voices_.processSample(params_);
            float L = mono;
            float R = mono;
            effects_.process(
                L, R,
                params_.modFxOn, params_.modFxFamily, params_.modFxSubType, params_.modFxTime, params_.modFxDepth, params_.modFxWet,
                params_.delayOn, params_.delaySubType, params_.delayTime, params_.delayDepth, params_.delayWet, params_.tempo,
                params_.reverbOn, params_.reverbSubType, params_.reverbTime, params_.reverbDepth, params_.reverbWet
            );
            // Master soft limiter to prevent digital clipping
            outL[i] = std::tanh(L * master * 1.1f);
            outR[i] = std::tanh(R * master * 1.1f);
        }
    }

    std::array<bool, kNumVoices> getActiveVoiceMask() const noexcept {
        return voices_.getActiveMask();
    }

private:
    float sampleRate_ = 48000.0f;
    SynthParams params_{};
    VoiceManager voices_{};
    StereoEffectsEngine effects_{};
};

} // namespace minilogue_xd
