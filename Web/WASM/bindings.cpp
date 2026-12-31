#include <algorithm>
#include <algorithm>
#include <array>
#include <cstddef>
#include <cstdint>
#include <new>
#include <emscripten/emscripten.h>
#include "../../Core/AudioEngine/MinilogueXDEngine.hpp"
#include "../../Core/Parameters/SynthParamAccess.hpp"

using namespace minilogue_xd;

namespace {

constexpr size_t kMaxFrames = 512;

struct WasmMinilogueXD {
    MinilogueXDEngine engine;
    std::array<float, kMaxFrames> left{};
    std::array<float, kMaxFrames> right{};

    bool setParam(const char* key, float value) noexcept {
        return setSynthParam(engine.params(), key, value);
    }

    void process(size_t frames) noexcept {
        const size_t count = std::min(frames, kMaxFrames);
        engine.processStereo(left.data(), right.data(), count);
        if (frames > count) {
            std::fill(left.begin() + static_cast<std::ptrdiff_t>(count), left.end(), 0.0f);
            std::fill(right.begin() + static_cast<std::ptrdiff_t>(count), right.end(), 0.0f);
        }
    }

    int activeVoiceMask() const noexcept {
        const auto active = engine.getActiveVoiceMask();
        int mask = 0;
        for (size_t i = 0; i < active.size(); ++i) {
            if (active[i]) mask |= 1 << i;
        }
        return mask;
    }
};

} // namespace

extern "C" {

EMSCRIPTEN_KEEPALIVE WasmMinilogueXD* minilogue_xd_create(float sampleRate) {
    auto* synth = new (std::nothrow) WasmMinilogueXD();
    if (synth != nullptr) synth->engine.prepare(sampleRate);
    return synth;
}

EMSCRIPTEN_KEEPALIVE void minilogue_xd_destroy(WasmMinilogueXD* synth) {
    delete synth;
}

EMSCRIPTEN_KEEPALIVE int minilogue_xd_set_param(WasmMinilogueXD* synth, const char* key, float value) {
    return synth != nullptr && synth->setParam(key, value) ? 1 : 0;
}

EMSCRIPTEN_KEEPALIVE void minilogue_xd_note_on(WasmMinilogueXD* synth, int note, float velocity) {
    if (synth != nullptr) synth->engine.noteOn(note, velocity);
}

EMSCRIPTEN_KEEPALIVE void minilogue_xd_note_off(WasmMinilogueXD* synth, int note) {
    if (synth != nullptr) synth->engine.noteOff(note);
}

EMSCRIPTEN_KEEPALIVE void minilogue_xd_all_notes_off(WasmMinilogueXD* synth) {
    if (synth != nullptr) synth->engine.allNotesOff();
}

EMSCRIPTEN_KEEPALIVE void minilogue_xd_all_sound_off(WasmMinilogueXD* synth) {
    if (synth != nullptr) synth->engine.allSoundOff();
}

EMSCRIPTEN_KEEPALIVE void minilogue_xd_process(WasmMinilogueXD* synth, size_t frames) {
    if (synth != nullptr) synth->process(frames);
}

EMSCRIPTEN_KEEPALIVE uintptr_t minilogue_xd_left_buffer(const WasmMinilogueXD* synth) {
    return synth == nullptr ? 0 : reinterpret_cast<uintptr_t>(synth->left.data());
}

EMSCRIPTEN_KEEPALIVE uintptr_t minilogue_xd_right_buffer(const WasmMinilogueXD* synth) {
    return synth == nullptr ? 0 : reinterpret_cast<uintptr_t>(synth->right.data());
}

EMSCRIPTEN_KEEPALIVE int minilogue_xd_active_voice_mask(const WasmMinilogueXD* synth) {
    return synth == nullptr ? 0 : synth->activeVoiceMask();
}

}
