cmake_minimum_required(VERSION 3.22)
project(MinilogueXD LANGUAGES CXX VERSION 1.0.0)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

# Shared OS-independent DSP core (used by Web/WASM, Standalone, VST3, Android, iOS)
add_library(minilogue_xd_core INTERFACE)
target_include_directories(minilogue_xd_core INTERFACE ${CMAKE_CURRENT_SOURCE_DIR}/Core)

# Native C++20 DSP Verification Test Suite
add_executable(minilogue_dsp_tests Tests/DSP/run_dsp_tests.cpp)
target_link_libraries(minilogue_dsp_tests PRIVATE minilogue_xd_core)

# Desktop Standalone + VST3 via JUCE (enabled when JUCE_DIR is provided in CI/local)
option(BUILD_JUCE_TARGETS "Build JUCE Standalone and VST3 plugin targets" OFF)
if(BUILD_JUCE_TARGETS AND EXISTS "${JUCE_DIR}/CMakeLists.txt")
    add_subdirectory("${JUCE_DIR}" JUCE)
    juce_add_plugin(MinilogueXDPlugin
        COMPANY_NAME "HybridSynth"
        IS_SYNTH TRUE
        NEEDS_MIDI_INPUT TRUE
        NEEDS_MIDI_OUTPUT TRUE
        EDITOR_WANTS_KEYBOARD_FOCUS TRUE
        COPY_PLUGIN_AFTER_BUILD FALSE
        PLUGIN_MANUFACTURER_CODE HySy
        PLUGIN_CODE MlXd
        FORMATS VST3 Standalone
        PRODUCT_NAME "minilogue xd"
    )
    target_sources(MinilogueXDPlugin PRIVATE Desktop/VST3/PluginProcessor.cpp)
    target_link_libraries(MinilogueXDPlugin
        PRIVATE
            minilogue_xd_core
            juce::juce_audio_utils
            juce::juce_dsp
        PUBLIC
            juce::juce_recommended_config_flags
            juce::juce_recommended_warning_flags
    )
endif()
