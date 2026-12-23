"""DRAFT render of Map 3's cello/piano arrangement — NOT wired into the game.

Same score, same 64 BPM tempo, same beat grid as scripts/render-crowfield-music.py.
Two changes only:

1. Bowed notes no longer sound cut off. The original hard-truncated every cello
   note at its notated length and faded it in 0.14 s. This draft lets each bowed
   note breathe past its written end with a slow bow-release tail (~1.8 s), so
   notes overlap their successors slightly and the line sounds legato instead
   of chopped. Note start times are unchanged, so the tune is exactly as fast
   as before.
2. The piano is slightly more present: all piano gains raised ~20%
   (about +1.6 dB), leaving the cello lead clearly in front.

Output goes to the project ROOT as crowfield-rainward-draft.wav / .m4a —
public/sounds/crowfield/rainward.m4a (the in-game file) is NOT touched.

Requires Python + numpy and macOS afconvert. Run from the project root:
  python3 scripts/render-crowfield-music-draft.py /path/to/Cello.arco.pp.sulD.D3B3.aiff
"""
from pathlib import Path
import subprocess
import sys
import tempfile
import wave
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
RATE = 44100
BPM = 64
BEAT = 60 / BPM
# Note boundaries in Iowa's pianissimo bowed D-string chromatic scale.
CELLO_REGIONS = {
    50: (1.86, 4.65), 52: (18.24, 20.74), 53: (25.45, 27.78),
    55: (39.82, 42.36), 57: (52.65, 54.91), 58: (58.72, 61.16),
}
PIANO_FREQ = {
    50: 147.0, 52: 165.2, 54: 185.4, 56: 208.3, 58: 233.5,
    60: 262.1, 62: 294.1, 64: 330.7, 66: 370.8, 68: 416.5,
    70: 467.3, 72: 525.5, 74: 588.8, 76: 661.5, 78: 741.5, 80: 835.8,
}
# A 24-bar D-minor miniature: theme, contrasting middle, and a varied return.
# Each bar has a piano voicing and an explicitly phrased cello line of
# (beat, MIDI note, duration in beats). The cello uses actual recorded notes.
THEME = [
    ([50, 57, 62, 65, 69], [(0, 50, 1.4), (1.5, 53, .9), (2.5, 57, 1.4)]),
    ([58, 62, 65, 69, 74], [(0, 58, 1.8), (2, 57, .9), (3, 53, .9)]),
    ([53, 60, 65, 69, 72], [(0, 57, 1.4), (1.5, 55, .9), (2.5, 53, 1.4)]),
    ([60, 64, 67, 72, 74], [(0, 52, 1.8), (2, 55, 1.7)]),
    ([55, 62, 65, 69, 74], [(0, 55, .9), (1, 57, .9), (2, 58, 1.8)]),
    ([53, 57, 62, 65, 69], [(0, 57, 1.4), (1.5, 53, .9), (2.5, 50, 1.4)]),
    ([52, 58, 62, 65, 67], [(0, 55, 1.8), (2, 53, .9), (3, 52, .9)]),
    ([57, 61, 64, 67, 73], [(0, 52, 2), (2.5, 57, .9)]),
]
MIDDLE = [
    ([58, 62, 65, 69, 74], [(0, 58, 1.8), (2, 57, .9), (3, 55, .9)]),
    ([57, 62, 65, 69, 74], [(0, 57, .9), (1, 53, .9), (2, 50, 1.8)]),
    ([55, 62, 65, 70, 74], [(0, 55, 1.4), (1.5, 58, .9), (2.5, 57, 1.4)]),
    ([60, 64, 67, 70, 76], [(0, 55, 1.8), (2, 52, 1.7)]),
    ([53, 60, 64, 69, 72], [(0, 53, .9), (1, 55, .9), (2, 57, 1.8)]),
    ([58, 62, 65, 69, 74], [(0, 58, 1.4), (1.5, 57, .9), (2.5, 53, 1.4)]),
    ([52, 58, 62, 65, 67], [(0, 55, .9), (1, 53, .9), (2, 52, 1.8)]),
    ([57, 61, 64, 67, 73], [(0, 52, 1.4), (1.5, 55, .9), (2.5, 57, 1.2)]),
]
RETURN = THEME[:6] + [
    ([57, 61, 64, 67, 73], [(0, 52, 1.8), (2, 57, .9), (3, 53, .8)]),
    ([50, 57, 62, 65, 69], [(0, 50, 2.3)]),
]
SCORE = THEME + MIDDLE + RETURN
# Piano answers the cello in the middle and final sections. Rests keep the
# upper line distinct from the continuous eighth-note accompaniment.
ANSWERS = [
    [(1, 77), (2.5, 76), (3.5, 74)], [(2, 72), (3, 69)],
    [(1, 74), (2.5, 77), (3.5, 76)], [(2, 76), (3, 74)],
    [(1, 77), (2.5, 79), (3.5, 81)], [(2, 77), (3, 74)],
    [(1, 76), (2.5, 74)], [(2, 73), (3, 76)],
]

