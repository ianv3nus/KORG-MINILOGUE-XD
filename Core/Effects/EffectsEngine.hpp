#pragma once
#include <array>
#include <vector>
#include <cmath>
#include <algorithm>

namespace minilogue_xd {

// 32-bit float stereo multi-effects engine matching the minilogue xd architecture:
//   MODULATION (Chorus 8, Ensemble 3, Phaser 8, Flanger 8, User 16)
//   -> DELAY (12 models + User 8)
//   -> REVERB (10 models + User 8)
class StereoEffectsEngine {
public:
    void prepare(float sampleRate) {
        sr_ = std::max(8000.0f, sampleRate);
        modBufL_.assign(static_cast<size_t>(sr_ * 0.08f) + 64, 0.0f);
        modBufR_.assign(static_cast<size_t>(sr_ * 0.08f) + 64, 0.0f);
        dlyBufL_.assign(static_cast<size_t>(sr_ * 2.5f) + 64, 0.0f);
        dlyBufR_.assign(static_cast<size_t>(sr_ * 2.5f) + 64, 0.0f);

        // Pre-allocate reverb delay lines (4 combs + 2 allpasses per channel)
        static constexpr std::array<int, 4> kCombLen = {1116, 1188, 1277, 1356};
        static constexpr std::array<int, 2> kApLen = {556, 441};
        const float scale = sr_ / 44100.0f;
        for (size_t i = 0; i < 4; ++i) {
            combL_[i].assign(static_cast<size_t>(kCombLen[i] * scale) + 32, 0.0f);
            combR_[i].assign(static_cast<size_t>((kCombLen[i] + 23) * scale) + 32, 0.0f);
            combIdxL_[i] = 0; combIdxR_[i] = 0;
            combLpL_[i] = 0.0f; combLpR_[i] = 0.0f;
        }
        for (size_t i = 0; i < 2; ++i) {
            apL_[i].assign(static_cast<size_t>(kApLen[i] * scale) + 32, 0.0f);
            apR_[i].assign(static_cast<size_t>((kApLen[i] + 23) * scale) + 32, 0.0f);
            apIdxL_[i] = 0; apIdxR_[i] = 0;
        }
        modWrite_ = 0; dlyWrite_ = 0;
        modPhase_ = 0.0f;
        phaserStateL_.fill(0.0f); phaserStateR_.fill(0.0f);
        dlyLpL_ = 0.0f; dlyLpR_ = 0.0f;
        smoothDlySamples_ = sr_ * 0.35f;
        wetSmoothing_ = 1.0f - std::exp(-1.0f / (0.01f * sr_));
        smoothedModWet_ = 0.0f;
        smoothedDelayWet_ = 0.0f;
        smoothedReverbWet_ = 0.0f;
    }

    void process(
        float& L, float& R,
        bool modOn, int modFamily, int modSubType, float modTime, float modDepth, float modWet,
        bool dlyOn, int dlySubType, float dlyTime, float dlyDepth, float dlyWet, float tempoBpm,
        bool revOn, int revSubType, float revTime, float revDepth, float revWet
    ) noexcept {
        smoothedModWet_ += ((modOn ? std::clamp(modWet, 0.0f, 1.0f) : 0.0f) - smoothedModWet_) * wetSmoothing_;
        smoothedDelayWet_ += ((dlyOn ? std::clamp(dlyWet, 0.0f, 1.0f) : 0.0f) - smoothedDelayWet_) * wetSmoothing_;
        smoothedReverbWet_ += ((revOn ? std::clamp(revWet, 0.0f, 1.0f) : 0.0f) - smoothedReverbWet_) * wetSmoothing_;

        if (smoothedModWet_ > 0.00001f && !modBufL_.empty()) {
            processMod(L, R, modFamily, modSubType, modTime, modDepth, smoothedModWet_);
        }
        if (smoothedDelayWet_ > 0.00001f && !dlyBufL_.empty()) {
            processDelay(L, R, dlySubType, dlyTime, dlyDepth, smoothedDelayWet_, tempoBpm);
        }
        if (smoothedReverbWet_ > 0.00001f && !combL_[0].empty()) {
            processReverb(L, R, revSubType, revTime, revDepth, smoothedReverbWet_);
        }
    }

private:
    static float readInterp(const std::vector<float>& buf, int writeIdx, float delaySamples) noexcept {
        const float sz = static_cast<float>(buf.size());
        float r = static_cast<float>(writeIdx) - std::clamp(delaySamples, 1.0f, sz - 2.0f);
        if (r < 0.0f) r += sz;
        const int i0 = static_cast<int>(r) % static_cast<int>(buf.size());
        const int i1 = (i0 + 1) % static_cast<int>(buf.size());
        const float frac = r - std::floor(r);
        return buf[i0] * (1.0f - frac) + buf[i1] * frac;
    }

