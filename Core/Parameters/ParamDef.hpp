#pragma once
#include <cstdint>
#include <array>
#include <string_view>

namespace minilogue_xd {

static constexpr uint32_t kPresetFormatVersion = 1;
static constexpr size_t kNumVoices = 4;
static constexpr size_t kNumSteps = 16;
static constexpr size_t kNumMotionLanes = 4;
static constexpr size_t kNumUserOscSlots = 16;

enum class ParamId : uint16_t {
    // Master & Voice
    MasterLevel = 0,
    Tempo,
    Octave,
    Portamento,
    PortamentoMode,     // 0: Auto, 1: On, 2: BPM
    VoiceMode,          // 0: Poly, 1: Unison, 2: Chord, 3: Arp/Latch
    VoiceModeDepth,

    // VCO 1
    Vco1Wave,           // 0: Sqr, 1: Tri, 2: Saw
    Vco1Octave,         // 0: 16', 1: 8', 2: 4', 3: 2'
    Vco1Pitch,          // -1200..+1200 cents
    Vco1Shape,          // 0..1
    Vco1Sync,           // 0: Off, 1: On
    Vco1Ring,           // 0: Off, 1: On

    // VCO 2
    Vco2Wave,           // 0: Sqr, 1: Tri, 2: Saw
    Vco2Octave,         // 0: 16', 1: 8', 2: 4', 3: 2'
    Vco2Pitch,          // -1200..+1200 cents
    Vco2Shape,          // 0..1
    CrossModDepth,      // 0..1

    // Multi Engine
    MultiMode,          // 0: Noise, 1: VPM, 2: User
    MultiType,          // Noise 0..3, VPM 0..15, User 0..15
    MultiShape,         // 0..1
    MultiShiftShape,    // 0..1 (Ratio Offset for VPM, param for User)
    MultiUserParam1,
    MultiUserParam2,
    MultiUserParam3,
    MultiUserParam4,
    MultiUserParam5,
    MultiUserParam6,

    // Mixer
    MixVco1,
    MixVco2,
    MixMulti,

    // Filter
    Cutoff,             // 0..1 normalized (exponential 20Hz..20kHz)
    Resonance,          // 0..1
    Drive,              // 0: 0%, 1: 50%, 2: 100%
    KeyTrack,           // 0: 0%, 1: 50%, 2: 100% (centered at C4 = MIDI 60)
    FilterVelocity,     // 0..1

    // AMP EG
    AmpAttack,
    AmpDecay,
    AmpSustain,
    AmpRelease,

    // Mod EG
    EgAttack,
    EgDecay,
    EgInt,              // -1..+1
    EgTarget,           // 0: Pitch, 1: Pitch2, 2: Cutoff

    // LFO
    LfoWave,            // 0: Sqr, 1: Tri, 2: Saw
    LfoMode,            // 0: 1-Shot, 1: Normal, 2: BPM
    LfoRate,            // 0..1 (0.05..28 Hz in Normal/1-Shot, divisions in BPM)
    LfoInt,             // 0..1
    LfoTarget,          // 0: Pitch, 1: Shape, 2: Cutoff
    LfoKeySync,         // 0: Off, 1: On
    LfoVoiceSync,       // 0: Off, 1: On

    // Effects
    ModFxOn,            // 0: Off, 1: On
    ModFxFamily,        // 0: Chorus, 1: Ensemble, 2: Phaser, 3: Flanger, 4: User
    ModFxSubType,       // Chorus 0..7, Ensemble 0..2, Phaser 0..7, Flanger 0..7, User 0..15
    ModFxTime,
    ModFxDepth,
    ModFxWet,

    DelayOn,
    DelaySubType,       // 0..11 (12 models) + 8 User slots
    DelayTime,
    DelayDepth,
    DelayWet,

    ReverbOn,
    ReverbSubType,      // 0..9 (10 models) + 8 User slots
    ReverbTime,
    ReverbDepth,
    ReverbWet,

    // Performance & Tuning
    PitchBend,          // -1..+1
    PitchBendRange,     // 1..12 semitones
    JoystickY,          // -1..+1
    JoyYPosTarget,      // 0: Cutoff, 1: LFO Int, 2: CrossMod, 3: Shape, 4: MultiShape, 5: Pitch2
    JoyYNegTarget,
    Aftertouch,         // 0..1
    MicrotuningId,      // 0..11
    ScaleKey,           // 0..11 (C..B)
    ProgramTuning,      // -50..+50 cents
    Transpose,          // -12..+12 semitones
    Oversampling,       // 0: 1x, 1: 2x, 2: 4x

