#pragma once
#include <array>
#include <cmath>
#include <cstdint>
#include "../Parameters/ParamDef.hpp"
#include "../Oscillators/VCO.hpp"
#include "../MultiEngine/MultiEngine.hpp"
#include "../Filter/VCF.hpp"
#include "../Envelopes/Envelopes.hpp"
#include "../LFO/LFO.hpp"

namespace minilogue_xd {

enum class VoiceMode : int {
    Poly = 0,
    Unison = 1,
    Chord = 2,
    ArpLatch = 3
};

struct VoiceState {
    bool active = false;
    bool gate = false;
    int midiNote = 60;
    float currentNote = 60.0f;
    float targetNote = 60.0f;
    float velocity = 0.8f;
    uint64_t age = 0;
    float driftCents = 0.0f;
    float driftPhase = 0.0f;

    AnalogVCO vco1;
    AnalogVCO vco2;
    MultiEngine multi;
    AnalogVCF vcf;
    AmpADSR ampEg;
    ModAD modEg;
    LFO lfo;
};

struct SynthParams {
    float masterLevel = 0.78f;
    float tempo = 120.0f;
    float portamento = 0.0f;
    int portamentoMode = 0; // 0: Auto, 1: On, 2: BPM
    VoiceMode voiceMode = VoiceMode::Poly;
    float voiceModeDepth = 0.25f;

    VcoWave vco1Wave = VcoWave::Saw;
    int vco1Octave = 1; // 0..3 => -1..+2
    float vco1Pitch = 0.0f; // cents
    float vco1Shape = 0.0f;
    bool vco1Sync = false;
    bool vco1Ring = false;

    VcoWave vco2Wave = VcoWave::Saw;
    int vco2Octave = 1;
    float vco2Pitch = 7.0f; // cents
    float vco2Shape = 0.0f;
    float crossModDepth = 0.0f;

    MultiMode multiMode = MultiMode::VPM;
    int multiType = 0;
    float multiShape = 0.35f;
    float multiShiftShape = 0.5f;
    std::array<float, 6> multiUserParams{};

    float mixVco1 = 0.85f;
    float mixVco2 = 0.55f;
    float mixMulti = 0.20f;

    float cutoff = 0.65f;
    float resonance = 0.22f;
    int drive = 0;      // 0, 1, 2
    int keyTrack = 1;   // 0, 1, 2
    float filterVelocity = 0.35f;

    float ampAttack = 0.02f;
    float ampDecay = 0.42f;
    float ampSustain = 0.72f;
    float ampRelease = 0.28f;

    float egAttack = 0.01f;
    float egDecay = 0.36f;
    float egInt = 0.35f;
    int egTarget = 2; // 0: Pitch, 1: Pitch2, 2: Cutoff

    LfoWave lfoWave = LfoWave::Triangle;
    LfoMode lfoMode = LfoMode::Normal;
    float lfoRate = 0.32f;
    float lfoInt = 0.0f;
    LfoTarget lfoTarget = LfoTarget::Cutoff;
    bool lfoKeySync = false;
    bool lfoVoiceSync = false;

    bool modFxOn = false;
    int modFxFamily = 0;
    int modFxSubType = 0;
    float modFxTime = 0.35f;
    float modFxDepth = 0.50f;
    float modFxWet = 0.45f;

    bool delayOn = false;
    int delaySubType = 0;
    float delayTime = 0.42f;
    float delayDepth = 0.40f;
    float delayWet = 0.30f;

    bool reverbOn = false;
    int reverbSubType = 0;
    float reverbTime = 0.45f;
    float reverbDepth = 0.50f;
    float reverbWet = 0.25f;

    float pitchBend = 0.0f;
    float pitchBendRange = 2.0f;
    float joystickY = 0.0f;
    float aftertouch = 0.0f;
    float programTuningCents = 0.0f;
    int transposeSemitones = 0;
};

class VoiceManager {
public:
    void prepare(float sampleRate) noexcept {
        sr_ = std::max(8000.0f, sampleRate);
        for (size_t i = 0; i < kNumVoices; ++i) {
            auto& v = voices_[i];
            v.vco1.setSampleRate(sr_);
            v.vco2.setSampleRate(sr_);
            v.multi.setSampleRate(sr_);
            v.vcf.setSampleRate(sr_);
            v.ampEg.setSampleRate(sr_);
            v.modEg.setSampleRate(sr_);
            v.lfo.setSampleRate(sr_);
            v.multi.reset(0x12345678u + static_cast<uint32_t>(i * 9973u));
            v.driftPhase = static_cast<float>(i) * 1.57f;
        }
    }