    void processMod(float& L, float& R, int family, int subType, float time, float depth, float wet) noexcept {
        const float rateHz = 0.12f + time * (family == 3 ? 4.5f : 6.0f) * (1.0f + (subType % 3) * 0.25f);
        modPhase_ += rateHz / sr_;
        if (modPhase_ >= 1.0f) modPhase_ -= 1.0f;

        const float lfoL = std::sin(modPhase_ * 6.2831853f);
        const float lfoR = std::sin((modPhase_ + (family == 1 ? 0.333f : 0.25f)) * 6.2831853f);
        float outL = L, outR = R;

        if (family == 0 || family == 1) {
            // Chorus (8 models) / Ensemble (3 models)
            const float baseMs = (family == 1) ? 14.0f : (8.0f + (subType % 4) * 3.5f);
            const float dMs = (family == 1) ? (5.5f * depth) : (3.0f + subType * 0.45f) * depth;
            const float dlL = (baseMs + lfoL * dMs) * sr_ * 0.001f;
            const float dlR = (baseMs + lfoR * dMs) * sr_ * 0.001f;
            modBufL_[modWrite_] = L;
            modBufR_[modWrite_] = R;
            outL = readInterp(modBufL_, modWrite_, dlL);
            outR = readInterp(modBufR_, modWrite_, dlR);
            if (family == 1) {
                const float lfo3 = std::sin((modPhase_ + 0.666f) * 6.2831853f);
                const float dl3 = (baseMs + 2.5f + lfo3 * dMs) * sr_ * 0.001f;
                outL = 0.6f * outL + 0.4f * readInterp(modBufR_, modWrite_, dl3);
                outR = 0.6f * outR + 0.4f * readInterp(modBufL_, modWrite_, dl3);
            }
            modWrite_ = (modWrite_ + 1) % static_cast<int>(modBufL_.size());
        } else if (family == 2) {
            // Phaser (8 models): 4 or 6 cascaded allpass stages
            const int stages = (subType % 2 == 0) ? 4 : 6;
            const float aL = 0.15f + (0.5f + 0.5f * lfoL) * (0.65f * depth + 0.1f);
            const float aR = 0.15f + (0.5f + 0.5f * lfoR) * (0.65f * depth + 0.1f);
            float sL = L + phaserStateL_[stages - 1] * (0.35f + (subType % 4) * 0.12f);
            float sR = R + phaserStateR_[stages - 1] * (0.35f + (subType % 4) * 0.12f);
            for (int i = 0; i < stages; ++i) {
                const float yL = -aL * sL + phaserStateL_[i];
                phaserStateL_[i] = sL + aL * yL;
                sL = yL;
                const float yR = -aR * sR + phaserStateR_[i];
                phaserStateR_[i] = sR + aR * yR;
                sR = yR;
            }
            outL = 0.5f * (L + sL);
            outR = 0.5f * (R + sR);
        } else {
            // Flanger (8 models) / User fallback
            const float baseMs = 1.2f + (subType % 4) * 0.7f;
            const float dMs = (1.5f + (subType % 3) * 0.8f) * depth;
            const float fb = 0.42f + (subType % 4) * 0.11f;
            const float dlL = (baseMs + (0.5f + 0.5f * lfoL) * dMs) * sr_ * 0.001f;
            const float dlR = (baseMs + (0.5f + 0.5f * lfoR) * dMs) * sr_ * 0.001f;
            const float rdL = readInterp(modBufL_, modWrite_, dlL);
            const float rdR = readInterp(modBufR_, modWrite_, dlR);
            modBufL_[modWrite_] = std::tanh(L + rdL * fb);
            modBufR_[modWrite_] = std::tanh(R + rdR * fb);
            outL = rdL;
            outR = rdR;
            modWrite_ = (modWrite_ + 1) % static_cast<int>(modBufL_.size());
        }

        const float w = std::clamp(wet, 0.0f, 1.0f);
        L = L * (1.0f - w * 0.55f) + outL * w;
        R = R * (1.0f - w * 0.55f) + outR * w;
    }

