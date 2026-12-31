#pragma once
#include <cmath>
#include <algorithm>
#include <array>

namespace minilogue_xd {

enum class LfoWave : int { Square = 0, Triangle = 1, Saw = 2 };
enum class LfoMode : int { OneShot = 0, Normal = 1, BPM = 2 };
enum class LfoTarget : int { Pitch = 0, Shape = 1, Cutoff = 2 };

class LFO {
public:
    void setSampleRate(float sr) noexcept {
        sampleRate_ = std::max(8000.0f, sr);
        invSr_ = 1.0f / sampleRate_;
    }

    void reset(bool isOneShot = false) noexcept {
        phase_ = 0.0f;
        oneShotDone_ = false;
        (void)isOneShot;
    }

    float process(LfoWave wave, LfoMode mode, float rateNorm, float tempoBpm) noexcept {
        float freqHz = 1.0f;
        if (mode == LfoMode::BPM) {
            static constexpr std::array<float, 11> kDivisions = {
                0.25f, 0.3333f, 0.5f, 0.6667f, 1.0f, 1.5f, 2.0f, 3.0f, 4.0f, 6.0f, 8.0f
            };
            const int idx = std::clamp(static_cast<int>(rateNorm * 10.99f), 0, 10);
            freqHz = (tempoBpm / 60.0f) * kDivisions[idx];
        } else {
            // Documented range: 0.05 Hz to 28 Hz
            freqHz = 0.05f * std::pow(560.0f, std::clamp(rateNorm, 0.0f, 1.0f));
        }

        if (mode == LfoMode::OneShot && oneShotDone_) {
            return 0.0f;
        }

        phase_ += freqHz * invSr_;
        if (mode == LfoMode::OneShot && phase_ >= 0.5f) {
            phase_ = 0.5f;
            oneShotDone_ = true;
            return 0.0f;
        }
        if (phase_ >= 1.0f) {
            phase_ -= 1.0f;
        }

        switch (wave) {
            case LfoWave::Square:   return (phase_ < 0.5f) ? 1.0f : -1.0f;
            case LfoWave::Triangle: return (phase_ < 0.5f) ? (4.0f * phase_ - 1.0f) : (3.0f - 4.0f * phase_);
            case LfoWave::Saw:
            default:                return 1.0f - 2.0f * phase_;
        }
    }

private:
    float sampleRate_ = 48000.0f;
    float invSr_ = 1.0f / 48000.0f;
    float phase_ = 0.0f;
    bool oneShotDone_ = false;
};

} // namespace minilogue_xd
