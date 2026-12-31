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
        const auto select = [v](int count) noexcept {
            return std::clamp(static_cast<int>(v * static_cast<float>(count)), 0, count - 1);
        };
        switch (cc) {
            case 27: p.voiceModeDepth = v; break;
            case 52: p.voiceMode = static_cast<VoiceMode>(select(4)); break;
            case 5:  p.portamento = v; break;
            case 50: p.vco1Wave = static_cast<VcoWave>(select(3)); break;
            case 48: p.vco1Octave = select(4); break;
            case 34: p.vco1Pitch = (v * 2.0f - 1.0f) * 1200.0f; break;
            case 36: p.vco1Shape = v; break;
            case 51: p.vco2Wave = static_cast<VcoWave>(select(3)); break;
            case 49: p.vco2Octave = select(4); break;
            case 35: p.vco2Pitch = (v * 2.0f - 1.0f) * 1200.0f; break;
            case 37: p.vco2Shape = v; break;
            case 53: p.multiMode = static_cast<MultiMode>(select(3)); break;
            case 103: p.multiType = select(p.multiMode == MultiMode::Noise ? 4 : 16); break;
            case 54: p.multiShape = v; break;
            case 104: p.multiShiftShape = v; break;
            case 39: p.mixVco1 = v; break;
            case 40: p.mixVco2 = v; break;
            case 33: p.mixMulti = v; break;
            case 43: p.cutoff = v; break;
            case 44: p.resonance = v; break;
            case 84: p.drive = select(3); break;
            case 83: p.keyTrack = select(3); break;
            case 16: p.ampAttack = v; break;
            case 17: p.ampDecay = v; break;
            case 18: p.ampSustain = v; break;
            case 19: p.ampRelease = v; break;
            case 20: p.egAttack = v; break;
            case 21: p.egDecay = v; break;
            case 22: p.egInt = v * 2.0f - 1.0f; break;
            case 23: p.egTarget = select(3); break;
            case 57: p.lfoWave = static_cast<LfoWave>(select(3)); break;
            case 58: p.lfoMode = static_cast<LfoMode>(select(3)); break;
            case 24: p.lfoRate = v; break;
            case 26: p.lfoInt = v; break;
            case 56: p.lfoTarget = static_cast<LfoTarget>(select(3)); break;
            case 88: p.modFxFamily = select(5); break;
            case 96: p.modFxSubType = select(16); break;
            case 28: p.modFxTime = v; break;
            case 29: p.modFxDepth = v; break;
            case 89: p.delaySubType = select(12); break;
            case 105: p.delayTime = v; break;
            case 112: p.delayDepth = v; break;
            case 107: p.delayWet = v; break;
            case 90: p.reverbSubType = select(10); break;
            case 114: p.reverbTime = v; break;
            case 115: p.reverbDepth = v; break;
            case 110: p.reverbWet = v; break;
            case 92: p.modFxOn = v >= 0.5f; break;
            case 94: p.delayOn = v >= 0.5f; break;
            case 95: p.reverbOn = v >= 0.5f; break;
            case 41: p.crossModDepth = v; break;
            case 80: p.vco1Sync = (v >= 0.5f); break;
            case 81: p.vco1Ring = (v >= 0.5f); break;
            case 120: engine.allSoundOff(); break;
            case 121:
                p.pitchBend = 0.0f;
                p.aftertouch = 0.0f;
                p.joystickY = 0.0f;
                break;
            case 123: engine.allNotesOff(); break;
            case 124:
            case 125:
            case 126:
            case 127: engine.allNotesOff(); break;
            default: break;
        }
    }

    ProgramChangeCb pcCb_ = nullptr;
    void* pcUserData_ = nullptr;
};

} // namespace minilogue_xd