    void noteOn(int midiNote, float velocity, const SynthParams& p) noexcept {
        ++ageCounter_;
        if (p.voiceMode == VoiceMode::Unison) {
            const float spread = p.voiceModeDepth * 22.0f; // cents
            for (size_t i = 0; i < kNumVoices; ++i) {
                const float detune = (static_cast<float>(i) - 1.5f) * spread * 0.66f;
                triggerVoice(voices_[i], midiNote, velocity, detune, p);
            }
            return;
        }

        if (p.voiceMode == VoiceMode::Chord) {
            static constexpr std::array<std::array<int, 4>, 6> kChords = {{
                {0, 12, 0, 12},    // Oct
                {0, 7, 12, 19},    // 5th
                {0, 4, 7, 11},     // Maj7
                {0, 3, 7, 10},     // Min7
                {0, 5, 7, 12},     // Sus4
                {0, 4, 7, 14},     // Add9
            }};
            const int cIdx = std::clamp(static_cast<int>(p.voiceModeDepth * 5.99f), 0, 5);
            for (size_t i = 0; i < kNumVoices; ++i) {
                triggerVoice(voices_[i], midiNote + kChords[cIdx][i], velocity, 0.0f, p);
            }
            return;
        }

        // POLY / ARP: steal oldest releasing voice, or oldest active voice
        size_t best = 0;
        for (size_t i = 0; i < kNumVoices; ++i) {
            if (!voices_[i].active) { best = i; break; }
            if (voices_[i].ampEg.isReleasing() && !voices_[best].ampEg.isReleasing()) { best = i; }
            else if (voices_[i].ampEg.isReleasing() == voices_[best].ampEg.isReleasing() && voices_[i].age < voices_[best].age) {
                best = i;
            }
        }
        triggerVoice(voices_[best], midiNote, velocity, 0.0f, p);
    }

    void noteOff(int midiNote, const SynthParams& p) noexcept {
        if (p.voiceMode == VoiceMode::Unison || p.voiceMode == VoiceMode::Chord) {
            for (auto& v : voices_) {
                v.gate = false;
                v.ampEg.noteOff();
            }
            return;
        }
        for (auto& v : voices_) {
            if (v.gate && v.midiNote == midiNote) {
                v.gate = false;
                v.ampEg.noteOff();
            }
        }
    }

    void allNotesOff() noexcept {
        for (auto& v : voices_) {
            v.gate = false;
            v.ampEg.noteOff();
        }
    }

