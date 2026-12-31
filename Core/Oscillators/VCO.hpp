#pragma once
#include <cmath>
#include <algorithm>
#include <cstdint>

namespace minilogue_xd {

static constexpr double kTwoPi = 6.28318530717958647692;
static constexpr float kPiF = 3.14159265358979323846f;

enum class VcoWave : int {
    Square = 0,
    Triangle = 1,
    Saw = 2
};

// PolyBLEP anti-aliasing correction for discontinuities
inline float polyBlep(float t, float dt) noexcept {
    if (t < dt) {
        t /= dt;
        return t + t - t * t - 1.0f;
    }
    if (t > 1.0f - dt) {
        t = (t - 1.0f) / dt;
        return t * t + t + t + 1.0f;
    }
    return 0.0f;
}

class AnalogVCO {
public:
    void setSampleRate(float sr) noexcept {
        sampleRate_ = std::max(8000.0f, sr);
        invSampleRate_ = 1.0f / sampleRate_;
    }

    void reset(float initialPhase = 0.0f) noexcept {
        phase_ = std::fmod(std::max(0.0f, initialPhase), 1.0f);
        lastWrap_ = false;
    }

    // Processes one sample; returns oscillator output in [-1, 1]
    // sets wrapped=true when master oscillator completes a cycle (used for hard SYNC)
    float process(float freqHz, VcoWave wave, float shape, bool hardSyncReset, float driftCents = 0.0f) noexcept {
        const float driftedFreq = freqHz * std::exp2(driftCents * (1.0f / 1200.0f));
        const float dt = std::clamp(driftedFreq * invSampleRate_, 0.00001f, 0.48f);
        // The public logue SDK exposes Shape with 10-bit resolution.
        const float s = std::clamp(std::round(std::clamp(shape, 0.0f, 1.0f) * 1023.0f) * (1.0f / 1023.0f),
                                  0.0f, 1.0f);

        if (hardSyncReset) {
            phase_ = 0.0f;
        }

        const float prevPhase = phase_;
        phase_ += dt;
        lastWrap_ = false;
        if (phase_ >= 1.0f) {
            phase_ -= 1.0f;
            lastWrap_ = true;
        }
        (void)prevPhase;

        switch (wave) {
            case VcoWave::Square: {
                // Continuous PWM via SHAPE (50% down to ~8% / up to ~92% musical range)
                const float pw = 0.5f - s * 0.41f;
                float out = (phase_ < pw) ? 1.0f : -1.0f;
                out += polyBlep(phase_, dt);
                float t2 = phase_ + (1.0f - pw);
                if (t2 >= 1.0f) t2 -= 1.0f;
                out -= polyBlep(t2, dt);
                return out * 0.9f;
            }
            case VcoWave::Triangle: {
                // Continuous wave folding/asymmetry morph for Triangle SHAPE
                const float tri = (phase_ < 0.5f) ? (4.0f * phase_ - 1.0f) : (3.0f - 4.0f * phase_);
                const float driven = tri * (1.0f + s * 2.2f);
                const float folded = std::sin(driven * (kPiF * 0.5f));
                return tri * (1.0f - s * 0.72f) + folded * (s * 0.72f);
            }
            case VcoWave::Saw:
            default: {
                // Classic PolyBLEP sawtooth + continuous sub-harmonic notch shaping like XD VCO
                float saw = 2.0f * phase_ - 1.0f - polyBlep(phase_, dt);
                if (s > 0.001f) {
                    const float notchPhase = std::fmod(phase_ + 0.5f * (1.0f - s * 0.75f), 1.0f);
                    float pulse = (notchPhase < 0.5f) ? 1.0f : -1.0f;
                    pulse += polyBlep(notchPhase, dt);
                    float p2 = notchPhase + 0.5f;
                    if (p2 >= 1.0f) p2 -= 1.0f;
                    pulse -= polyBlep(p2, dt);
                    saw = saw * (1.0f - s * 0.45f) + std::tanh(saw * (1.0f + s * 1.4f) - pulse * s * 0.55f) * (s * 0.58f);
                }
                return saw * 0.92f;
            }
        }
    }

    bool wrappedThisSample() const noexcept { return lastWrap_; }
    float getPhase() const noexcept { return phase_; }

private:
    float sampleRate_ = 48000.0f;
    float invSampleRate_ = 1.0f / 48000.0f;
    float phase_ = 0.0f;
    bool lastWrap_ = false;
};

} // namespace minilogue_xd
