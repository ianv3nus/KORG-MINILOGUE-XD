#pragma once
#include "../VoiceManager/VoiceManager.hpp"
#include <algorithm>
#include <cstddef>
#include <cmath>
#include <cstring>

namespace minilogue_xd {

inline bool setSynthParam(SynthParams& p, const char* key, float value) noexcept {
    if (key == nullptr || !std::isfinite(value)) return false;

    if (std::strcmp(key, "masterLevel") == 0) p.masterLevel = value;
    else if (std::strcmp(key, "tempo") == 0) p.tempo = value;
    else if (std::strcmp(key, "portamento") == 0) p.portamento = value;
    else if (std::strcmp(key, "portamentoMode") == 0) p.portamentoMode = std::clamp(static_cast<int>(value), 0, 2);
    else if (std::strcmp(key, "voiceMode") == 0) p.voiceMode = static_cast<VoiceMode>(std::clamp(static_cast<int>(value), 0, 3));
    else if (std::strcmp(key, "voiceModeDepth") == 0) p.voiceModeDepth = value;
    else if (std::strcmp(key, "vco1Wave") == 0) p.vco1Wave = static_cast<VcoWave>(std::clamp(static_cast<int>(value), 0, 2));
    else if (std::strcmp(key, "vco1Octave") == 0) p.vco1Octave = std::clamp(static_cast<int>(value), 0, 3);
    else if (std::strcmp(key, "vco1Pitch") == 0) p.vco1Pitch = value;
    else if (std::strcmp(key, "vco1Shape") == 0) p.vco1Shape = value;
    else if (std::strcmp(key, "vco1Sync") == 0) p.vco1Sync = value > 0.5f;
    else if (std::strcmp(key, "vco1Ring") == 0) p.vco1Ring = value > 0.5f;
    else if (std::strcmp(key, "vco2Wave") == 0) p.vco2Wave = static_cast<VcoWave>(std::clamp(static_cast<int>(value), 0, 2));
    else if (std::strcmp(key, "vco2Octave") == 0) p.vco2Octave = std::clamp(static_cast<int>(value), 0, 3);
    else if (std::strcmp(key, "vco2Pitch") == 0) p.vco2Pitch = value;
    else if (std::strcmp(key, "vco2Shape") == 0) p.vco2Shape = value;
    else if (std::strcmp(key, "crossModDepth") == 0) p.crossModDepth = value;
    else if (std::strcmp(key, "multiMode") == 0) p.multiMode = static_cast<MultiMode>(std::clamp(static_cast<int>(value), 0, 2));
    else if (std::strcmp(key, "multiType") == 0) p.multiType = std::clamp(static_cast<int>(value), 0, 15);
    else if (std::strcmp(key, "multiShape") == 0) p.multiShape = value;
    else if (std::strcmp(key, "multiShiftShape") == 0) p.multiShiftShape = value;
    else if (std::strncmp(key, "multiUserParam", 14) == 0) {
        const int index = key[14] >= '1' && key[14] <= '6' && key[15] == '\0' ? key[14] - '1' : -1;
        if (index < 0) return false;
        p.multiUserParams[static_cast<std::size_t>(index)] = value;
    }
    else if (std::strcmp(key, "mixVco1") == 0) p.mixVco1 = value;
    else if (std::strcmp(key, "mixVco2") == 0) p.mixVco2 = value;
    else if (std::strcmp(key, "mixMulti") == 0) p.mixMulti = value;
    else if (std::strcmp(key, "cutoff") == 0) p.cutoff = value;
    else if (std::strcmp(key, "resonance") == 0) p.resonance = value;
    else if (std::strcmp(key, "drive") == 0) p.drive = std::clamp(static_cast<int>(value), 0, 2);
    else if (std::strcmp(key, "keyTrack") == 0) p.keyTrack = std::clamp(static_cast<int>(value), 0, 2);
    else if (std::strcmp(key, "filterVelocity") == 0) p.filterVelocity = value;
    else if (std::strcmp(key, "ampAttack") == 0) p.ampAttack = value;
    else if (std::strcmp(key, "ampDecay") == 0) p.ampDecay = value;
    else if (std::strcmp(key, "ampSustain") == 0) p.ampSustain = value;
    else if (std::strcmp(key, "ampRelease") == 0) p.ampRelease = value;
    else if (std::strcmp(key, "egAttack") == 0) p.egAttack = value;
    else if (std::strcmp(key, "egDecay") == 0) p.egDecay = value;
    else if (std::strcmp(key, "egInt") == 0) p.egInt = value;
    else if (std::strcmp(key, "egTarget") == 0) p.egTarget = std::clamp(static_cast<int>(value), 0, 2);
    else if (std::strcmp(key, "lfoWave") == 0) p.lfoWave = static_cast<LfoWave>(std::clamp(static_cast<int>(value), 0, 2));
    else if (std::strcmp(key, "lfoMode") == 0) p.lfoMode = static_cast<LfoMode>(std::clamp(static_cast<int>(value), 0, 2));
    else if (std::strcmp(key, "lfoRate") == 0) p.lfoRate = value;
    else if (std::strcmp(key, "lfoInt") == 0) p.lfoInt = value;
    else if (std::strcmp(key, "lfoTarget") == 0) p.lfoTarget = static_cast<LfoTarget>(std::clamp(static_cast<int>(value), 0, 2));
    else if (std::strcmp(key, "lfoKeySync") == 0) p.lfoKeySync = value > 0.5f;
    else if (std::strcmp(key, "lfoVoiceSync") == 0) p.lfoVoiceSync = value > 0.5f;
    else if (std::strcmp(key, "modFxOn") == 0) p.modFxOn = value > 0.5f;
    else if (std::strcmp(key, "modFxFamily") == 0) p.modFxFamily = std::clamp(static_cast<int>(value), 0, 4);
    else if (std::strcmp(key, "modFxSubType") == 0) p.modFxSubType = std::clamp(static_cast<int>(value), 0, 15);
    else if (std::strcmp(key, "modFxTime") == 0) p.modFxTime = value;
    else if (std::strcmp(key, "modFxDepth") == 0) p.modFxDepth = value;
    else if (std::strcmp(key, "modFxWet") == 0) p.modFxWet = value;
    else if (std::strcmp(key, "delayOn") == 0) p.delayOn = value > 0.5f;
    else if (std::strcmp(key, "delaySubType") == 0) p.delaySubType = std::clamp(static_cast<int>(value), 0, 11);
    else if (std::strcmp(key, "delayTime") == 0) p.delayTime = value;
    else if (std::strcmp(key, "delayDepth") == 0) p.delayDepth = value;
    else if (std::strcmp(key, "delayWet") == 0) p.delayWet = value;
    else if (std::strcmp(key, "reverbOn") == 0) p.reverbOn = value > 0.5f;
    else if (std::strcmp(key, "reverbSubType") == 0) p.reverbSubType = std::clamp(static_cast<int>(value), 0, 9);
    else if (std::strcmp(key, "reverbTime") == 0) p.reverbTime = value;
    else if (std::strcmp(key, "reverbDepth") == 0) p.reverbDepth = value;
    else if (std::strcmp(key, "reverbWet") == 0) p.reverbWet = value;
    else if (std::strcmp(key, "pitchBend") == 0) p.pitchBend = value;
    else if (std::strcmp(key, "pitchBendRange") == 0) p.pitchBendRange = value;
    else if (std::strcmp(key, "joystickY") == 0) p.joystickY = value;
    else if (std::strcmp(key, "joyYPosTarget") == 0) p.joyYPosTarget = std::clamp(static_cast<int>(value), 0, 5);
    else if (std::strcmp(key, "joyYNegTarget") == 0) p.joyYNegTarget = std::clamp(static_cast<int>(value), 0, 5);
    else if (std::strcmp(key, "aftertouch") == 0) p.aftertouch = value;
    else if (std::strcmp(key, "microtuningId") == 0) p.microtuningId = std::clamp(static_cast<int>(value), 0, 11);
    else if (std::strcmp(key, "scaleKey") == 0) p.scaleKey = ((static_cast<int>(value) % 12) + 12) % 12;
    else if (std::strcmp(key, "programTuning") == 0) p.programTuningCents = value;
    else if (std::strcmp(key, "transpose") == 0) p.transposeSemitones = static_cast<int>(value);
    else return false;
    return true;
}

} // namespace minilogue_xd
