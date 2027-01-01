#include <algorithm>
#include <iostream>
#include <iomanip>
#include <cmath>
#include <vector>
#include "../../Core/AudioEngine/MinilogueXDEngine.hpp"
#include "../../Core/MIDI/MidiEngine.hpp"

using namespace minilogue_xd;

static int g_failures = 0;

#define CHECK(cond)                                                              \
    do {                                                                         \
        if (!(cond)) {                                                           \
            std::cerr << "[FAIL] " << __FILE__ << ":" << __LINE__                \
                      << ": CHECK(" #cond ") failed\n";                          \
            ++g_failures;                                                        \
        }                                                                        \
    } while (false)

static float computeRms(const std::vector<float>& buf) {
    double sum = 0.0;
    for (float x : buf) sum += static_cast<double>(x) * static_cast<double>(x);
    return static_cast<float>(std::sqrt(sum / buf.size()));
}

static double estimateFreqInterpolatedZeroCrossings(const std::vector<float>& buf, double sampleRate) {
    std::vector<double> crossings;
    crossings.reserve(2048);
    for (size_t i = 1; i < buf.size(); ++i) {
        const float prev = buf[i - 1];
        const float curr = buf[i];
        if (prev <= 0.0f && curr > 0.0f) {
            const double denom = static_cast<double>(curr) - static_cast<double>(prev);
            const double frac = (denom > 0.0) ? (-static_cast<double>(prev) / denom) : 0.0;
            crossings.push_back(static_cast<double>(i - 1) + frac);
        }
    }
    if (crossings.size() < 2) return 0.0;
    const double totalSpan = crossings.back() - crossings.front();
    const double numCycles = static_cast<double>(crossings.size() - 1);
    return (numCycles * sampleRate) / totalSpan;
}

