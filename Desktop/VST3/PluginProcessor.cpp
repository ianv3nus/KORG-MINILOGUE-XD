#include <juce_audio_processors/juce_audio_processors.h>
#include "../../Core/AudioEngine/MinilogueXDEngine.hpp"
#include "../../Core/MIDI/MidiEngine.hpp"

// JUCE 8 VST3 & Standalone wrapper hosting the exact shared C++20 MinilogueXDEngine.
class MinilogueXDProcessor final : public juce::AudioProcessor {
public:
    MinilogueXDProcessor()
        : AudioProcessor(BusesProperties().withOutput("Output", juce::AudioChannelSet::stereo(), true)) {}

    const juce::String getName() const override { return "minilogue xd"; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return true; }
    bool isMidiEffect() const override { return false; }
    double getTailLengthSeconds() const override { return 4.0; }

    int getNumPrograms() override { return 500; }
    int getCurrentProgram() override { return currentProgram_; }
    void setCurrentProgram(int idx) override { currentProgram_ = juce::jlimit(0, 499, idx); }
    const juce::String getProgramName(int idx) override { return "Program " + juce::String(idx + 1); }
    void changeProgramName(int, const juce::String&) override {}

    void prepareToPlay(double sampleRate, int) override {
        engine_.prepare(static_cast<float>(sampleRate));
    }

    void releaseResources() override {
        engine_.allNotesOff();
    }

    void processBlock(juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi) override {
        juce::ScopedNoDenormals noDenormals;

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
        juce::ignoreUnused(dest);
    }
    void setStateInformation(const void* data, int size) override {
        juce::ignoreUnused(data, size);
    }

private:
    int currentProgram_ = 0;
    minilogue_xd::MinilogueXDEngine engine_;
    minilogue_xd::MidiEngine midiEngine_;
    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(MinilogueXDProcessor)
};

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() {
    return new MinilogueXDProcessor();
}
