"""
Synthesizes a warm, subtle, copyright-free 75 BPM chill boom-bap lo-fi track
(Rhodes electric piano chords + warm sub-bass + soft sparkle + brushed lo-fi drums)
for the DompetKu showcase demo video using only the Python standard library.

Output: showcase/assets/music.wav (57.6s, stereo, 44.1kHz, 16-bit PCM)
"""

import math
import os
import random
import struct
import wave

SAMPLE_RATE = 44100
BPM = 75.0
BEAT_DURATION = 60.0 / BPM          # 0.8s per beat
BAR_DURATION = BEAT_DURATION * 4.0  # 3.2s per bar
NUM_BARS = 18                       # 57.6s total (covers 52s video + clean tail)
DURATION = NUM_BARS * BAR_DURATION
TOTAL_SAMPLES = int(SAMPLE_RATE * DURATION)

# Warm lo-fi progression: Cmaj9 -> Am9 -> Fmaj9 -> G6 (Hz)
CHORDS = [
    (130.81, [261.63, 329.63, 392.00, 493.88, 587.33]),  # Cmaj9
    (110.00, [220.00, 261.63, 329.63, 392.00, 493.88]),  # Am9
    (87.31,  [174.61, 220.00, 261.63, 329.63, 392.00]),  # Fmaj9
    (98.00,  [196.00, 246.94, 293.66, 329.63, 392.00]),  # G6
]

# Gentle pentatonic chime motif notes (beat offsets 0.5, 1.5, 2.5, 3.5)
MOTIF_HZ = [
    [523.25, 659.25, 587.33, 392.00],
    [493.88, 523.25, 440.00, 329.63],
    [523.25, 440.00, 392.00, 329.63],
    [493.88, 587.33, 523.25, 392.00],
]


def soft_ep_wave(freq: float, t: float, detune: float = 0.0) -> float:
    """Soft Rhodes-like electric piano tone (fundamental + gentle 2nd/3rd harmonic)."""
    w = 2.0 * math.pi * freq * (1.0 + detune)
    fundamental = math.sin(w * t)
    second = 0.22 * math.sin(2.0 * w * t) * math.exp(-t * 1.5)
    bell = 0.06 * math.sin(4.0 * w * t) * math.exp(-t * 5.2)
    return fundamental + second + bell


def envelope(t: float, length: float, attack: float = 0.14, release: float = 0.85) -> float:
    if t < 0.0 or t > length:
        return 0.0
    if t < attack:
        return 0.5 * (1.0 - math.cos(math.pi * t / attack))
    if t > length - release:
        x = (length - t) / release
        return max(0.0, 0.5 * (1.0 - math.cos(math.pi * x)))
    return 0.68 + 0.32 * math.exp(-(t - attack) * 0.6)


def add_kick(left: list, right: list, start_sec: float, gain: float = 0.30) -> None:
    """Soft warm boom-bap kick: pitch-swept sine 130Hz -> 46Hz with punchy 8ms attack."""
    start_idx = int(start_sec * SAMPLE_RATE)
    length_sec = 0.26
    n_samples = int(length_sec * SAMPLE_RATE)
    phase = 0.0
    for i in range(n_samples):
        idx = start_idx + i
        if idx >= TOTAL_SAMPLES:
            break
        t = i / SAMPLE_RATE
        freq = 46.0 + (130.0 - 46.0) * math.exp(-t * 26.0)
        phase += 2.0 * math.pi * freq / SAMPLE_RATE
        attack = 1.0 - math.exp(-t / 0.008)
        decay = math.exp(-t / 0.115)
        body = math.sin(phase)
        # Gentle soft-clip warmth
        val = math.tanh(body * 1.25) * attack * decay * gain
        left[idx] += val
        right[idx] += val


def add_snare(left: list, right: list, start_sec: float, rng: random.Random, gain: float = 0.16) -> None:
    """Brushed lo-fi snare / rimshot: warm low-passed noise burst + subtle 190Hz body."""
    start_idx = int(start_sec * SAMPLE_RATE)
    length_sec = 0.19
    n_samples = int(length_sec * SAMPLE_RATE)
    lp1 = 0.0
    lp2 = 0.0
    for i in range(n_samples):
        idx = start_idx + i
        if idx >= TOTAL_SAMPLES:
            break
        t = i / SAMPLE_RATE
        attack = 1.0 - math.exp(-t / 0.003)
        noise_env = attack * math.exp(-t / 0.055)
        body_env = attack * math.exp(-t / 0.032)

        raw_noise = rng.random() * 2.0 - 1.0
        # 2-pole gentle low-pass for brushed vintage tone
        lp1 += 0.28 * (raw_noise - lp1)
        lp2 += 0.28 * (lp1 - lp2)

        tone = math.sin(2.0 * math.pi * 190.0 * t * (1.0 - 0.15 * min(t / 0.04, 1.0)))
        val = (lp2 * 1.35 * noise_env + tone * 0.36 * body_env) * gain
        # Slight stereo spread
        left[idx] += val * 0.96
        right[idx] += val * 1.04