# DRAFT CHANGE 2 — piano slightly more visible (~+20% gain, ≈ +1.6 dB).
PIANO_LIFT = 1.2

# DRAFT CHANGE 1 — bowed notes breathe: the note holds at full gain through its
# written length, then releases with a slow, natural-feeling bow decay. The tail
# is long enough to ring over the gap and overlap the next note slightly —
# legato, like a bow that lifts lazily instead of chopping at the bar line.
BOW_TAIL = 1.8  # seconds of release tail past the notated note end


def read_wav(path):
    with wave.open(str(path)) as f:
        assert f.getframerate() == RATE and f.getsampwidth() == 2
        signal = np.frombuffer(f.readframes(f.getnframes()), dtype='<i2').astype(np.float64) / 32768
        return signal.reshape(-1, f.getnchannels()).mean(axis=1)


def convert_to_wav(source, target):
    subprocess.run(['afconvert', str(source), str(target), '-f', 'WAVE', '-d', 'LEI16@44100'], check=True)
    return read_wav(target)


def measured_pitch(signal, midi):
    expected = 440 * 2 ** ((midi - 69) / 12)
    pitches = []
    size = 8192
    for start in range(int(.4 * RATE), len(signal) - size - int(.3 * RATE), size // 2):
        frame = signal[start:start + size] * np.hanning(size)
        spectrum = np.fft.rfft(frame, size * 2)
        correlation = np.fft.irfft(spectrum * spectrum.conjugate())[:size]
        lo, hi = int(RATE / (expected * 1.1)), int(RATE / (expected * .9))
        lag = lo + np.argmax(correlation[lo:hi])
        a, b, c = correlation[lag - 1:lag + 2]
        lag += .5 * (a - c) / (a - 2 * b + c)
        pitches.append(RATE / lag)
    return float(np.median(pitches))


def tune(signal, source_freq, midi):
    # Small tuning correction only. Every cello pitch has its own recorded note;
    # the piano is sampled every whole tone, so its gaps are at most a semitone.
    ratio = (440 * 2 ** ((midi - 69) / 12)) / source_freq
    assert .9 < ratio < 1.1, (midi, ratio)
    return np.interp(np.arange(0, len(signal) - 1, ratio), np.arange(len(signal)), signal)


def main():
    source = Path(sys.argv[1])
    with tempfile.TemporaryDirectory(prefix='crowfield-music-') as work:
        work = Path(work)
        raw = convert_to_wav(source, work / 'cello.wav')
        raw -= np.median(raw)  # remove the recording's small DC offset
        cellos = {}
        for midi, (begin, end) in CELLO_REGIONS.items():
            sample = raw[int(begin * RATE):int(end * RATE)].copy()
            freq = measured_pitch(sample, midi)
            sample = tune(sample, freq, midi)
            sample *= .105 / np.sqrt(np.mean(sample ** 2))
            cellos[midi] = sample
            print(f'Cello {midi}: recorded {freq:.2f} Hz, {len(sample) / RATE:.2f}s')
        pianos = {
            midi: convert_to_wav(ROOT / f'public/sounds/piano/{midi}.m4a', work / f'piano-{midi}.wav')
            for midi in PIANO_FREQ
        }
        lead = .25
        duration = lead + len(SCORE) * 4 * BEAT + 2.5
        mix = np.zeros((int(duration * RATE), 2))

        def add(sample, start, gain, pan, max_duration, bowed=False):
            body_len = int(max_duration * RATE)
            if bowed:
                # keep the natural recording through the note's end, then let it
                # decay like a lifted bow — no hard chop at the notated length
                signal = sample[:min(len(sample), body_len + int(BOW_TAIL * RATE))].copy()
            else:
                signal = sample[:body_len].copy()
            attack = min(int(.015 * RATE), len(signal))
            signal[:attack] *= np.linspace(0, 1, attack)
            if bowed and len(signal) > body_len:
                tail_t = np.arange(len(signal) - body_len) / RATE
                decay = np.exp(-2.6 * tail_t / BOW_TAIL)  # slow bow lift — ~7% left at tail end
                click_free = min(int(.15 * RATE), len(decay))
                decay[-click_free:] *= np.linspace(1, 0, click_free) ** 2
                signal[body_len:] *= decay
            else:
                release = min(int((.14 if bowed else .32) * RATE), len(signal) // 3)
                signal[-release:] *= np.linspace(1, 0, release)
            offset = int(start * RATE)
            signal = signal[:len(mix) - offset]
            stereo = np.array([np.sqrt((1 - pan) / 2), np.sqrt((1 + pan) / 2)])
            mix[offset:offset + len(signal)] += signal[:, None] * stereo * gain

        piano_notes = {}
        def piano(midi):
            if midi not in piano_notes:
                recorded = min(pianos, key=lambda note: abs(note - midi))
                piano_notes[midi] = tune(pianos[recorded], PIANO_FREQ[recorded], midi)
            return piano_notes[midi]

        for bar, (chord, melody) in enumerate(SCORE):
            start = lead + bar * 4 * BEAT
            # Slight phrase dynamics; deterministic so the render is repeatable.
            phrase = [0.88, .94, 1, .91, .97, 1.03, .94, .85][bar % 8]
            if 8 <= bar < 16:
                phrase *= 1.08
            final = bar == len(SCORE) - 1
            # Left-hand pulse anchors the harmony while the right hand flows.
            add(piano(chord[0]), start, .29 * PIANO_LIFT * phrase, -.2, 3.8)
            add(piano(chord[1]), start + 2 * BEAT, .17 * PIANO_LIFT * phrase, -.15, 3.2)
            pattern = [2, 3, 4, 3, 2, 4, 3, 1] if bar % 2 == 0 else [2, 4, 3, 4, 2, 3, 4, 3]
            for index, tone in enumerate(pattern[:5] if final else pattern):
                beat = index * .5
                # Keep the last chord gentle; do not restart a new phrase.
                weight = (1 if index % 2 == 0 else .78) * (.72 if final else 1)
                add(piano(chord[tone]), start + beat * BEAT + .012, .18 * PIANO_LIFT * weight * phrase, .18, 3.1)
            for index, (beat, midi, length) in enumerate(melody):
                gain = (.96 if index == 0 else .84) * phrase
                add(cellos[midi], start + beat * BEAT + .025, gain, -.08, length * BEAT, bowed=True)
            if 8 <= bar < 23:
                for beat, midi in ANSWERS[bar % 8]:
                    add(piano(midi), start + beat * BEAT + .025, .16 * PIANO_LIFT * phrase, .28, 2.5)
            if final:
                add(piano(74), start + .04, .12 * PIANO_LIFT, .25, 5)
        # Leave a natural breath at the loop boundary; both ends are silent.
        peak = float(abs(mix).max())
        if peak > .72:
            mix *= .72 / peak
        wav = ROOT / 'crowfield-rainward-draft.wav'
        with wave.open(str(wav), 'wb') as f:
            f.setnchannels(2)
            f.setsampwidth(2)
            f.setframerate(RATE)
            f.writeframes((mix * 32767).astype('<i2').tobytes())
        subprocess.run(['afconvert', str(wav), str(ROOT / 'crowfield-rainward-draft.m4a'), '-f', 'm4af', '-d', 'aac', '-b', '160000'], check=True)
        print(f'Rendered DRAFT {BPM} BPM, {len(SCORE)} bars, {duration:.2f}s, peak {abs(mix).max():.3f}, RMS {np.sqrt(np.mean(mix ** 2)):.4f}')


if __name__ == '__main__':
    main()
