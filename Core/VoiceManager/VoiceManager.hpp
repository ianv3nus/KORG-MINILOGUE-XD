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
#include "../Tuning/Microtuning.hpp"

namespace minilogue_xd {

enum class VoiceMode : int {
    Poly = 0,
    Unison = 1,
    Chord = 2,
    ArpLatch = 3
};

enum class ChordType : int {
    Mono, Fifth, Sus2, Minor, Major, Sus4, Minor7, Dominant7, SevenSus4,
    Major7, Augmented, Diminished, Minor7Flat5, MinorMajor7, Major7Flat5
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
    float smoothedCutoff = 0.65f;
    float smoothedResonance = 0.22f;
    float smoothedVco1Shape = 0.0f;
    float smoothedVco2Shape = 0.0f;
    float smoothedCrossMod = 0.0f;
    float smoothedMixVco1 = 0.85f;
    float smoothedMixVco2 = 0.55f;
    float smoothedMixMulti = 0.20f;
    float voiceGain = 1.0f;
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
    float vco1Shape = 0.14f;
    bool vco1Sync = false;
    bool vco1Ring = false;

    VcoWave vco2Wave = VcoWave::Saw;
    int vco2Octave = 1;
    float vco2Pitch = 7.0f; // cents
    float vco2Shape = 0.08f;
    float crossModDepth = 0.0f;

    MultiMode multiMode = MultiMode::VPM;
    int multiType = 0;
    float multiShape = 0.28f;
    float multiShiftShape = 0.5f;
    std::array<float, 6> multiUserParams{0.25f, 0.2f, 0.5f, 0.5f, 0.5f, 0.5f};

    float mixVco1 = 0.85f;
    float mixVco2 = 0.62f;
    float mixMulti = 0.18f;

    float cutoff = 0.58f;
    float resonance = 0.26f;
    int drive = 1;      // 0, 1, 2
    int keyTrack = 1;   // 0, 1, 2
    float filterVelocity = 0.35f;

    float ampAttack = 0.02f;
    float ampDecay = 0.42f;
    float ampSustain = 0.72f;
    float ampRelease = 0.32f;

    float egAttack = 0.01f;
    float egDecay = 0.36f;
    float egInt = 0.42f;
    int egTarget = 2; // 0: Pitch, 1: Pitch2, 2: Cutoff

    LfoWave lfoWave = LfoWave::Triangle;
    LfoMode lfoMode = LfoMode::Normal;
    float lfoRate = 0.34f;
    float lfoInt = 0.0f;
    LfoTarget lfoTarget = LfoTarget::Cutoff;
    bool lfoKeySync = false;
    bool lfoVoiceSync = false;

    bool modFxOn = true;
    int modFxFamily = 0;
    int modFxSubType = 0;
    float modFxTime = 0.35f;
    float modFxDepth = 0.48f;
    float modFxWet = 0.32f;

    bool delayOn = true;
    int delaySubType = 4;
    float delayTime = 0.38f;
    float delayDepth = 0.38f;
    float delayWet = 0.24f;

    bool reverbOn = true;
    int reverbSubType = 0;
    float reverbTime = 0.52f;
    float reverbDepth = 0.55f;
    float reverbWet = 0.24f;

    float pitchBend = 0.0f;
    float pitchBendRange = 2.0f;
    float joystickY = 0.0f;
    int joyYPosTarget = 0;
    int joyYNegTarget = 1;
    float aftertouch = 0.0f;
    float programTuningCents = 0.0f;
    int transposeSemitones = 0;
    int microtuningId = 0;
    int scaleKey = 0;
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
            const float spread = std::clamp(p.voiceModeDepth, 0.0f, 1.0f) * 50.0f; // total cents
            for (size_t i = 0; i < kNumVoices; ++i) {
                const float detune = (static_cast<float>(i) - 1.5f) * spread / 3.0f;
                triggerVoice(voices_[i], midiNote, velocity, detune, p);
            }
            return;
        }

        if (p.voiceMode == VoiceMode::Chord) {
            static constexpr std::array<std::array<int, 4>, 15> kChords = {{
                {0, 0, 0, 0},      // Mono
                {0, 7, 12, 19},    // 5th
                {0, 2, 7, 12},     // sus2
                {0, 3, 7, 12},     // minor
                {0, 4, 7, 12},     // major
                {0, 5, 7, 12},     // sus4
                {0, 3, 7, 10},     // m7
                {0, 4, 7, 10},     // 7
                {0, 5, 7, 10},     // 7sus4
                {0, 4, 7, 11},     // Maj7
                {0, 4, 8, 12},     // aug
                {0, 3, 6, 12},     // dim
                {0, 3, 6, 10},     // m7b5
                {0, 3, 7, 11},     // mMaj7
                {0, 4, 6, 11},     // Maj7b5
            }};
            const int cIdx = std::clamp(static_cast<int>(p.voiceModeDepth * 14.99f), 0, 14);
            const size_t count = cIdx == static_cast<int>(ChordType::Mono) ? 1 : kNumVoices;
            for (auto& voice : voices_) {
                voice.gate = false;
                voice.ampEg.noteOff();
            }
            for (size_t i = 0; i < count; ++i) {
                triggerVoice(voices_[i], midiNote + kChords[cIdx][i], velocity, 0.0f, p);
            }
            return;
        }