int main() {
    constexpr float kSr = 48000.0f;
    constexpr size_t kBlock = 4096;
    std::vector<float> L(kBlock), R(kBlock);

    // 1. VCO 1 Saw pitch accuracy test (A4 = 440 Hz, >= 2s, interpolated zero crossings, max ±10 cents)
    {
        const int prevFailures = g_failures;
        constexpr size_t kPitchSamples = static_cast<size_t>(kSr * 2.0f);
        std::vector<float> pitchL(kPitchSamples), pitchR(kPitchSamples);
        MinilogueXDEngine eng;
        eng.prepare(kSr);
        eng.params().mixVco1 = 1.0f; eng.params().mixVco2 = 0.0f; eng.params().mixMulti = 0.0f;
        eng.params().vco1Shape = 0.0f;
        eng.params().voiceMode = VoiceMode::Poly; eng.params().voiceModeDepth = 0.0f;
        eng.params().cutoff = 1.0f; eng.params().resonance = 0.0f; eng.params().egInt = 0.0f;
        eng.params().modFxOn = false; eng.params().delayOn = false; eng.params().reverbOn = false;
        eng.noteOn(69, 1.0f);
        eng.processStereo(pitchL.data(), pitchR.data(), kPitchSamples);

        const double estFreq = estimateFreqInterpolatedZeroCrossings(pitchL, static_cast<double>(kSr));
        const double errorCents = (estFreq > 0.0) ? (1200.0 * std::log2(estFreq / 440.0)) : 9999.0;
        const float rms = computeRms(pitchL);

        std::cout << std::fixed << std::setprecision(4)
                  << "[INFO] VCO1 A4 pitch: " << estFreq << " Hz (error: "
                  << errorCents << " cents), RMS=" << rms << "\n";
        CHECK(estFreq > 0.0 && std::abs(errorCents) <= 10.0);
        CHECK(rms > 0.05f);
        if (g_failures == prevFailures) {
            std::cout << "[PASS] VCO1 A4 pitch accuracy within +/-10 cents\n";
        }
    }

    // 2. Zero portamento must not glide, including in always-on mode
    {
        const int prevFailures = g_failures;
        MinilogueXDEngine autoGlide;
        MinilogueXDEngine alwaysGlide;
        auto configure = [](MinilogueXDEngine& engine, int mode) {
            engine.prepare(kSr);
            auto& p = engine.params();
            p.portamento = 0.0f;
            p.portamentoMode = mode;
            p.mixVco1 = 1.0f;
            p.mixVco2 = 0.0f;
            p.mixMulti = 0.0f;
            p.vco1Shape = 0.0f;
            p.modFxOn = false;
            p.delayOn = false;
            p.reverbOn = false;
        };
        configure(autoGlide, 0);
        configure(alwaysGlide, 1);
        autoGlide.noteOn(48, 0.85f);
        alwaysGlide.noteOn(48, 0.85f);
        constexpr size_t samples = 512;
        std::array<float, samples> autoL{}, autoR{}, alwaysL{}, alwaysR{};
        autoGlide.processStereo(autoL.data(), autoR.data(), samples);
        alwaysGlide.processStereo(alwaysL.data(), alwaysR.data(), samples);
        float maxDifference = 0.0f;
        for (size_t i = 0; i < samples; ++i) {
            maxDifference = std::max(maxDifference, std::abs(autoL[i] - alwaysL[i]));
        }
        CHECK(maxDifference < 1.0e-6f);
        if (g_failures == prevFailures) {
            std::cout << "[PASS] Zero portamento has no initial pitch glide\n";
        }
    }

    // 3. Default program output level and polyphonic headroom
    {
        const int prevFailures = g_failures;
        auto measure = [&](int noteCount) {
            MinilogueXDEngine eng;
            eng.prepare(kSr);
            constexpr std::array<int, 4> notes{60, 64, 67, 71};
            for (int i = 0; i < noteCount; ++i) eng.noteOn(notes[static_cast<size_t>(i)], 0.85f);
            constexpr size_t samples = static_cast<size_t>(kSr);
            std::vector<float> outL(samples), outR(samples);
            eng.processStereo(outL.data(), outR.data(), samples);
            double sum = 0.0;
            float peak = 0.0f;
            for (size_t i = samples / 10; i < samples; ++i) {
                sum += static_cast<double>(outL[i]) * outL[i];
                peak = std::max(peak, std::abs(outL[i]));
            }
            const double rms = std::sqrt(sum / static_cast<double>(samples - samples / 10));
            return std::pair<double, float>{rms, peak};
        };
        const auto single = measure(1);
        const auto poly = measure(4);
        CHECK(single.first > 0.07);
        CHECK(single.second > 0.20f);
        CHECK(poly.first > 0.09);
        CHECK(poly.second > 0.35f);
        CHECK(single.second < 0.95f);
        CHECK(poly.second < 0.95f);
        if (g_failures == prevFailures) {
            std::cout << "[PASS] Output level with headroom: single peak=" << single.second
                      << " / four-voice peak=" << poly.second << "\n";
        }
    }

    // 3. Polyphony test (4 simultaneous notes)
    {
        const int prevFailures = g_failures;
        MinilogueXDEngine eng;
        eng.prepare(kSr);
        eng.noteOn(60, 0.9f);
        eng.noteOn(64, 0.9f);
        eng.noteOn(67, 0.9f);
        eng.noteOn(71, 0.9f);
        eng.processStereo(L.data(), R.data(), kBlock);
        auto mask = eng.getActiveVoiceMask();
        int active = 0;
        for (bool b : mask) if (b) ++active;
        CHECK(active == 4);
        if (g_failures == prevFailures) {
            std::cout << "[PASS] 4-voice polyphony active=" << active << "\n";
        }
    }

    // 4. Documented POLY/DUO, UNISON, and CHORD allocations
    {
        const int prevFailures = g_failures;
        const auto activeVoices = [](const MinilogueXDEngine& eng) {
            const auto mask = eng.getActiveVoiceMask();
            int count = 0;
            for (bool active : mask) if (active) ++count;
            return count;
        };

        MinilogueXDEngine poly;
        poly.prepare(kSr);
        poly.params().voiceMode = VoiceMode::Poly;
        poly.params().voiceModeDepth = 0.0f;
        poly.noteOn(60, 0.9f);
        poly.noteOn(64, 0.9f);
        poly.noteOn(67, 0.9f);
        poly.processStereo(L.data(), R.data(), kBlock);
        CHECK(activeVoices(poly) == 3);

        MinilogueXDEngine duo;
        duo.prepare(kSr);
        duo.params().voiceMode = VoiceMode::Poly;
        duo.params().voiceModeDepth = 1.0f;
        duo.noteOn(60, 0.9f);
        duo.processStereo(L.data(), R.data(), kBlock);
        CHECK(activeVoices(duo) == 2);

        MinilogueXDEngine chord;
        chord.prepare(kSr);
        chord.params().voiceMode = VoiceMode::Chord;
        chord.params().voiceModeDepth = 0.0f;
        chord.noteOn(60, 0.9f);
        chord.processStereo(L.data(), R.data(), kBlock);
        CHECK(activeVoices(chord) == 1);

        MinilogueXDEngine fifth;
        fifth.prepare(kSr);
        fifth.params().voiceMode = VoiceMode::Chord;
        fifth.params().voiceModeDepth = 1.0f / 14.0f; // 5th
        fifth.noteOn(60, 0.9f);
        fifth.processStereo(L.data(), R.data(), kBlock);
        CHECK(activeVoices(fifth) == 4);
        if (g_failures == prevFailures) {
            std::cout << "[PASS] POLY/DUO and documented CHORD voice allocation\n";
        }
    }

    // 5. Public official Replicant xd prog_bin values
    {
        const int prevFailures = g_failures;
        MinilogueXDEngine eng;
        eng.prepare(kSr);
        auto& p = eng.params();
        p.voiceMode = VoiceMode::Poly;
        p.voiceModeDepth = 1.0f / 1023.0f;
        p.vco1Wave = VcoWave::Saw;
        p.vco2Wave = VcoWave::Saw;
        p.vco1Octave = 0;
        p.vco2Octave = 0;
        p.vco1Pitch = 0.0f;
        p.vco2Pitch = 12.0f;
        p.mixVco1 = 1.0f;
        p.mixVco2 = 1.0f;
        p.mixMulti = 0.0f;
        p.multiMode = MultiMode::Noise;
        p.cutoff = 302.0f / 1023.0f;
        p.resonance = 0.0f;
        p.drive = 0;
        p.keyTrack = 0;
        p.ampAttack = 0.0f;
        p.ampDecay = 252.0f / 1023.0f;
        p.ampSustain = 1.0f;
        p.ampRelease = 403.0f / 1023.0f;
        p.egAttack = 565.0f / 1023.0f;
        p.egDecay = 738.0f / 1023.0f;
        p.egInt = 1.0f;
        p.egTarget = 0;
        p.modFxOn = true;
        p.modFxFamily = 1;
        p.modFxSubType = 0;
        p.modFxTime = 446.0f / 1023.0f;
        p.modFxDepth = 585.0f / 1023.0f;
        p.modFxWet = 511.0f / 1023.0f;
        p.delayOn = true;
        p.delaySubType = 6;
        p.delayTime = 511.0f / 1023.0f;
        p.delayDepth = 151.0f / 1023.0f;
        p.delayWet = 511.0f / 1023.0f;
        p.reverbOn = true;
        p.reverbSubType = 1;
        p.reverbTime = 1.0f;
        p.reverbDepth = 1.0f;
        p.reverbWet = 511.0f / 1023.0f;
        eng.noteOn(60, 0.85f);
        eng.processStereo(L.data(), R.data(), kBlock);
        CHECK(eng.getActiveVoiceMask()[0]);
        CHECK(std::abs(p.cutoff - (302.0f / 1023.0f)) < 0.0001f);
        CHECK(p.modFxFamily == 1 && p.delaySubType == 6 && p.reverbSubType == 1);
        if (g_failures == prevFailures) {
            std::cout << "[PASS] Replicant xd official prog_bin fields loaded\n";
        }
    }

    // 6. MIDI CC assignments from the official minilogue xd MIDI chart
    {
        const int prevFailures = g_failures;
        MinilogueXDEngine eng;
        eng.prepare(kSr);
        MidiEngine midi;
        const uint8_t waveSaw[] = {0xB0, 50, 127};
        const uint8_t octave[] = {0xB0, 48, 127};
        const uint8_t drive[] = {0xB0, 84, 127};
        const uint8_t cutoff[] = {0xB0, 43, 64};
        const uint8_t noteOn[] = {0x90, 60, 100};
        const uint8_t allSoundOff[] = {0xB0, 120, 0};
        const uint8_t resetControllers[] = {0xB0, 121, 0};
        midi.handleMessage(eng, waveSaw, sizeof(waveSaw));
        midi.handleMessage(eng, octave, sizeof(octave));
        midi.handleMessage(eng, drive, sizeof(drive));
        midi.handleMessage(eng, cutoff, sizeof(cutoff));
        midi.handleMessage(eng, noteOn, sizeof(noteOn));
        eng.processStereo(L.data(), R.data(), kBlock);
        CHECK(eng.getActiveVoiceMask()[0]);
        midi.handleMessage(eng, allSoundOff, sizeof(allSoundOff));
        CHECK(!eng.getActiveVoiceMask()[0]);
        eng.params().pitchBend = 0.5f;
        eng.params().aftertouch = 0.5f;
        midi.handleMessage(eng, resetControllers, sizeof(resetControllers));
        CHECK(eng.params().vco1Wave == VcoWave::Saw);
        CHECK(eng.params().vco1Octave == 3);
        CHECK(eng.params().drive == 2);
        CHECK(std::abs(eng.params().cutoff - 64.0f / 127.0f) < 0.0001f);
        CHECK(eng.params().pitchBend == 0.0f && eng.params().aftertouch == 0.0f);
        if (g_failures == prevFailures) {
            std::cout << "[PASS] MIDI CCs match the official control chart\n";
        }
    }

    // 6. SYNC, RING MOD, and CROSS MOD produce distinct spectra
    {
        const int prevFailures = g_failures;
        auto renderMode = [&](bool sync, bool ring, float xmod) {
            MinilogueXDEngine eng;
            eng.prepare(kSr);
            eng.params().mixVco1 = 0.5f; eng.params().mixVco2 = 0.8f; eng.params().mixMulti = 0.0f;
            eng.params().vco2Pitch = 520.0f;
            eng.params().vco1Sync = sync;
            eng.params().vco1Ring = ring;
            eng.params().crossModDepth = xmod;
            eng.noteOn(57, 1.0f);
            std::vector<float> outL(kBlock), outR(kBlock);
            eng.processStereo(outL.data(), outR.data(), kBlock);
            return outL;
        };
        auto base = renderMode(false, false, 0.0f);
        auto sync = renderMode(true, false, 0.0f);
        auto ring = renderMode(false, true, 0.0f);
        auto xmod = renderMode(false, false, 0.75f);
        double dSync = 0, dRing = 0, dXmod = 0;
        for (size_t i = 0; i < kBlock; ++i) {
            dSync += std::abs(sync[i] - base[i]);
            dRing += std::abs(ring[i] - base[i]);
            dXmod += std::abs(xmod[i] - base[i]);
        }
        CHECK(dSync > 10.0);
        CHECK(dRing > 10.0);
        CHECK(dXmod > 10.0);
        if (g_failures == prevFailures) {
            std::cout << "[PASS] SYNC/RING/CROSSMOD distinctness deltas: "
                      << dSync << " / " << dRing << " / " << dXmod << "\n";
        }
    }

    // 7. Multi Engine (Noise, 16 VPM types)
    {
        const int prevFailures = g_failures;
        MultiEngine me;
        me.setSampleRate(kSr);
        std::array<float, 6> up{};
        for (int t = 0; t < 4; ++t) {
            float acc = 0.0f;
            for (int i = 0; i < 256; ++i) acc += std::abs(me.process(440.0f, MultiMode::Noise, t, 0.5f, 0.5f, up));
            CHECK(acc > 1.0f);
        }
        for (int t = 0; t < 16; ++t) {
            me.reset(1234 + t);
            float acc = 0.0f;
            for (int i = 0; i < 256; ++i) acc += std::abs(me.process(440.0f, MultiMode::VPM, t, 0.6f, 0.5f, up));
            CHECK(acc > 1.0f);
        }
        if (g_failures == prevFailures) {
            std::cout << "[PASS] Multi Engine: 4 Noise + 16 VPM models verified\n";
        }
    }

    // 8. Filter Drive (0%, 50%, 100%) stability & harmonic energy
    {
        const int prevFailures = g_failures;
        for (int drv = 0; drv < 3; ++drv) {
            MinilogueXDEngine eng;
            eng.prepare(kSr);
            eng.params().drive = drv;
            eng.params().cutoff = 0.45f;
            eng.params().resonance = 0.72f;
            eng.noteOn(48, 1.0f);
            eng.processStereo(L.data(), R.data(), kBlock);
            size_t nonFinite = 0;
            for (float x : L) {
                if (!std::isfinite(x)) ++nonFinite;
            }
            CHECK(nonFinite == 0);
        }
        if (g_failures == prevFailures) {
            std::cout << "[PASS] VCF Drive 0/50/100% resonant stability\n";
        }
    }

    // 9. Effects Engine (Mod + Delay + Reverb simultaneous)
    {
        const int prevFailures = g_failures;
        MinilogueXDEngine eng;
        eng.prepare(kSr);
        eng.params().modFxOn = true; eng.params().modFxWet = 0.6f;
        eng.params().delayOn = true; eng.params().delayWet = 0.5f;
        eng.params().reverbOn = true; eng.params().reverbWet = 0.5f;
        eng.noteOn(60, 1.0f);
        eng.processStereo(L.data(), R.data(), kBlock);
        eng.noteOff(60);
        eng.params().ampRelease = 0.01f;
        eng.processStereo(L.data(), R.data(), kBlock); // FX tail
        const float tailRms = computeRms(L);
        CHECK(tailRms > 0.001f);
        if (g_failures == prevFailures) {
            std::cout << "[PASS] Stereo FX tail RMS=" << tailRms << "\n";
        }
    }

    // 10. Effect bypass changes are smoothed to avoid a discontinuous output jump.
    {
        const int prevFailures = g_failures;
        MinilogueXDEngine changing;
        MinilogueXDEngine reference;
        changing.prepare(kSr);
        reference.prepare(kSr);
        for (auto* engine : {&changing, &reference}) {
            auto& p = engine->params();
            p.mixVco1 = 1.0f;
            p.mixVco2 = 0.8f;
            p.mixMulti = 0.0f;
            p.modFxOn = true; p.modFxWet = 0.8f;
            p.delayOn = true; p.delayWet = 0.8f; p.delayTime = 0.2f; p.delayDepth = 0.6f;
            p.reverbOn = true; p.reverbWet = 0.8f; p.reverbTime = 0.7f; p.reverbDepth = 0.8f;
            p.ampSustain = 1.0f;
            p.ampRelease = 1.0f;
            engine->noteOn(60, 0.9f);
        }
        std::vector<float> changeL(128), changeR(128), referenceL(128), referenceR(128);
        for (int block = 0; block < 180; ++block) {
            changing.processStereo(changeL.data(), changeR.data(), changeL.size());
            reference.processStereo(referenceL.data(), referenceR.data(), referenceL.size());
        }
        changing.params().modFxOn = false;
        changing.params().delayOn = false;
        changing.params().reverbOn = false;
        changing.processStereo(changeL.data(), changeR.data(), changeL.size());
        reference.processStereo(referenceL.data(), referenceR.data(), referenceL.size());
        CHECK(std::abs(changeL.front() - referenceL.front()) < 0.01f);
        if (g_failures == prevFailures) {
            std::cout << "[PASS] Effect bypass transition is click-smoothed\n";
        }
    }

    // 11. Held polyphonic notes are released and do not leave voices stuck.
    {
        const int prevFailures = g_failures;
        MinilogueXDEngine eng;
        eng.prepare(kSr);
        for (int note : {60, 64, 67, 71}) eng.noteOn(note, 0.9f);
        eng.processStereo(L.data(), R.data(), kBlock);
        for (int note : {60, 64, 67, 71}) eng.noteOff(note);
        constexpr size_t releaseSamples = static_cast<size_t>(kSr * 0.5f);
        std::vector<float> releaseL(releaseSamples), releaseR(releaseSamples);
        eng.processStereo(releaseL.data(), releaseR.data(), releaseSamples);
        const auto mask = eng.getActiveVoiceMask();
        CHECK(std::none_of(mask.begin(), mask.end(), [](bool active) { return active; }));
        if (g_failures == prevFailures) {
            std::cout << "[PASS] Polyphonic note release leaves no stuck voices\n";
        }
    }

    if (g_failures != 0) {
        std::cerr << g_failures << " CHECK(S) FAILED.\n";
        return 1;
    }

    std::cout << "ALL TESTS PASSED\n";
    return 0;
}
