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
        repairSilentPresetParams();
        voices_.prepare(sampleRate_);
        effects_.prepare(sampleRate_);
        smoothedMaster_ = std::clamp(params_.masterLevel, 0.0f, 1.0f);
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

    void allSoundOff() noexcept {
        voices_.allSoundOff();
    }

    void processStereo(float* outL, float* outR, size_t numSamples) noexcept {
        repairSilentPresetParams();
        for (size_t i = 0; i < numSamples; ++i) {
            smoothedMaster_ += (std::clamp(params_.masterLevel, 0.0f, 1.0f) - smoothedMaster_) * 0.0015f;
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
            outL[i] = std::tanh(L * smoothedMaster_ * 1.1f);
            outR[i] = std::tanh(R * smoothedMaster_ * 1.1f);
        }
    }

    std::array<bool, kNumVoices> getActiveVoiceMask() const noexcept {
        return voices_.getActiveMask();
    }

private:
    void repairSilentPresetParams() noexcept {
        if (!std::isfinite(params_.masterLevel) || params_.masterLevel < 0.01f) {
            params_.masterLevel = 0.78f;
        }
        const float mixerSum =
            (std::isfinite(params_.mixVco1) ? params_.mixVco1 : 0.0f) +
            (std::isfinite(params_.mixVco2) ? params_.mixVco2 : 0.0f) +
            (std::isfinite(params_.mixMulti) ? params_.mixMulti : 0.0f);
        if (mixerSum < 0.002f) {
            params_.mixVco1 = 0.85f;
            params_.mixVco2 = 0.62f;
        }
        if (!std::isfinite(params_.cutoff) || params_.cutoff < 0.002f) {
            params_.cutoff = 0.002f;
        }
    }

    float sampleRate_ = 48000.0f;
    SynthParams params_{};
    VoiceManager voices_{};
    StereoEffectsEngine effects_{};
    float smoothedMaster_ = 0.78f;
};

} // namespace minilogue_xd
