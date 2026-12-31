#!/usr/bin/env python3

import argparse
import csv
import shutil
import subprocess
from pathlib import Path

import numpy as np


def run(command: list[str]) -> str:
    return subprocess.check_output(command, text=True).strip()


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Divide a reference recording into 200 uniform factory-preset segments and measure level/spectrum."
    )
    parser.add_argument("input", type=Path)
    parser.add_argument("-o", "--output", type=Path, default=Path("preset-metrics.csv"))
    parser.add_argument("--sample-rate", type=int, default=48000)
    parser.add_argument("--preset-count", type=int, default=200)
    args = parser.parse_args()

    for tool in ("ffmpeg", "ffprobe"):
        if shutil.which(tool) is None:
            raise SystemExit(f"Missing required tool: {tool}")

    raw = run([
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "csv=p=0",
        str(args.input),
    ])
    duration = float(raw)
    step = duration / args.preset_count

    pcm_path = args.output.with_suffix(".f32")
    subprocess.run([
        "ffmpeg",
        "-y",
        "-v",
        "error",
        "-i",
        str(args.input),
        "-ac",
        "1",
        "-ar",
        str(args.sample_rate),
        "-f",
        "f32le",
        str(pcm_path),
    ], check=True)

    audio = np.fromfile(pcm_path, dtype=np.float32)
    rows = []
    for slot in range(1, args.preset_count + 1):
        start = (slot - 1) * step
        end = slot * step
        first = int((slot - 1) * step * args.sample_rate)
        last = int(slot * step * args.sample_rate)
        segment = audio[first:last]
        segment = segment - segment.mean()

        rms = float(np.sqrt(np.mean(segment * segment) + 1e-12))
        peak = float(np.max(np.abs(segment)))
        size = min(len(segment), 65536)
        chunk = segment[:size] * np.hanning(size)
        spectrum = np.abs(np.fft.rfft(chunk))
        frequencies = np.fft.rfftfreq(size, 1.0 / args.sample_rate)
        centroid = float((spectrum * frequencies).sum() / (spectrum.sum() + 1e-12))
        dominant = float(frequencies[int(np.argmax(spectrum))])

        rows.append([
            slot,
            f"{start:.6f}",
            f"{end:.6f}",
            f"{20 * np.log10(rms + 1e-12):.3f}",
            f"{20 * np.log10(peak + 1e-12):.3f}",
            f"{centroid:.3f}",
            f"{dominant:.3f}",
        ])

    pcm_path.unlink(missing_ok=True)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", newline="", encoding="utf-8") as output:
        writer = csv.writer(output, lineterminator="\n")
        writer.writerow([
            "slot",
            "start_s",
            "end_s",
            "rms_dbfs",
            "peak_dbfs",
            "spectral_centroid_hz",
            "dominant_hz",
        ])
        writer.writerows(rows)

    print(f"{args.preset_count} segments written to {args.output}")


if __name__ == "__main__":
    main()