    float processSample(const SynthParams& p) noexcept {
        float sum = 0.0f;
        const float oct1 = static_cast<float>(p.vco1Octave - 1) * 12.0f;
        const float oct2 = static_cast<float>(p.vco2Octave - 1) * 12.0f;
        const float pbSemi = p.pitchBend * p.pitchBendRange;
        const float baseTranspose = static_cast<float>(p.transposeSemitones) + p.programTuningCents * (1.0f / 100.0f);

        for (size_t i = 0; i < kNumVoices; ++i) {
            auto& v = voices_[i];
            if (!v.active) continue;

            // Slow subtle per-voice analog drift (calibrated gently)
            v.driftPhase += (0.07f + static_cast<float>(i) * 0.023f) / sr_;
            if (v.driftPhase >= 6.2831853f) v.driftPhase -= 6.2831853f;
            const float analogDrift = std::sin(v.driftPhase) * 2.2f + v.driftCents;

            // Portamento glide
            const float portSec = 0.0005f + p.portamento * p.portamento * 1.4f;
            const float portCoef = 1.0f - std::exp(-1.0f / (portSec * sr_));
            v.currentNote += (v.targetNote - v.currentNote) * portCoef;

            const float amp = v.ampEg.process(p.ampAttack, p.ampDecay, p.ampSustain, p.ampRelease);
            if (!v.ampEg.isActive()) {
                v.active = false;
                continue;
            }
            const float modEgVal = v.modEg.process(p.egAttack, p.egDecay);
            const float lfoVal = v.lfo.process(p.lfoWave, p.lfoMode, p.lfoRate, p.tempo);

            const float egPitchSemi = (p.egTarget == 0) ? (modEgVal * p.egInt * 24.0f) : 0.0f;
            const float egPitch2Semi = (p.egTarget == 1) ? (modEgVal * p.egInt * 24.0f) : 0.0f;
            const float egCutOct = (p.egTarget == 2) ? (modEgVal * p.egInt * 4.5f) : 0.0f;

            const float lfoPitchSemi = (p.lfoTarget == LfoTarget::Pitch) ? (lfoVal * p.lfoInt * 7.0f) : 0.0f;
            const float lfoShape = (p.lfoTarget == LfoTarget::Shape) ? (lfoVal * p.lfoInt * 0.45f) : 0.0f;
            const float lfoCutOct = (p.lfoTarget == LfoTarget::Cutoff) ? (lfoVal * p.lfoInt * 3.5f) : 0.0f;

            const float note1 = v.currentNote + baseTranspose + oct1 + p.vco1Pitch * 0.01f + pbSemi + egPitchSemi + lfoPitchSemi;
            const float freq1 = 440.0f * std::exp2((note1 - 69.0f) * (1.0f / 12.0f));

            const float s1 = v.vco1.process(freq1, p.vco1Wave, p.vco1Shape + lfoShape, false, analogDrift);

            // Cross Mod: VCO 1 modulates VCO 2 pitch
            const float crossSemi = s1 * p.crossModDepth * p.crossModDepth * 28.0f;
            const float note2 = v.currentNote + baseTranspose + oct2 + p.vco2Pitch * 0.01f + pbSemi + egPitchSemi + egPitch2Semi + lfoPitchSemi + crossSemi;
            const float freq2 = 440.0f * std::exp2((note2 - 69.0f) * (1.0f / 12.0f));

            float s2 = v.vco2.process(freq2, p.vco2Wave, p.vco2Shape + lfoShape, p.vco1Sync && v.vco1.wrappedThisSample(), -analogDrift * 0.6f);
            if (p.vco1Ring) {
                s2 = (s1 * s2) * 1.45f;
            }

            const float multiFreq = 440.0f * std::exp2((v.currentNote + baseTranspose + pbSemi + egPitchSemi + lfoPitchSemi - 69.0f) * (1.0f / 12.0f));
            const float sM = v.multi.process(multiFreq, p.multiMode, p.multiType, std::clamp(p.multiShape + lfoShape, 0.0f, 1.0f), p.multiShiftShape, p.multiUserParams);

            // Per-voice Mixer with soft headroom saturation
            const float mixed = std::tanh((s1 * p.mixVco1 + s2 * p.mixVco2 + sM * p.mixMulti) * 0.62f);

            const float velCutOct = (v.velocity - 0.5f) * p.filterVelocity * 2.5f;
            const float filtered = v.vcf.process(mixed, p.cutoff, p.resonance, p.drive, p.keyTrack, v.midiNote, egCutOct, lfoCutOct, velCutOct);

            sum += filtered * amp * (0.35f + v.velocity * 0.65f);
        }

        // Normalize 4-voice bus gently without robbing headroom
        return sum * 0.42f;
    }

    std::array<bool, kNumVoices> getActiveMask() const noexcept {
        std::array<bool, kNumVoices> mask{};
        for (size_t i = 0; i < kNumVoices; ++i) mask[i] = voices_[i].active;
        return mask;
    }

private:
    void triggerVoice(VoiceState& v, int midiNote, float velocity, float detuneCents, const SynthParams& p) noexcept {
        const bool legato = v.gate;
        v.active = true;
        v.gate = true;
        v.midiNote = midiNote;
        v.targetNote = static_cast<float>(midiNote);
        if (!legato && p.portamentoMode == 0) {
            v.currentNote = v.targetNote;
        }
        v.velocity = std::clamp(velocity, 0.01f, 1.0f);
        v.age = ageCounter_;
        v.driftCents = detuneCents;
        v.ampEg.noteOn(true);
        v.modEg.trigger();
        if (p.lfoKeySync || p.lfoMode == LfoMode::OneShot) {
            v.lfo.reset(p.lfoMode == LfoMode::OneShot);
        }
    }

    float sr_ = 48000.0f;
    uint64_t ageCounter_ = 0;
    std::array<VoiceState, kNumVoices> voices_{};
};

} // namespace minilogue_xd
