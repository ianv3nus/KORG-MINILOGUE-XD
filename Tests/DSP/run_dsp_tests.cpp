#include <iostream>
#include <cmath>
#include <vector>
#include <cassert>
#include "../../Core/AudioEngine/MinilogueXDEngine.hpp"

using namespace minilogue_xd;

static float computeRms(const std::vector<float>& buf) {
    double sum = 0.0;
    for (float x : buf) sum += static_cast<double>(x) * static_cast<double>(x);
    return static_cast<float>(std::sqrt(sum / buf.size()));
}

static int countZeroCrossings(const std::vector<float>& buf) {
    int c = 0;
    for (size_t i = 1; i < buf.size(); ++i) {
        if (buf[i - 1] <= 0.0f && buf[i] > 0.0f) ++c;
    }
    return c;
}

int main() {
    constexpr float kSr = 48000.0f;
    constexpr size_t kBlock = 4096;
    std::vector<float> L(kBlock), R(kBlock);

    // 1. VCO 1 Saw pitch accuracy test (A4 = 440 Hz)
    {
        MinilogueXDEngine eng;
        eng.prepare(kSr);
        eng.params().mixVco1 = 1.0f; eng.params().mixVco2 = 0.0f; eng.params().mixMulti = 0.0f;
        eng.params().cutoff = 1.0f; eng.params().resonance = 0.0f; eng.params().egInt = 0.0f;
        eng.noteOn(69, 1.0f);
        eng.processStereo(L.data(), R.data(), kBlock);
        float estFreq = countZeroCrossings(L) * (kSr / kBlock);
        assert(std::abs(estFreq - 440.0f) < 20.0f);
        assert(computeRms(L) > 0.05f);
        std::cout << "[PASS] VCO1 A4 pitch ~" << estFreq << " Hz, RMS=" << computeRms(L) << "\n";
    }

    // 2. Polyphony test (4 simultaneous notes)
    {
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
        assert(active == 4);
        std::cout << "[PASS] 4-voice polyphony active=" << active << "\n";
    }

    // 3. SYNC, RING MOD, and CROSS MOD produce distinct spectra
    {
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
        assert(dSync > 10.0 && dRing > 10.0 && dXmod > 10.0);
        std::cout << "[PASS] SYNC/RING/CROSSMOD distinctness deltas: " << dSync << " / " << dRing << " / " << dXmod << "\n";
    }

    // 4. Multi Engine (Noise, 16 VPM types, User)
    {
        MultiEngine me;
        me.setSampleRate(kSr);
        std::array<float, 6> up{};
        for (int t = 0; t < 4; ++t) {
            float acc = 0.0f;
            for (int i = 0; i < 256; ++i) acc += std::abs(me.process(440.0f, MultiMode::Noise, t, 0.5f, 0.5f, up));
            assert(acc > 1.0f);
        }
        for (int t = 0; t < 16; ++t) {
            me.reset(1234 + t);
            float acc = 0.0f;
            for (int i = 0; i < 256; ++i) acc += std::abs(me.process(440.0f, MultiMode::VPM, t, 0.6f, 0.5f, up));
            assert(acc > 1.0f);
        }
        std::cout << "[PASS] Multi Engine: 4 Noise + 16 VPM models verified\n";
    }

    // 5. Filter Drive (0%, 50%, 100%) stability & harmonic energy
    {
        for (int drv = 0; drv < 3; ++drv) {
            MinilogueXDEngine eng;
            eng.prepare(kSr);
            eng.params().drive = drv;
            eng.params().cutoff = 0.45f;
            eng.params().resonance = 0.72f;
            eng.noteOn(48, 1.0f);
            eng.processStereo(L.data(), R.data(), kBlock);
            for (float x : L) assert(std::isfinite(x));
        }
        std::cout << "[PASS] VCF Drive 0/50/100% resonant stability\n";
    }

    // 6. Effects Engine (Mod + Delay + Reverb simultaneous)
    {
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
        assert(computeRms(L) > 0.001f);
        std::cout << "[PASS] Stereo FX tail RMS=" << computeRms(L) << "\n";
    }

    std::cout << "ALL C++20 DSP CORE TESTS PASSED.\n";
    return 0;
}
