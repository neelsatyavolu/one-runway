"""Prepares the background music: public domain (CC0) smooth jazz, trimmed, evened out in loudness, into public/music.

    python3 tools/music.py <folder for the downloads>      needs ffmpeg

Each recording is brought to the same loudness without being squashed, and gets a short fade at both ends.
Files are at 32 kHz: the game keeps one whole track unpacked, and that saves a third of the memory."""
import re, subprocess, sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'public' / 'music'
LOUD = -22  # LUFS
FREESOUND, FMA = 'https://cdn.freesound.org/previews', 'https://freemusicarchive.org/track'
# name: (address, from s, to s, fade-out s)
TRACKS = {
    'speakeasy': (f'{FREESOUND}/592/592587_11740799-hq.mp3', 5.0, 121.5, 2),      # SpeakEasy, Bigvegie
    'sax-and-piano': (f'{FMA}/sax-and-piano-free-track/stream/', 0.3, 93.5, 2),   # Sax and Piano, Maarten Schellekens
    'uni': (f'{FMA}/inst/stream/', 0.9, 192.0, 3),                                # Uni (instrumental), Lao Ban
    'low-slow-funk': (f'{FREESOUND}/591/591379_11740799-hq.mp3', 5.8, 140.8, 2),  # LowSlowFunk, Bigvegie
    'late-autumn-sky': (f'{FREESOUND}/661/661267_11740799-hq.mp3', 0.8, 118.5, 2),  # Late Autumn sky, Bigvegie
    'jazz-funk-groove': (f'{FMA}/jazz-funk-groove-backing-track-in-ebm/stream/', 0.0, 156.0, 7),  # Jazz Funk Groove in Ebm, ImprovizBackingTrack
}


def ffmpeg(*args: str) -> str:
    return subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-y', *args], capture_output=True, text=True, check=True).stderr


def main(folder: Path) -> None:
    folder.mkdir(parents=True, exist_ok=True); OUT.mkdir(parents=True, exist_ok=True)
    for name, (url, start, end, fade) in TRACKS.items():
        raw = folder / f'{name}.mp3'
        if not raw.exists():
            subprocess.run(['curl', '-sfL', '-A', 'Mozilla/5.0', '-o', str(raw), url], check=True)
        cut = f'atrim={start}:{end},asetpts=PTS-STARTPTS,highpass=f=35'
        loud = float(re.findall(r'I:\s+(-[\d.]+) LUFS', ffmpeg('-i', str(raw), '-af', f'{cut},ebur128', '-f', 'null', '-'))[-1])
        shape = f'{cut},volume={LOUD - loud:.2f}dB,afade=t=in:d=0.4,afade=t=out:st={end - start - fade}:d={fade}'
        ffmpeg('-i', str(raw), '-map', '0:a', '-map_metadata', '-1', '-af', shape, '-ar', '32000', '-ac', '2', '-b:a', '96k', str(OUT / f'{name}.mp3'))
        print(f'{name}: {end - start:.0f} s, {loud} LUFS before')


if __name__ == '__main__':
    main(Path(sys.argv[1]))
