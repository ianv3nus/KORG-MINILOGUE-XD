#include <juce_audio_processors/juce_audio_processors.h>
#include "../../Core/AudioEngine/MinilogueXDEngine.hpp"
#include "../../Core/MIDI/MidiEngine.hpp"
#include "../../Core/Parameters/SynthParamAccess.hpp"
#include <array>
#include <atomic>
#include <utility>
#include "BinaryData.h"

// JUCE 8 VST3 & Standalone wrapper hosting the exact shared C++20 MinilogueXDEngine.
class MinilogueXDProcessor final : public juce::AudioProcessor {
public:
    MinilogueXDProcessor()
        : AudioProcessor(BusesProperties().withOutput("Output", juce::AudioChannelSet::stereo(), true)),
          parameters(*this, nullptr, "PARAMETERS", createParameterLayout()) {
        setCurrentProgram(0);
    }

    const juce::String getName() const override { return "minilogue xd"; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return true; }
    bool isMidiEffect() const override { return false; }
    double getTailLengthSeconds() const override { return 4.0; }

    int getNumPrograms() override { return 200; }
    int getCurrentProgram() override { return currentProgram_.load(std::memory_order_relaxed); }
    void setCurrentProgram(int idx) override {
        const auto& presets = factoryPresets();
        if (!presets.isArray() || presets.size() == 0) {
            juce::Logger::writeToLog("minilogue xd factory preset bank is unavailable");
            return;
        }
        const int program = juce::jlimit(0, juce::jmin(199, presets.size() - 1), idx);
        currentProgram_.store(program, std::memory_order_relaxed);
        syncParametersFromEngine(factoryPresetParams()[static_cast<size_t>(program)]);
        pendingProgram_.store(program, std::memory_order_release);
    }
    const juce::String getProgramName(int idx) override {
        const auto& presets = factoryPresets();
        if (!presets.isArray() || idx < 0 || idx >= presets.size()) return {};
        return presets[idx].getProperty("name", juce::var()).toString();
    }
    void changeProgramName(int, const juce::String&) override {}

    void prepareToPlay(double sampleRate, int) override {
        engine_.prepare(static_cast<float>(sampleRate));
    }

    void releaseResources() override {
        engine_.allNotesOff();
    }

    void processBlock(juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi) override {
        juce::ScopedNoDenormals noDenormals;
        const int pendingProgram = pendingProgram_.exchange(-1, std::memory_order_acq_rel);
        if (pendingProgram >= 0) {
            engine_.params() = factoryPresetParams()[static_cast<size_t>(pendingProgram)];
        }
        syncEngineFromParameters();

        // Sync tempo from DAW host playhead
        if (auto* ph = getPlayHead()) {
            if (auto pos = ph->getPosition()) {
                if (auto bpm = pos->getBpm()) {
                    engine_.params().tempo = static_cast<float>(*bpm);
                }
            }
        }

        for (const auto meta : midi) {
            const auto msg = meta.getMessage();
            midiEngine_.handleMessage(engine_, msg.getRawData(), static_cast<size_t>(msg.getRawDataSize()));
        }

        if (buffer.getNumChannels() >= 2) {
            engine_.processStereo(buffer.getWritePointer(0), buffer.getWritePointer(1), static_cast<size_t>(buffer.getNumSamples()));
        }
    }

    juce::AudioProcessorEditor* createEditor() override { return new juce::GenericAudioProcessorEditor(*this); }
    bool hasEditor() const override { return true; }

    void getStateInformation(juce::MemoryBlock& dest) override {
        juce::MemoryOutputStream stream(dest, false);
        stream.writeInt(2);
        stream.writeInt(currentProgram_.load(std::memory_order_relaxed));
        for (const auto& key : parameterIds()) {
            const auto* parameter = parameters.getParameter(key);
            stream.writeFloat(parameter->convertTo0to1(*parameters.getRawParameterValue(key)));
        }
    }
    void setStateInformation(const void* data, int size) override {
        juce::MemoryInputStream stream(data, static_cast<size_t>(size), false);
        const int stateVersion = stream.readInt();
        if (stateVersion != 1 && stateVersion != 2) {
            juce::Logger::writeToLog("Unsupported minilogue xd plugin state format");
            return;
        }
        setCurrentProgram(stream.readInt());
        for (const auto& key : parameterIds()) {
            if (auto* parameter = parameters.getParameter(key)) {
                const float savedValue = stream.readFloat();
                const float normalizedValue = stateVersion == 1 && key == "lfoIntensity"
                    ? parameter->convertTo0to1(savedValue)
                    : savedValue;
                parameter->setValueNotifyingHost(normalizedValue);
            }
        }
    }

private:
    static const juce::var& factoryPresets() {
        static const juce::var presets = juce::JSON::parse(
            juce::String::fromUTF8(BinaryData::factoryPresets200_json, BinaryData::factoryPresets200_jsonSize));
        return presets;
    }

