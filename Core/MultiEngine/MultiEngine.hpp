#pragma once
#include <cmath>
#include <cstdint>
#include <algorithm>
#include <array>

namespace minilogue_xd {

enum class MultiMode : int {
    Noise = 0,
    VPM = 1,
    User = 2
};

// User oscillator plugin slot ABI (inspired by Korg logue SDK)
struct UserOscState {
    float phase = 0.0f;
    float subPhase = 0.0f;
    float lp = 0.0f;
    std::array<float, 6> params{};
};

class MultiEngine {
public:
    void setSampleRate(float sr) noexcept {
        sampleRate_ = std::max(8000.0f, sr);
        invSr_ = 1.0f / sampleRate_;
    }

    void reset(uint32_t seed = 0x1337BEEFu) noexcept {
        phaseC_ = 0.0f;
        phaseM_ = 0.0f;
        prevMod_ = 0.0f;
        rng_ = seed ? seed : 0xA5A5F00Du;
        hpState_ = 0.0f;
        lpState_ = 0.0f;
        decimHold_ = 0.0f;
        decimCounter_ = 0.0f;
        userState_ = UserOscState{};
    }

    float nextRandom() noexcept {
        // Fast xorshift32 (no allocations, deterministic per voice)
        uint32_t x = rng_;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        rng_ = x;
        return static_cast<float>(x) * (2.0f / 4294967295.0f) - 1.0f;
    }

    float process(
        float freqHz,
        MultiMode mode,
        int typeIndex,
        float shape,
        float shiftShape,
        const std::array<float, 6>& userParams
    ) noexcept {
        switch (mode) {
            case MultiMode::Noise:
                return processNoise(typeIndex & 3, shape);
            case MultiMode::VPM:
                return processVpm(freqHz, typeIndex & 15, shape, shiftShape);
            case MultiMode::User:
            default:
                return processUser(freqHz, typeIndex & 15, shape, shiftShape, userParams);
        }
    }

private:
    float processNoise(int type, float shape) noexcept {
        const float white = nextRandom();
        const float s = std::clamp(shape, 0.0f, 1.0f);

        switch (type) {
            case 0: {
                // High-pass filtered noise (SHAPE sweeps cutoff)
                const float coef = 0.08f + s * 0.85f;
                lpState_ += (white - lpState_) * coef;
                return (white - lpState_) * 1.15f;
            }
            case 1: {
                // Low-pass filtered noise
                const float coef = 0.03f + s * s * 0.90f;
                lpState_ += (white - lpState_) * coef;
                return lpState_ * 1.35f;
            }
            case 2: {
                // High-density resonant bandpass noise
                const float cutoff = 0.05f + s * 0.72f;
                lpState_ += (white - lpState_) * cutoff;
                hpState_ += (lpState_ - hpState_) * (cutoff * 0.4f);
                return (lpState_ - hpState_) * 2.1f;
            }
            case 3:
            default: {
                // Decimated / sample-and-hold digital noise
                const float step = 0.02f + (1.0f - s) * 0.95f;
                decimCounter_ += step;
                if (decimCounter_ >= 1.0f) {
                    decimCounter_ -= 1.0f;
                    decimHold_ = white;
                }
                return decimHold_ * 0.92f;
            }
        }
    }