def add_hihat(
    left: list,
    right: list,
    start_sec: float,
    rng: random.Random,
    gain: float = 0.055,
    is_open: bool = False,
) -> None:
    """Soft vintage hi-hat: high-passed short noise tick with gentle panning."""
    start_idx = int(start_sec * SAMPLE_RATE)
    length_sec = 0.16 if is_open else 0.055
    decay_tau = 0.052 if is_open else 0.015
    n_samples = int(length_sec * SAMPLE_RATE)
    prev = 0.0
    lp = 0.0
    for i in range(n_samples):
        idx = start_idx + i
        if idx >= TOTAL_SAMPLES:
            break
        t = i / SAMPLE_RATE
        attack = 1.0 - math.exp(-t / 0.0015)
        env = attack * math.exp(-t / decay_tau)
        raw = rng.random() * 2.0 - 1.0
        # Simple band-pass (HP difference + gentle LP soften)
        hp = raw - prev
        prev = raw
        lp += 0.55 * (hp - lp)
        val = lp * env * gain
        left[idx] += val * 0.88
        right[idx] += val * 1.12


def main() -> None:
    out_dir = os.path.normpath(os.path.join(os.path.dirname(__file__), "..", "assets"))
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, "music.wav")

    rng = random.Random(42)

    left = [0.0] * TOTAL_SAMPLES
    right = [0.0] * TOTAL_SAMPLES

    # Swing offset for off-beat 8th notes (~58% swing)
    swing_delay = BEAT_DURATION * 0.08  # +64ms

    for bar in range(NUM_BARS):
        bar_start = bar * BAR_DURATION
        chord_idx = bar % len(CHORDS)
        bass_hz, notes = CHORDS[chord_idx]
        start_sample = int(bar_start * SAMPLE_RATE)
        bar_samples = int(BAR_DURATION * SAMPLE_RATE)

        # Warm sub-bass root
        for i in range(bar_samples):
            idx = start_sample + i
            if idx >= TOTAL_SAMPLES:
                break
            t = i / SAMPLE_RATE
            env = envelope(t, BAR_DURATION, attack=0.14, release=0.55)
            bass = 0.13 * env * (
                math.sin(2.0 * math.pi * bass_hz * t)
                + 0.16 * math.sin(4.0 * math.pi * bass_hz * t)
            )
            left[idx] += bass
            right[idx] += bass

        # Slightly strummed electric-piano chord voicings
        for n_i, freq in enumerate(notes):
            strum_offset = n_i * 0.042
            note_len = BAR_DURATION - strum_offset
            note_start = start_sample + int(strum_offset * SAMPLE_RATE)
            note_samples = int(note_len * SAMPLE_RATE)
            pan = 0.30 + 0.40 * (n_i / max(1, len(notes) - 1))
            gain_l = math.sqrt(1.0 - pan) * 0.068
            gain_r = math.sqrt(pan) * 0.068
            detune = (n_i - 2) * 0.0012

            for i in range(note_samples):
                idx = note_start + i
                if idx >= TOTAL_SAMPLES:
                    break
                t = i / SAMPLE_RATE
                env = envelope(t, note_len, attack=0.10, release=0.95)
                sample = env * soft_ep_wave(freq, t, detune)
                left[idx] += sample * gain_l
                right[idx] += sample * gain_r

        # Delicate top sparkle motif (from bar 1 onward)
        if bar >= 1 and bar < NUM_BARS - 1:
            motif = MOTIF_HZ[chord_idx]
            for m_i, m_hz in enumerate(motif):
                if m_i == 2 and bar % 2 == 0:
                    continue
                hit_time = bar_start + (m_i + 0.5) * BEAT_DURATION
                hit_start = int(hit_time * SAMPLE_RATE)
                hit_len = 1.4
                hit_samples = int(hit_len * SAMPLE_RATE)
                pan = 0.65 if m_i % 2 == 0 else 0.35
                gl = math.sqrt(1.0 - pan) * 0.028
                gr = math.sqrt(pan) * 0.028
                for i in range(hit_samples):
                    idx = hit_start + i
                    if idx >= TOTAL_SAMPLES:
                        break
                    t = i / SAMPLE_RATE
                    env = (1.0 - math.exp(-t * 60.0)) * math.exp(-t * 2.4)
                    tone = math.sin(2.0 * math.pi * m_hz * t) + 0.14 * math.sin(4.0 * math.pi * m_hz * t)
                    val = env * tone
                    left[idx] += val * gl
                    right[idx] += val * gr

        # Chill boom-bap lo-fi drums: drop in after 1-bar intro (t = 3.2s), drop out on final bar
        if 1 <= bar < NUM_BARS - 1:
            # Soft kick: beat 1, pushed ghost on "and" of 2 (2.5), and beat 3.5 (classic boom-bap pocket)
            add_kick(left, right, bar_start + 0.0 * BEAT_DURATION, gain=0.28)
            if bar % 2 == 0:
                add_kick(left, right, bar_start + 2.5 * BEAT_DURATION + swing_delay * 0.5, gain=0.19)
            else:
                add_kick(left, right, bar_start + 1.5 * BEAT_DURATION + swing_delay * 0.5, gain=0.13)
                add_kick(left, right, bar_start + 2.5 * BEAT_DURATION + swing_delay * 0.5, gain=0.22)

            # Brushed snare / rimshot on beats 2 & 4 (slightly laid-back +12ms behind the grid)
            add_snare(left, right, bar_start + 1.0 * BEAT_DURATION + 0.012, rng, gain=0.145)
            add_snare(left, right, bar_start + 3.0 * BEAT_DURATION + 0.012, rng, gain=0.155)

            # Swung 8th-note hi-hats with alternating velocity
            for eighth in range(8):
                is_offbeat = (eighth % 2 == 1)
                beat_pos = eighth * 0.5
                t_hat = bar_start + beat_pos * BEAT_DURATION + (swing_delay if is_offbeat else 0.0)
                vel = 0.036 if is_offbeat else 0.056
                # Subtle open hat on the last off-beat of every 4th bar
                is_open = (eighth == 7 and (bar % 4 == 3))
                if is_open:
                    vel = 0.048
                add_hihat(left, right, t_hat, rng, gain=vel, is_open=is_open)

    # Subtle stereo delay/reverb tail + whisper-quiet vinyl air
    delay1 = int(0.28 * SAMPLE_RATE)
    delay2 = int(0.42 * SAMPLE_RATE)
    out_l = [0.0] * TOTAL_SAMPLES
    out_r = [0.0] * TOTAL_SAMPLES
    for i in range(TOTAL_SAMPLES):
        dry_l = left[i]
        dry_r = right[i]
        wet_l = (right[i - delay1] * 0.16 if i >= delay1 else 0.0) + (left[i - delay2] * 0.09 if i >= delay2 else 0.0)
        wet_r = (left[i - delay1] * 0.16 if i >= delay1 else 0.0) + (right[i - delay2] * 0.09 if i >= delay2 else 0.0)
        hiss = (rng.random() * 2.0 - 1.0) * 0.0010
        out_l[i] = dry_l + wet_l + hiss
        out_r[i] = dry_r + wet_r + hiss

    # Normalize gently with smooth 1.5s fade-in & 3s fade-out
    peak = max(max(abs(x) for x in out_l), max(abs(x) for x in out_r), 1e-6)
    target_peak = 0.34
    scale = target_peak / peak
    fade_in = int(1.5 * SAMPLE_RATE)
    fade_out = int(3.0 * SAMPLE_RATE)

    frames = bytearray(TOTAL_SAMPLES * 4)
    for i in range(TOTAL_SAMPLES):
        f = 1.0
        if i < fade_in:
            f = i / fade_in
        elif i > TOTAL_SAMPLES - fade_out:
            f = (TOTAL_SAMPLES - i) / fade_out
        sl = max(-1.0, min(1.0, out_l[i] * scale * f))
        sr = max(-1.0, min(1.0, out_r[i] * scale * f))
        struct.pack_into("<hh", frames, i * 4, int(sl * 32767), int(sr * 32767))

    with wave.open(out_path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(frames)

    size_mb = os.path.getsize(out_path) / (1024 * 1024)
    print(f"Generated {out_path} ({DURATION:.1f}s @ {BPM:.0f} BPM, {size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