    Count
};

struct ParamMetadata {
    ParamId id;
    const char* key;
    const char* label;
    float minVal;
    float maxVal;
    float defaultVal;
    int midiCC; // -1 if unassigned
    bool discrete;
};

static constexpr std::array<ParamMetadata, 36> kCoreParamMetadata = {{
    {ParamId::MasterLevel, "masterLevel", "MASTER", 0.f, 1.f, 0.78f, 7, false},
    {ParamId::Tempo, "tempo", "TEMPO", 56.f, 240.f, 120.f, -1, false},
    {ParamId::Portamento, "portamento", "PORTAMENTO", 0.f, 1.f, 0.0f, 5, false},
    {ParamId::VoiceMode, "voiceMode", "VOICE MODE", 0.f, 3.f, 0.f, 27, true},
    {ParamId::VoiceModeDepth, "voiceModeDepth", "MODE DEPTH", 0.f, 1.f, 0.25f, 28, false},
    {ParamId::Vco1Wave, "vco1Wave", "VCO1 WAVE", 0.f, 2.f, 2.f, 50, true},
    {ParamId::Vco1Octave, "vco1Octave", "VCO1 OCT", 0.f, 3.f, 1.f, 48, true},
    {ParamId::Vco1Pitch, "vco1Pitch", "VCO1 PITCH", -1200.f, 1200.f, 0.f, 34, false},
    {ParamId::Vco1Shape, "vco1Shape", "VCO1 SHAPE", 0.f, 1.f, 0.0f, 36, false},
    {ParamId::Vco1Sync, "vco1Sync", "SYNC", 0.f, 1.f, 0.f, 80, true},
    {ParamId::Vco1Ring, "vco1Ring", "RING", 0.f, 1.f, 0.f, 81, true},
    {ParamId::Vco2Wave, "vco2Wave", "VCO2 WAVE", 0.f, 2.f, 2.f, 51, true},
    {ParamId::Vco2Octave, "vco2Octave", "VCO2 OCT", 0.f, 3.f, 1.f, 49, true},
    {ParamId::Vco2Pitch, "vco2Pitch", "VCO2 PITCH", -1200.f, 1200.f, 7.f, 35, false},
    {ParamId::Vco2Shape, "vco2Shape", "VCO2 SHAPE", 0.f, 1.f, 0.0f, 37, false},
    {ParamId::CrossModDepth, "crossModDepth", "CROSS MOD", 0.f, 1.f, 0.0f, 41, false},
    {ParamId::MultiMode, "multiMode", "MULTI MODE", 0.f, 2.f, 1.f, 52, true},
    {ParamId::MultiType, "multiType", "MULTI TYPE", 0.f, 15.f, 0.f, 53, true},
    {ParamId::MultiShape, "multiShape", "MULTI SHAPE", 0.f, 1.f, 0.35f, 54, false},
    {ParamId::MixVco1, "mixVco1", "MIX VCO1", 0.f, 1.f, 0.85f, 39, false},
    {ParamId::MixVco2, "mixVco2", "MIX VCO2", 0.f, 1.f, 0.55f, 40, false},
    {ParamId::MixMulti, "mixMulti", "MIX MULTI", 0.f, 1.f, 0.2f, 33, false},
    {ParamId::Cutoff, "cutoff", "CUTOFF", 0.f, 1.f, 0.65f, 43, false},
    {ParamId::Resonance, "resonance", "RESONANCE", 0.f, 1.f, 0.22f, 44, false},
    {ParamId::Drive, "drive", "DRIVE", 0.f, 2.f, 0.f, 84, true},
    {ParamId::KeyTrack, "keyTrack", "KEY TRACK", 0.f, 2.f, 1.f, 83, true},
    {ParamId::AmpAttack, "ampAttack", "AMP ATK", 0.f, 1.f, 0.02f, 16, false},
    {ParamId::AmpDecay, "ampDecay", "AMP DCY", 0.f, 1.f, 0.42f, 17, false},
    {ParamId::AmpSustain, "ampSustain", "AMP SUS", 0.f, 1.f, 0.72f, 18, false},
    {ParamId::AmpRelease, "ampRelease", "AMP REL", 0.f, 1.f, 0.28f, 19, false},
    {ParamId::EgAttack, "egAttack", "EG ATK", 0.f, 1.f, 0.01f, 20, false},
    {ParamId::EgDecay, "egDecay", "EG DCY", 0.f, 1.f, 0.36f, 21, false},
    {ParamId::EgInt, "egInt", "EG INT", -1.f, 1.f, 0.35f, 22, false},
    {ParamId::EgTarget, "egTarget", "EG TARGET", 0.f, 2.f, 2.f, 66, true},
    {ParamId::LfoRate, "lfoRate", "LFO RATE", 0.f, 1.f, 0.32f, 24, false},
    {ParamId::LfoInt, "lfoInt", "LFO INT", 0.f, 1.f, 0.0f, 26, false},
}};

} // namespace minilogue_xd
