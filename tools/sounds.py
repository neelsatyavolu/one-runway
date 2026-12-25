"""Cuts the game's sounds from public domain (CC0) field recordings on Freesound into public/sounds.

    python tools/sounds.py <folder for the downloads> [name ...]      needs numpy, scipy and ffmpeg

Loops: the calmest stretch in the range is picked, slow swells are evened out, the ends are crossfaded, and a little
of the loop is repeated at both ends, because an MP3 has silence there. The game loops between the two PAD marks."""
import subprocess, sys
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfiltfilt

SR, PAD, FADE = 44100, 0.25, 1.0
OUT = Path(__file__).resolve().parent.parent / 'public' / 'sounds'
# name: (Freesound id, uploader's id, from s, to s, loop s, high-pass Hz)
LOOPS = {
    'idle': (465440, 5902878, 1.5, 34.5, 9, 45),        # jet at the stand, engines running
    'front': (872922, 19285854, 0.6, 6.2, 5, 40),       # narrowbody taking off towards the microphone, Washington National
    'rear': (872922, 19285854, 8.2, 13.8, 5, 30),       # the same one going away
    'busfront': (478217, 2609218, 11.5, 16.6, 4.2, 40),  # A319 taking off towards the microphone
    'busrear': (478217, 2609218, 17.5, 23, 4.5, 30),    # and going away
    'bigfront': (561304, 11174295, 3, 17, 8, 35),       # A330 taking off, Dresden
    'bigrear': (559928, 11174295, 39, 53.5, 8, 30),     # A330 going away, Prague
    'approach': (560969, 11174295, 2, 13, 8, 40),       # A330 on short final, Dresden
    'field': (251977, 3530854, 1, 25.5, 11, 50),        # beside the runway at Los Angeles
    'road': (573322, 10869493, 22, 95, 12, 50),         # Interstate 405, Los Angeles
    'water': (254130, 3530854, 1.5, 24.5, 12, 90),      # boats at a dock, water, rigging
    'wind': (656680, 2247456, 5, 58, 12, 60),           # wind over grass
    'rain': (321885, 4458028, 2, 29, 12, 60),            # a steady rainstorm
    'night': (244177, 4205952, 1, 82, 12, 900),         # crickets in a suburb
    'room': (708021, 14714083, 24, 58, 9, 40),          # air conditioning in an empty office
}
SHOTS = {'tyre': (71739, 995351, 6.0, 6.5, 500), 'gulls': (510917, 11157357, 2.4, 10.2, 700), 'beep': (882933, 19512113, 0.0, 5.5, 400),
         'thunder': (427417, 2154914, 1.85, 13.5, 28), 'roll': (616980, 97550, 1.3, 16.5, 25)}  # a close strike; one far off
SHARP = ('tyre', 'thunder')


def fetch(folder: Path, sound: int, user: int) -> np.ndarray:
    mp3, wav = folder / f'{sound}.mp3', folder / f'{sound}.wav'
    if not mp3.exists():
        subprocess.run(['curl', '-sfL', '-o', mp3, f'https://cdn.freesound.org/previews/{sound // 1000}/{sound}_{user}-hq.mp3'], check=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', mp3, '-ac', '1', '-ar', str(SR), wav], check=True)
    return wavfile.read(wav)[1] / 32768.0


def high(x, hz): return sosfiltfilt(butter(4, hz, 'highpass', fs=SR, output='sos'), x)
def loud(x, seconds):
    n = int(seconds * SR); return np.sqrt(np.convolve(np.pad(x ** 2, n // 2, mode='reflect'), np.hanning(n) / np.hanning(n).sum(), 'same')[n // 2:n // 2 + len(x)]) + 1e-6


def calmest(x, n):
    """Where the short-term level, in four bands, changes least: no voices, knocks or passing cars."""
    bands = [sosfiltfilt(butter(2, b, 'bandpass', fs=SR, output='sos'), x) for b in ((80, 300), (300, 1200), (1200, 4000), (4000, 9000))]
    hop = SR // 20; e = np.array([[np.log(np.mean(b[i:i + hop] ** 2) + 1e-12) for i in range(0, len(b) - hop, hop)] for b in bands]); w = n // hop
    return min(range(0, max(1, e.shape[1] - w)), key=lambda i: np.mean([np.std(r[i:i + w]) + (r[i:i + w].max() - np.median(r[i:i + w])) * 0.5 for r in e])) * hop


def write(name, x, kbps):
    wav = OUT / f'{name}.wav'; wavfile.write(wav, SR, (np.clip(x, -1, 1) * 32767).astype('int16'))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-map_metadata', '-1', '-b:a', f'{kbps}k', OUT / f'{name}.mp3'], check=True); wav.unlink()


def main():
    folder = Path(sys.argv[1]); folder.mkdir(parents=True, exist_ok=True); OUT.mkdir(parents=True, exist_ok=True)
    for name, (sound, user, a, b, long, hz) in LOOPS.items():
        if sys.argv[2:] and name not in sys.argv[2:]: continue
        x = high(fetch(folder, sound, user), hz)[int(a * SR):int(b * SR)]; n, f, p = int(long * SR), int(min(FADE, long / 5) * SR), int(PAD * SR)
        n = min(n, len(x) - f); at = calmest(x, n + f) if len(x) > n + f else 0; y = x[at:at + n + f]
        y = y / loud(y, 1.2); t = np.linspace(0, np.pi / 2, f); loop = y[:n].copy(); loop[:f] = y[:f] * np.sin(t) + y[n:n + f] * np.cos(t)
        loop *= 0.12 / np.sqrt(np.mean(loop ** 2)); loop = np.tanh(loop / 0.7) * 0.7
        write(name, np.concatenate([loop[-p:], loop, loop[:p]]), 96); print(f'{name}: {n / SR:.2f} s from {a + at / SR:.1f} s, peak {np.abs(loop).max():.2f}, seam {abs(loop[0] - loop[-1]):.3f}')
    for name, (sound, user, a, b, hz) in SHOTS.items():
        if sys.argv[2:] and name not in sys.argv[2:]: continue
        x = high(fetch(folder, sound, user), hz)[int(a * SR):int(b * SR)]; f = int(min(0.4, (b - a) / 5) * SR); quick = int(0.008 * SR)
        x[:quick if name in SHARP else f] *= np.linspace(0, 1, quick if name in SHARP else f); x[-f * (3 if name == 'tyre' else 1):] *= np.linspace(1, 0, f * (3 if name == 'tyre' else 1)) ** 2
        write(name, x * 0.7 / np.abs(x).max(), 80); print(name, f'{len(x) / SR:.2f} s')


main()
