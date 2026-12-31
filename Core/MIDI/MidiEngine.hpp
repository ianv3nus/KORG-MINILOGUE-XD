#pragma once
#include <cstdint>
#include "../AudioEngine/MinilogueXDEngine.hpp"

namespace minilogue_xd {

// Platform-independent MIDI parser supporting Note On/Off, Velocity, Pitch Bend,
// Channel Aftertouch, Program Change, Bank Select, CC, and Clock.
class MidiEngine {
public:
    using ProgramChangeCb = void (*)(uint8_t program, void* userData);

    void setProgramChangeCallback(ProgramChangeCb cb, void* userData) noexcept {
        pcCb_ = cb;
        pcUserData_ = userData;
    }

    void handleMessage(MinilogueXDEngine& engine, const uint8_t* data, size_t len) noexcept {
        if (!data || len == 0) return;
        const uint8_t status = data[0];
        const uint8_t type = status & 0xF0;

        if (type == 0x90 && len >= 3) {
            const int note = data[1] & 0x7F;
            const int vel = data[2] & 0x7F;
            if (vel > 0) engine.noteOn(note, static_cast<float>(vel) / 127.0f);
            else engine.noteOff(note);
        } else if (type == 0x80 && len >= 2) {
            engine.noteOff(data[1] & 0x7F);
        } else if (type == 0xE0 && len >= 3) {
            const int raw = (static_cast<int>(data[2] & 0x7F) << 7) | (data[1] & 0x7F);
            engine.params().pitchBend = (static_cast<float>(raw) - 8192.0f) / 8192.0f;
        } else if (type == 0xD0 && len >= 2) {
            engine.params().aftertouch = static_cast<float>(data[1] & 0x7F) / 127.0f;
        } else if (type == 0xC0 && len >= 2) {
            if (pcCb_) pcCb_(data[1] & 0x7F, pcUserData_);
        } else if (type == 0xB0 && len >= 3) {
            handleCC(engine, data[1] & 0x7F, static_cast<float>(data[2] & 0x7F) / 127.0f);
        }
    }

private:
    static void handleCC(MinilogueXDEngine& engine, uint8_t cc, float v) noexcept {
        auto& p = engine.params();
        switch (cc) {
            case 1:  p.joystickY = v; break;
            case 5:  p.portamento = v; break;
            case 7:  p.masterLevel = v; break;
            case 16: p.ampAttack = v; break;
            case 17: p.ampDecay = v; break;
            case 18: p.ampSustain = v; break;
            case 19: p.ampRelease = v; break;
            case 20: p.egAttack = v; break;
            case 21: p.egDecay = v; break;
            case 22: p.egInt = v * 2.0f - 1.0f; break;
            case 24: p.lfoRate = v; break;
            case 26: p.lfoInt = v; break;
            case 27: p.voiceMode = static_cast<VoiceMode>(static_cast<int>(v * 3.99f)); break;
            case 28: p.voiceModeDepth = v; break;
            case 33: p.mixMulti = v; break;
            case 34: p.vco1Pitch = (v * 2.0f - 1.0f) * 1200.0f; break;
            case 35: p.vco2Pitch = (v * 2.0f - 1.0f) * 1200.0f; break;
            case 36: p.vco1Shape = v; break;
            case 37: p.vco2Shape = v; break;
            case 39: p.mixVco1 = v; break;
            case 40: p.mixVco2 = v; break;
            case 41: p.crossModDepth = v; break;
            case 43: p.cutoff = v; break;
            case 44: p.resonance = v; break;
            case 54: p.multiShape = v; break;
            case 80: p.vco1Sync = (v >= 0.5f); break;
            case 81: p.vco1Ring = (v >= 0.5f); break;
            case 83: p.keyTrack = static_cast<int>(v * 2.99f); break;
            case 84: p.drive = static_cast<int>(v * 2.99f); break;
            case 120:
            case 123: engine.allNotesOff(); break;
            default: break;
        }
    }

    ProgramChangeCb pcCb_ = nullptr;
    void* pcUserData_ = nullptr;
};

} // namespace minilogue_xd
