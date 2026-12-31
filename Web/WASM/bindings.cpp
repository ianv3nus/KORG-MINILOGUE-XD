#include <emscripten/bind.h>
#include "../../Core/AudioEngine/MinilogueXDEngine.hpp"
#include "../../Core/MIDI/MidiEngine.hpp"

using namespace emscripten;
using namespace minilogue_xd;

// Thin Emscripten WASM wrapper exposing the exact same C++20 MinilogueXDEngine
// used by Desktop Standalone, VST3, Android, and iOS.
class WasmMinilogueXD {
public:
    void prepare(float sampleRate) { engine_.prepare(sampleRate); }
    void noteOn(int note, float vel) { engine_.noteOn(note, vel); }
    void noteOff(int note) { engine_.noteOff(note); }
    void allNotesOff() { engine_.allNotesOff(); }

    void setParam(const std::string& key, float val) {
        auto& p = engine_.params();
        if (key == "masterLevel") p.masterLevel = val;
        else if (key == "tempo") p.tempo = val;
        else if (key == "cutoff") p.cutoff = val;
        else if (key == "resonance") p.resonance = val;
        else if (key == "drive") p.drive = static_cast<int>(val);
        else if (key == "keyTrack") p.keyTrack = static_cast<int>(val);
        else if (key == "vco1Shape") p.vco1Shape = val;
        else if (key == "vco2Shape") p.vco2Shape = val;
        else if (key == "crossModDepth") p.crossModDepth = val;
        else if (key == "mixVco1") p.mixVco1 = val;
        else if (key == "mixVco2") p.mixVco2 = val;
        else if (key == "mixMulti") p.mixMulti = val;
        else if (key == "ampAttack") p.ampAttack = val;
        else if (key == "ampDecay") p.ampDecay = val;
        else if (key == "ampSustain") p.ampSustain = val;
        else if (key == "ampRelease") p.ampRelease = val;
        else if (key == "egAttack") p.egAttack = val;
        else if (key == "egDecay") p.egDecay = val;
        else if (key == "egInt") p.egInt = val;
        else if (key == "lfoRate") p.lfoRate = val;
        else if (key == "lfoInt") p.lfoInt = val;
    }

    void processBlock(uintptr_t ptrL, uintptr_t ptrR, size_t n) {
        engine_.processStereo(reinterpret_cast<float*>(ptrL), reinterpret_cast<float*>(ptrR), n);
    }

private:
    MinilogueXDEngine engine_;
};

EMSCRIPTEN_BINDINGS(minilogue_xd_wasm) {
    class_<WasmMinilogueXD>("WasmMinilogueXD")
        .constructor<>()
        .function("prepare", &WasmMinilogueXD::prepare)
        .function("noteOn", &WasmMinilogueXD::noteOn)
        .function("noteOff", &WasmMinilogueXD::noteOff)
        .function("allNotesOff", &WasmMinilogueXD::allNotesOff)
        .function("setParam", &WasmMinilogueXD::setParam)
        .function("processBlock", &WasmMinilogueXD::processBlock);
}
