#pragma once
#include <cmath>
#include <algorithm>

namespace minilogue_xd {

// Unconditionally stable nonlinear Cytomic TPT/ZDF 2-pole resonant low-pass VCF
// with 3-state analog Drive (0%, 50%, 100%) and Key Tracking (0%, 50%, 100% centered on C4=60).
class AnalogVCF {
public:
    void setSampleRate(float sr) noexcept {
        sampleRate_ = std::max(8000.0f, sr);
        invSr_ = 1.0f / sampleRate_;
    }

    void reset() noexcept {
        ic1eq_ = 0.0f;
        ic2eq_ = 0.0f;
    }

    float process(
        float input,
        float cutoffNorm,
        float resonance,
        int driveSwitch,     // 0: 0%, 1: 50%, 2: 100%
        int keyTrackSwitch,  // 0: 0%, 1: 50%, 2: 100%
        int midiNote,
        float egModOctaves,
        float lfoModOctaves,
        float velocityModOctaves
    ) noexcept {
        // Base cutoff frequency 20 Hz .. 19.5 kHz
        const float baseHz = 20.0f * std::pow(975.0f, std::clamp(cutoffNorm, 0.0f, 1.0f));
        const float keyOct = (static_cast<float>(midiNote) - 60.0f) * (1.0f / 12.0f);
        const float keyAmt = (keyTrackSwitch == 0) ? 0.0f : (keyTrackSwitch == 1 ? 0.5f : 1.0f);

        const float modulatedHz = std::clamp(
            baseHz * std::exp2(keyOct * keyAmt + egModOctaves + lfoModOctaves + velocityModOctaves),
            20.0f,
            sampleRate_ * 0.45f
        );

        const float g = std::tan(3.14159265359f * modulatedHz * invSr_);
        // Damping k in [0.06, 2.0]: lower k = stronger musical resonance
        const float r = std::clamp(resonance, 0.0f, 1.0f);
        const float k = 2.0f - 1.94f * std::pow(r, 0.72f);

        // 3-step Drive stage integrated into input & integrator saturation
        const float driveGain = (driveSwitch == 0) ? 1.0f : (driveSwitch == 1 ? 1.9f : 3.4f);
        const float normComp = (driveSwitch == 0) ? 1.0f : (driveSwitch == 1 ? 1.18f : 1.38f);
        const float v0 = std::tanh(input * driveGain) / normComp;

        const float a1 = 1.0f / (1.0f + g * (g + k));
        const float a2 = g * a1;
        const float a3 = g * a2;

        const float v3 = v0 - ic2eq_;
        const float v1 = a1 * ic1eq_ + a2 * v3;
        const float v2 = ic2eq_ + a2 * ic1eq_ + a3 * v3;

        // Analog soft saturation in state feedback prevents runaway at high resonance/drive
        const float satAmt = (driveSwitch == 0) ? 0.08f : (driveSwitch == 1 ? 0.25f : 0.48f);
        const float next1 = 2.0f * v1 - ic1eq_;
        const float next2 = 2.0f * v2 - ic2eq_;
        ic1eq_ = std::tanh(next1 * (1.0f + satAmt)) / (1.0f + satAmt * 0.65f);
        ic2eq_ = std::tanh(next2 * (1.0f + satAmt * 0.5f)) / (1.0f + satAmt * 0.35f);

        if (std::abs(ic1eq_) < 1e-18f) ic1eq_ = 0.0f;
        if (std::abs(ic2eq_) < 1e-18f) ic2eq_ = 0.0f;

        return v2;
    }

private:
    float sampleRate_ = 48000.0f;
    float invSr_ = 1.0f / 48000.0f;
    float ic1eq_ = 0.0f;
    float ic2eq_ = 0.0f;
};

} // namespace minilogue_xd