    static const std::array<minilogue_xd::SynthParams, 200>& factoryPresetParams() {
        static const auto presets = [] {
            std::array<minilogue_xd::SynthParams, 200> result{};
            const auto& bank = factoryPresets();
            if (!bank.isArray()) return result;
            const int count = juce::jmin(200, bank.size());
            for (int i = 0; i < count; ++i) {
                const auto* preset = bank[i].getDynamicObject();
                if (preset == nullptr) continue;
                for (const auto& property : preset->getProperties()) {
                    const auto key = property.name.toString();
                    if (key == "slot" || key == "name" || key == "category") continue;
                    if (!property.value.isInt() && !property.value.isInt64() && !property.value.isDouble()) continue;
                    if (!minilogue_xd::setSynthParam(result[static_cast<size_t>(i)], key.toRawUTF8(),
                            static_cast<float>(static_cast<double>(property.value)))) {
                        juce::Logger::writeToLog(juce::String("Unsupported factory preset parameter: ") + key);
                    }
                }
            }
            return result;
        }();
        return presets;
    }

    static juce::AudioProcessorValueTreeState::ParameterLayout createParameterLayout() {
        juce::AudioProcessorValueTreeState::ParameterLayout layout;
        const auto normal = [] (const juce::String& name, float defaultValue) {
            return std::make_unique<juce::AudioParameterFloat>(
                juce::ParameterID(name, 1), name, juce::NormalisableRange<float>(0.0f, 1.0f, 0.0001f), defaultValue);
        };
        layout.add(normal("masterLevel", 0.78f));
        layout.add(normal("tempo", 120.0f / 240.0f));
        layout.add(normal("portamento", 0.0f));
        layout.add(normal("vco1Shape", 0.14f));
        layout.add(normal("vco2Shape", 0.08f));
        layout.add(normal("crossModDepth", 0.0f));
        layout.add(normal("mixVco1", 0.85f));
        layout.add(normal("mixVco2", 0.62f));
        layout.add(normal("mixMulti", 0.18f));
        layout.add(normal("cutoff", 0.58f));
        layout.add(normal("resonance", 0.26f));
        layout.add(normal("filterVelocity", 0.35f));
        layout.add(normal("ampAttack", 0.02f));
        layout.add(normal("ampDecay", 0.42f));
        layout.add(normal("ampSustain", 0.72f));
        layout.add(normal("ampRelease", 0.32f));
        layout.add(normal("egAttack", 0.01f));
        layout.add(normal("egDecay", 0.38f));
        layout.add(normal("egIntensity", 0.42f));
        layout.add(normal("lfoRate", 0.34f));
        layout.add(std::make_unique<juce::AudioParameterFloat>(
            juce::ParameterID("lfoIntensity", 1), "lfoIntensity",
            juce::NormalisableRange<float>(-1.0f, 1.0f, 0.0001f), 0.0f));
        layout.add(normal("modFxTime", 0.35f));
        layout.add(normal("modFxDepth", 0.48f));
        layout.add(normal("modFxWet", 0.32f));
        layout.add(normal("delayTime", 0.38f));
        layout.add(normal("delayDepth", 0.38f));
        layout.add(normal("delayWet", 0.24f));
        layout.add(normal("reverbTime", 0.52f));
        layout.add(normal("reverbDepth", 0.55f));
        layout.add(normal("reverbWet", 0.24f));
        return layout;
    }

    static const std::array<const char*, 30>& parameterIds() {
        static const std::array<const char*, 30> ids{{
            "masterLevel", "tempo", "portamento", "vco1Shape", "vco2Shape",
            "crossModDepth", "mixVco1", "mixVco2", "mixMulti", "cutoff",
            "resonance", "filterVelocity", "ampAttack", "ampDecay", "ampSustain",
            "ampRelease", "egAttack", "egDecay", "egIntensity", "lfoRate",
            "lfoIntensity", "modFxTime", "modFxDepth", "modFxWet",
            "delayTime", "delayDepth", "delayWet",
            "reverbTime", "reverbDepth", "reverbWet"
        }};
        return ids;
    }

