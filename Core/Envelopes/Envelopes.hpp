#pragma once
#include <cmath>
#include <algorithm>

namespace minilogue_xd {

class AmpADSR {
public:
    enum class Stage { Idle, Attack, Decay, Sustain, Release };

    void setSampleRate(float sr) noexcept { sampleRate_ = std::max(8000.0f, sr); }

    void noteOn(bool retrigger = true) noexcept {
        if (retrigger || stage_ == Stage::Idle || stage_ == Stage::Release) {
            stage_ = Stage::Attack;
        }
    }

    void noteOff() noexcept {
        if (stage_ != Stage::Idle) {
            stage_ = Stage::Release;
        }
    }

    void kill() noexcept {
        stage_ = Stage::Idle;
        level_ = 0.0f;
    }

    float process(float attackNorm, float decayNorm, float sustain, float releaseNorm) noexcept {
        const float aSec = normToTime(attackNorm, 0.002f, 4.5f);
        const float dSec = normToTime(decayNorm, 0.005f, 6.0f);
        const float rSec = normToTime(releaseNorm, 0.006f, 6.5f);
        const float s = std::clamp(sustain, 0.0f, 1.0f);

        switch (stage_) {
            case Stage::Attack: {
                const float coef = 1.0f - std::exp(-2.8f / (aSec * sampleRate_));
                level_ += (1.18f - level_) * coef;
                if (level_ >= 1.0f) {
                    level_ = 1.0f;
                    stage_ = Stage::Decay;
                }
                break;
            }
            case Stage::Decay: {
                const float coef = 1.0f - std::exp(-4.6f / (dSec * sampleRate_));
                level_ += (s - level_) * coef;
                if (std::abs(level_ - s) < 0.0005f) {
                    level_ = s;
                    stage_ = Stage::Sustain;
                }
                break;
            }
            case Stage::Sustain: {
                level_ += (s - level_) * 0.01f;
                break;
            }
            case Stage::Release: {
                const float coef = 1.0f - std::exp(-4.6f / (rSec * sampleRate_));
                level_ -= level_ * coef;
                if (level_ < 0.0004f) {
                    level_ = 0.0f;
                    stage_ = Stage::Idle;
                }
                break;
            }
            case Stage::Idle:
            default:
                level_ = 0.0f;
                break;
        }
        return level_;
    }

    bool isActive() const noexcept { return stage_ != Stage::Idle; }
    bool isReleasing() const noexcept { return stage_ == Stage::Release; }
    float getLevel() const noexcept { return level_; }

private:
    static float normToTime(float n, float minSec, float maxSec) noexcept {
        const float x = std::clamp(n, 0.0f, 1.0f);
        return minSec * std::pow(maxSec / minSec, x);
    }

    float sampleRate_ = 48000.0f;
    Stage stage_ = Stage::Idle;
    float level_ = 0.0f;
};

class ModAD {
public:
    enum class Stage { Idle, Attack, Decay };

    void setSampleRate(float sr) noexcept { sampleRate_ = std::max(8000.0f, sr); }
    void trigger() noexcept { stage_ = Stage::Attack; }
    void reset() noexcept { stage_ = Stage::Idle; level_ = 0.0f; }

    float process(float attackNorm, float decayNorm) noexcept {
        const float aSec = 0.0015f * std::pow(2600.0f, std::clamp(attackNorm, 0.0f, 1.0f));
        const float dSec = 0.004f * std::pow(1500.0f, std::clamp(decayNorm, 0.0f, 1.0f));
        switch (stage_) {
            case Stage::Attack: {
                const float coef = 1.0f - std::exp(-3.0f / (aSec * sampleRate_));
                level_ += (1.15f - level_) * coef;
                if (level_ >= 1.0f) {
                    level_ = 1.0f;
                    stage_ = Stage::Decay;
                }
                break;
            }
            case Stage::Decay: {
                const float coef = 1.0f - std::exp(-4.6f / (dSec * sampleRate_));
                level_ -= level_ * coef;
                if (level_ < 0.0004f) {
                    level_ = 0.0f;
                    stage_ = Stage::Idle;
                }
                break;
            }
            case Stage::Idle:
            default:
                level_ = 0.0f;
                break;
        }
        return level_;
    }

private:
    float sampleRate_ = 48000.0f;
    Stage stage_ = Stage::Idle;
    float level_ = 0.0f;
};

} // namespace minilogue_xd