    void processDelay(float& L, float& R, int subType, float time, float depth, float wet, float tempoBpm) noexcept {
        const bool isSync = (subType == 1 || subType == 4 || subType == 7 || subType == 10);
        float targetSec = 0.03f + time * 1.15f;
        if (isSync && tempoBpm > 20.0f) {
            static constexpr std::array<float, 6> kBeatMult = {0.25f, 0.375f, 0.5f, 0.75f, 1.0f, 1.5f};
            const int b = std::clamp(static_cast<int>(time * 5.99f), 0, 5);
            targetSec = (60.0f / tempoBpm) * kBeatMult[b];
        }
        const float targetSamples = std::clamp(targetSec * sr_, 40.0f, static_cast<float>(dlyBufL_.size() - 4));
        smoothDlySamples_ += (targetSamples - smoothDlySamples_) * 0.002f;

        const bool pingPong = (subType == 2 || subType == 5 || subType == 9);
        const float fb = std::clamp(depth * 0.88f, 0.0f, 0.90f);
        const float rdL = readInterp(dlyBufL_, dlyWrite_, smoothDlySamples_);
        const float rdR = readInterp(dlyBufR_, dlyWrite_, pingPong ? smoothDlySamples_ : smoothDlySamples_ * 1.02f);

        // Tape/filter damping depending on delay model
        const float damp = (subType % 3 == 0) ? 0.85f : ((subType % 3 == 1) ? 0.42f : 0.25f);
        dlyLpL_ += (rdL - dlyLpL_) * damp;
        dlyLpR_ += (rdR - dlyLpR_) * damp;

        const float fbL = pingPong ? dlyLpR_ : dlyLpL_;
        const float fbR = pingPong ? dlyLpL_ : dlyLpR_;
        dlyBufL_[dlyWrite_] = std::tanh(L + fbL * fb);
        dlyBufR_[dlyWrite_] = std::tanh(R + fbR * fb);
        dlyWrite_ = (dlyWrite_ + 1) % static_cast<int>(dlyBufL_.size());

        const float w = std::clamp(wet, 0.0f, 1.0f);
        L += dlyLpL_ * w * 0.72f;
        R += dlyLpR_ * w * 0.72f;
    }

    void processReverb(float& L, float& R, int subType, float time, float depth, float wet) noexcept {
        const float monoIn = (L + R) * 0.25f;
        const float decay = std::clamp(0.45f + time * 0.50f + (subType % 4) * 0.01f, 0.2f, 0.96f);
        const float damp = std::clamp(0.15f + (1.0f - depth) * 0.55f + (subType == 4 ? 0.2f : 0.0f), 0.05f, 0.88f);

        float sumL = 0.0f, sumR = 0.0f;
        for (size_t i = 0; i < 4; ++i) {
            float oL = combL_[i][combIdxL_[i]];
            combLpL_[i] = oL * (1.0f - damp) + combLpL_[i] * damp;
            combL_[i][combIdxL_[i]] = monoIn + combLpL_[i] * decay;
            combIdxL_[i] = (combIdxL_[i] + 1) % static_cast<int>(combL_[i].size());
            sumL += oL;

            float oR = combR_[i][combIdxR_[i]];
            combLpR_[i] = oR * (1.0f - damp) + combLpR_[i] * damp;
            combR_[i][combIdxR_[i]] = monoIn + combLpR_[i] * decay;
            combIdxR_[i] = (combIdxR_[i] + 1) % static_cast<int>(combR_[i].size());
            sumR += oR;
        }

        for (size_t i = 0; i < 2; ++i) {
            const float bufL = apL_[i][apIdxL_[i]];
            const float vL = sumL + bufL * 0.5f;
            apL_[i][apIdxL_[i]] = vL;
            sumL = bufL - vL * 0.5f;
            apIdxL_[i] = (apIdxL_[i] + 1) % static_cast<int>(apL_[i].size());

            const float bufR = apR_[i][apIdxR_[i]];
            const float vR = sumR + bufR * 0.5f;
            apR_[i][apIdxR_[i]] = vR;
            sumR = bufR - vR * 0.5f;
            apIdxR_[i] = (apIdxR_[i] + 1) % static_cast<int>(apR_[i].size());
        }

        const float w = std::clamp(wet, 0.0f, 1.0f);
        L = L * (1.0f - w * 0.35f) + sumL * w * 0.45f;
        R = R * (1.0f - w * 0.35f) + sumR * w * 0.45f;
    }

    float sr_ = 48000.0f;
    std::vector<float> modBufL_, modBufR_, dlyBufL_, dlyBufR_;
    int modWrite_ = 0, dlyWrite_ = 0;
    float modPhase_ = 0.0f;
    std::array<float, 6> phaserStateL_{}, phaserStateR_{};
    float dlyLpL_ = 0.0f, dlyLpR_ = 0.0f;
    float smoothDlySamples_ = 16000.0f;
    float wetSmoothing_ = 0.0f;
    float smoothedModWet_ = 0.0f;
    float smoothedDelayWet_ = 0.0f;
    float smoothedReverbWet_ = 0.0f;
    std::array<std::vector<float>, 4> combL_, combR_;
    std::array<int, 4> combIdxL_{}, combIdxR_{};
    std::array<float, 4> combLpL_{}, combLpR_{};
    std::array<std::vector<float>, 2> apL_, apR_;
    std::array<int, 2> apIdxL_{}, apIdxR_{};
};

} // namespace minilogue_xd