    void syncParametersFromEngine(const minilogue_xd::SynthParams& p) {
        const std::array<std::pair<const char*, float>, 30> values{{
            {"masterLevel", p.masterLevel}, {"tempo", p.tempo / 240.0f},
            {"portamento", p.portamento}, {"vco1Shape", p.vco1Shape},
            {"vco2Shape", p.vco2Shape}, {"crossModDepth", p.crossModDepth},
            {"mixVco1", p.mixVco1}, {"mixVco2", p.mixVco2}, {"mixMulti", p.mixMulti},
            {"cutoff", p.cutoff}, {"resonance", p.resonance}, {"filterVelocity", p.filterVelocity},
            {"ampAttack", p.ampAttack}, {"ampDecay", p.ampDecay}, {"ampSustain", p.ampSustain},
            {"ampRelease", p.ampRelease}, {"egAttack", p.egAttack}, {"egDecay", p.egDecay},
            {"egIntensity", (p.egInt + 1.0f) * 0.5f}, {"lfoRate", p.lfoRate},
            {"lfoIntensity", p.lfoInt}, {"modFxTime", p.modFxTime}, {"modFxDepth", p.modFxDepth},
            {"modFxWet", p.modFxWet}, {"delayTime", p.delayTime}, {"delayDepth", p.delayDepth},
            {"delayWet", p.delayWet}, {"reverbTime", p.reverbTime}, {"reverbDepth", p.reverbDepth},
            {"reverbWet", p.reverbWet}
        }};
        for (const auto& [id, value] : values) {
            if (auto* parameter = parameters.getParameter(id)) {
                parameter->setValueNotifyingHost(parameter->convertTo0to1(value));
            }
        }
    }

    void syncEngineFromParameters() noexcept {
        engine_.params().masterLevel = *parameters.getRawParameterValue("masterLevel");
        engine_.params().tempo = 240.0f * *parameters.getRawParameterValue("tempo");
        engine_.params().portamento = *parameters.getRawParameterValue("portamento");
        engine_.params().vco1Shape = *parameters.getRawParameterValue("vco1Shape");
        engine_.params().vco2Shape = *parameters.getRawParameterValue("vco2Shape");
        engine_.params().crossModDepth = *parameters.getRawParameterValue("crossModDepth");
        engine_.params().mixVco1 = *parameters.getRawParameterValue("mixVco1");
        engine_.params().mixVco2 = *parameters.getRawParameterValue("mixVco2");
        engine_.params().mixMulti = *parameters.getRawParameterValue("mixMulti");
        engine_.params().cutoff = *parameters.getRawParameterValue("cutoff");
        engine_.params().resonance = *parameters.getRawParameterValue("resonance");
        engine_.params().filterVelocity = *parameters.getRawParameterValue("filterVelocity");
        engine_.params().ampAttack = *parameters.getRawParameterValue("ampAttack");
        engine_.params().ampDecay = *parameters.getRawParameterValue("ampDecay");
        engine_.params().ampSustain = *parameters.getRawParameterValue("ampSustain");
        engine_.params().ampRelease = *parameters.getRawParameterValue("ampRelease");
        engine_.params().egAttack = *parameters.getRawParameterValue("egAttack");
        engine_.params().egDecay = *parameters.getRawParameterValue("egDecay");
        engine_.params().egInt = *parameters.getRawParameterValue("egIntensity") * 2.0f - 1.0f;
        engine_.params().lfoRate = *parameters.getRawParameterValue("lfoRate");
        engine_.params().lfoInt = *parameters.getRawParameterValue("lfoIntensity");
        engine_.params().modFxTime = *parameters.getRawParameterValue("modFxTime");
        engine_.params().modFxDepth = *parameters.getRawParameterValue("modFxDepth");
        engine_.params().modFxWet = *parameters.getRawParameterValue("modFxWet");
        engine_.params().delayTime = *parameters.getRawParameterValue("delayTime");
        engine_.params().delayDepth = *parameters.getRawParameterValue("delayDepth");
        engine_.params().delayWet = *parameters.getRawParameterValue("delayWet");
        engine_.params().reverbTime = *parameters.getRawParameterValue("reverbTime");
        engine_.params().reverbDepth = *parameters.getRawParameterValue("reverbDepth");
        engine_.params().reverbWet = *parameters.getRawParameterValue("reverbWet");
    }

    std::atomic<int> currentProgram_{0};
    std::atomic<int> pendingProgram_{-1};
    minilogue_xd::MinilogueXDEngine engine_;
    minilogue_xd::MidiEngine midiEngine_;
    juce::AudioProcessorValueTreeState parameters;
    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(MinilogueXDProcessor)
};

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() {
    return new MinilogueXDProcessor();
}