    // 16 distinct 2-operator VPM algorithms with unique carrier/modulator ratios, feedback, and shaping
    float processVpm(float freqHz, int type, float shape, float shiftShape) noexcept {
        struct VpmDef { float ratio; float fb; float idxMax; int modWave; int carWave; };
        static constexpr std::array<VpmDef, 16> kVpmDefs = {{
            {1.0f,   0.00f, 4.0f, 0, 0}, // 0: SIN1
            {2.0f,   0.00f, 4.5f, 0, 0}, // 1: SIN2
            {3.0f,   0.05f, 5.0f, 0, 0}, // 2: SIN3
            {4.0f,   0.08f, 5.5f, 0, 0}, // 3: SIN4
            {1.0f,   0.35f, 5.0f, 0, 1}, // 4: SAW1
            {2.0f,   0.55f, 5.5f, 1, 0}, // 5: SAW2
            {1.5f,   0.40f, 4.8f, 0, 2}, // 6: SQU1
            {3.5f,   0.30f, 5.2f, 2, 0}, // 7: SQU2
            {1.414f, 0.25f, 6.0f, 0, 0}, // 8: FAT1 (inharmonic bell)
            {2.73f,  0.40f, 6.2f, 0, 1}, // 9: FAT2
            {0.5f,   0.20f, 4.5f, 0, 0}, // 10: AIR1 (sub modulator)
            {5.0f,   0.15f, 5.5f, 0, 0}, // 11: AIR2
            {7.0f,   0.12f, 6.0f, 3, 0}, // 12: DECAY1 (metallic chime)
            {2.0f,   0.75f, 6.5f, 0, 3}, // 13: DECAY2
            {1.0f,   0.85f, 7.0f, 1, 1}, // 14: CREEP (dark growl)
            {3.01f,  0.90f, 7.5f, 2, 2}, // 15: THROAT (formant FM)
        }};

        const auto& def = kVpmDefs[type];
        const float quantizedShape = std::round(std::clamp(shape, 0.0f, 1.0f) * 1023.0f) * (1.0f / 1023.0f);
        const float quantizedShift = std::round(std::clamp(shiftShape, 0.0f, 1.0f) * 1023.0f) * (1.0f / 1023.0f);
        const float ratioOffset = 1.0f + (quantizedShift - 0.5f) * 1.5f;
        const float fC = std::clamp(freqHz, 20.0f, sampleRate_ * 0.45f);
        const float fM = std::clamp(fC * def.ratio * std::max(0.25f, ratioOffset), 10.0f, sampleRate_ * 0.48f);

        phaseC_ += fC * invSr_;
        if (phaseC_ >= 1.0f) phaseC_ -= 1.0f;
        phaseM_ += fM * invSr_;
        if (phaseM_ >= 1.0f) phaseM_ -= 1.0f;

        const float modArg = (phaseM_ * 6.2831853f) + prevMod_ * def.fb * (0.25f + shape * 0.75f);
        float mod = 0.0f;
        switch (def.modWave) {
            case 0: mod = std::sin(modArg); break;
            case 1: mod = std::sin(modArg) * 0.7f + std::sin(2.0f * modArg) * 0.3f; break;
            case 2: mod = std::tanh(std::sin(modArg) * 2.2f); break;
            default: mod = std::sin(modArg) * std::cos(modArg * 0.5f); break;
        }
        prevMod_ = mod;

        const float index = quantizedShape * def.idxMax;
        const float carArg = phaseC_ * 6.2831853f + mod * index;
        switch (def.carWave) {
            case 0: return std::sin(carArg) * 0.85f;
            case 1: return (std::sin(carArg) + 0.35f * std::sin(2.0f * carArg)) * 0.72f;
            case 2: return std::tanh(std::sin(carArg) * 1.9f) * 0.82f;
            default: return std::sin(carArg + 0.45f * std::sin(carArg * 2.0f)) * 0.82f;
        }
    }

    float processUser(
        float freqHz,
        int slot,
        float shape,
        float shiftShape,
        const std::array<float, 6>& userParams
    ) noexcept {
        // Extensible 16-slot user engine implementing real synthesis archetypes
        const float f = std::clamp(freqHz, 20.0f, sampleRate_ * 0.44f);
        userState_.phase += f * invSr_;
        if (userState_.phase >= 1.0f) userState_.phase -= 1.0f;
        const float detune = 1.0f + (0.002f + userParams[0] * 0.015f);
        userState_.subPhase += (f * detune) * invSr_;
        if (userState_.subPhase >= 1.0f) userState_.subPhase -= 1.0f;

        const float p = userState_.phase * 6.2831853f;
        const float p2 = userState_.subPhase * 6.2831853f;
        switch (slot % 4) {
            case 0: // Wavefolder
                return std::sin(p * (1.0f + shape * 0.01f) + std::sin(p) * (1.0f + shape * 5.0f)) * 0.8f;
            case 1: // Dual-detune supersine/saw
                return (std::sin(p) + 0.6f * std::sin(p2) + 0.35f * std::sin(p * 2.0f + shiftShape * 3.14f)) * 0.5f;
            case 2: // Harmonic organ drawbar
                return (std::sin(p) + shape * 0.5f * std::sin(p * 2.0f) + shiftShape * 0.35f * std::sin(p * 3.0f) + userParams[1] * 0.25f * std::sin(p * 4.0f)) * 0.55f;
            default: // Formant pulse
                return std::sin(p * (2.0f + std::floor(shape * 6.0f))) * std::exp(-userState_.phase * (1.5f + shiftShape * 4.0f)) * 0.9f;
        }
    }

    float sampleRate_ = 48000.0f;
    float invSr_ = 1.0f / 48000.0f;
    float phaseC_ = 0.0f;
    float phaseM_ = 0.0f;
    float prevMod_ = 0.0f;
    uint32_t rng_ = 0x1337BEEFu;
    float hpState_ = 0.0f;
    float lpState_ = 0.0f;
    float decimHold_ = 0.0f;
    float decimCounter_ = 0.0f;
    UserOscState userState_{};
};

} // namespace minilogue_xd