        if (p.voiceMode == VoiceMode::Poly && p.voiceModeDepth > (4.0f / 1023.0f)) {
            const float depth = std::clamp(p.voiceModeDepth, 0.0f, 1.0f);
            size_t bestPair = 0;
            for (size_t pair = 0; pair < 2; ++pair) {
                const auto& a = voices_[pair * 2];
                const auto& b = voices_[pair * 2 + 1];
                if (!a.active && !b.active) {
                    bestPair = pair;
                    break;
                }
                const auto& currentA = voices_[bestPair * 2];
                const auto& currentB = voices_[bestPair * 2 + 1];
                if (std::min(a.age, b.age) < std::min(currentA.age, currentB.age)) {
                    bestPair = pair;
                }
            }
            const float detune = depth * 25.0f;
            auto& main = voices_[bestPair * 2];
            auto& second = voices_[bestPair * 2 + 1];
            triggerVoice(main, midiNote, velocity, -detune, p);
            triggerVoice(second, midiNote, velocity, detune, p);
            main.voiceGain = 1.0f;
            second.voiceGain = depth;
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

    void allSoundOff() noexcept {
        for (auto& v : voices_) {
            v.active = false;
            v.gate = false;
            v.ampEg.kill();
            v.modEg.reset();
            v.vcf.reset();
        }
    }

    float processSample(const SynthParams& p) noexcept {
        float sum = 0.0f;
        const float oct1 = static_cast<float>(p.vco1Octave - 1) * 12.0f;
        const float oct2 = static_cast<float>(p.vco2Octave - 1) * 12.0f;
        const float pbSemi = p.pitchBend * p.pitchBendRange;
        const float baseTranspose = static_cast<float>(p.transposeSemitones) + p.programTuningCents * (1.0f / 100.0f);
        const int tuningId = std::clamp(p.microtuningId, 0, static_cast<int>(kMicrotuningCents.size()) - 1);
        const int scaleKey = ((p.scaleKey % 12) + 12) % 12;
        const float joyY = std::clamp(p.joystickY, -1.0f, 1.0f);
        const float joyCutoff = joyY > 0.0f && p.joyYPosTarget == 0 ? joyY * 2.5f :
            (joyY < 0.0f && p.joyYNegTarget == 0 ? joyY * 2.5f : 0.0f);
        const float joyLfo = joyY > 0.0f && p.joyYPosTarget == 1 ? joyY * 0.8f :
            (joyY < 0.0f && p.joyYNegTarget == 1 ? -joyY * 0.8f : 0.0f);
        const float joyCrossMod = joyY > 0.0f && p.joyYPosTarget == 2 ? joyY * 0.65f :
            (joyY < 0.0f && p.joyYNegTarget == 2 ? -joyY * 0.65f : 0.0f);
        const float joyShape = joyY > 0.0f && p.joyYPosTarget == 3 ? joyY * 0.5f : 0.0f;
        const float effectiveLfoInt = std::clamp(p.lfoInt + joyLfo + p.aftertouch * 0.35f, -1.0f, 1.0f);

        for (size_t i = 0; i < kNumVoices; ++i) {
            auto& v = voices_[i];
            if (!v.active) continue;

            // Slow subtle per-voice analog drift (calibrated gently)
            v.driftPhase += (0.07f + static_cast<float>(i) * 0.023f) / sr_;
            if (v.driftPhase >= 6.2831853f) v.driftPhase -= 6.2831853f;
            const float analogDrift = std::sin(v.driftPhase) * 2.2f + v.driftCents;

            // Portamento glide
            if (p.portamento <= 0.0001f) {
                v.currentNote = v.targetNote;
            } else {
                const float portSec = p.portamento * p.portamento * 1.4f;
                const float portCoef = 1.0f - std::exp(-1.0f / (portSec * sr_));
                v.currentNote += (v.targetNote - v.currentNote) * portCoef;
            }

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

            const float lfoPitchSemi = (p.lfoTarget == LfoTarget::Pitch) ? (lfoVal * effectiveLfoInt * 7.0f) : 0.0f;
            const float lfoShape = (p.lfoTarget == LfoTarget::Shape) ? (lfoVal * effectiveLfoInt * 0.45f) : 0.0f;
            const float lfoCutOct = (p.lfoTarget == LfoTarget::Cutoff) ? (lfoVal * effectiveLfoInt * 3.5f) : 0.0f;

            // Control-rate parameter slewing prevents zipper noise in envelope and
            // modulation sweeps. Per-sample slew remains below the 48 kHz domain
            // used by the original logue DSP family.
            v.smoothedCutoff += (p.cutoff - v.smoothedCutoff) * 0.0025f;
            v.smoothedResonance += (p.resonance - v.smoothedResonance) * 0.0040f;
            v.smoothedVco1Shape += ((p.vco1Shape + lfoShape + joyShape) - v.smoothedVco1Shape) * 0.0080f;
            v.smoothedVco2Shape += ((p.vco2Shape + lfoShape + joyShape) - v.smoothedVco2Shape) * 0.0080f;
            v.smoothedCrossMod += (p.crossModDepth + joyCrossMod - v.smoothedCrossMod) * 0.0060f;
            v.smoothedMixVco1 += (p.mixVco1 - v.smoothedMixVco1) * 0.0080f;
            v.smoothedMixVco2 += (p.mixVco2 - v.smoothedMixVco2) * 0.0080f;
            v.smoothedMixMulti += (p.mixMulti - v.smoothedMixMulti) * 0.0080f;

            const int pitchClass = (static_cast<int>(std::lround(v.currentNote)) - scaleKey + 12) % 12;
            const float tuningCents = kMicrotuningCents[static_cast<size_t>(tuningId)][static_cast<size_t>(pitchClass)];
            const float tunedNote = v.currentNote + tuningCents * 0.01f;
            const float note1 = tunedNote + baseTranspose + oct1 + p.vco1Pitch * 0.01f + pbSemi + egPitchSemi + lfoPitchSemi;
            const float freq1 = 440.0f * std::exp2((note1 - 69.0f) * (1.0f / 12.0f));

            const float s1 = v.vco1.process(freq1, p.vco1Wave, v.smoothedVco1Shape, false, analogDrift);

            // Cross Mod: VCO 1 modulates VCO 2 pitch
            const float crossSemi = s1 * v.smoothedCrossMod * v.smoothedCrossMod * 28.0f;
            const float note2 = tunedNote + baseTranspose + oct2 + p.vco2Pitch * 0.01f + pbSemi + egPitchSemi + egPitch2Semi + lfoPitchSemi + crossSemi;
            const float freq2 = 440.0f * std::exp2((note2 - 69.0f) * (1.0f / 12.0f));

            // Hard sync is master-to-slave: VCO1 completing a cycle resets VCO2.
            float s2 = v.vco2.process(freq2, p.vco2Wave, v.smoothedVco2Shape,
                                      p.vco1Sync && v.vco1.wrappedThisSample(), -analogDrift * 0.6f);
            if (p.vco1Ring) {
                s2 = (s1 * s2) * 1.45f;
            }

            const float multiFreq = 440.0f * std::exp2((tunedNote + baseTranspose + pbSemi + egPitchSemi + lfoPitchSemi - 69.0f) * (1.0f / 12.0f));
            const float quantizedMultiShape = std::round(std::clamp(p.multiShape + lfoShape + joyShape, 0.0f, 1.0f) * 1023.0f) * (1.0f / 1023.0f);
            const float sM = v.multi.process(multiFreq, p.multiMode, p.multiType, quantizedMultiShape, p.multiShiftShape, p.multiUserParams);

            // Per-voice Mixer with soft headroom saturation
            const float mixed = std::tanh((s1 * v.smoothedMixVco1 + s2 * v.smoothedMixVco2 + sM * v.smoothedMixMulti) * 0.62f);

            const float velCutOct = (v.velocity - 0.5f) * p.filterVelocity * 2.5f;
            const float filtered = v.vcf.process(mixed, v.smoothedCutoff, v.smoothedResonance,
                                                 p.drive, p.keyTrack, v.midiNote,
                                                 egCutOct, lfoCutOct + joyCutoff, velCutOct);

            sum += filtered * amp * (0.35f + v.velocity * 0.65f) * v.voiceGain;
        }

        // Keep useful level for a single note while retaining polyphonic headroom.
        return sum * 0.84f;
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
        v.voiceGain = 1.0f;
        v.ampEg.noteOn(true);
        v.modEg.trigger();
        if (p.lfoKeySync || p.lfoVoiceSync || p.lfoMode == LfoMode::OneShot) {
            v.lfo.reset(p.lfoMode == LfoMode::OneShot);
        }
    }

    float sr_ = 48000.0f;
    uint64_t ageCounter_ = 0;
    std::array<VoiceState, kNumVoices> voices_{};
};

} // namespace minilogue_xd
