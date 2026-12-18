"""Render the original score and Foley against the 30 fps edit."""
from pathlib import Path
from subprocess import run

folder = Path(__file__).resolve().parents[2] / "output" / "launch"
# Absolute frames. 1 frame lasts 1600 samples at 48 kHz.
cues = [
    # Sword, bridge, night run
    (0, "wind", .69), (4, "sword", .40), (44, "dash", .27),
    (90, "swap", .66), (142, "dash", .32), (153, "land", .15),
    (167, "land", .16), (178, "gun", .56), (188, "gun", .40),
    # Rooftops, canal, wall run
    (192, "dash", .36), (201, "lift", .39), (224, "land", .29),
    (238, "dash", .23), (244, "cut", .26), (251, "swap", .51),
    (267, "land", .34), (288, "wind", .47), (296, "splash", .66),
    (301, "splash", .34), (306, "dash", .45), (313, "cut", .27),
    (335, "swap", .57), (348, "dash", .25), (368, "land", .32),
    (379, "dash", .26), (395, "cut", .22), (401, "dash", .47),
    (431, "land", .36),
    # Western bridge, sentinel, approach
    (444, "lift", .53), (456, "railgun", .47), (468, "slam", .54),
    (480, "boss", .59), (525, "sword", .34), (527, "dash", .30),
    (548, "land", .16), (563, "land", .21), (575, "dash", .31),
    # Arena relay, final shot, title
    (589, "sword", .24), (600, "lift", .57), (612, "cut", .52),
    (628, "cut", .44), (644, "dash", .25), (648, "slam", .62),
    (662, "land", .34), (670, "swap", .57), (682, "gun", .58),
    (702, "railgun", .68), (716, "gun", .42), (730, "gun", .43),
    (744, "gun", .47), (744, "slam", .53),
    (768, "boom", .49), (771, "sword", .31)
]
cmd = ["ffmpeg", "-v", "error", "-y", "-i", str(folder / "score.wav")]
graph = ["[0:a]volume=0.97[music]"]
bus = "[music]"
for i, (frame, effect, gain) in enumerate(cues, 1):
    cmd += ["-i", str(folder / "sfx" / (effect + ".wav"))]
    graph.append(f"[{i}:a]volume={gain},adelay={frame * 1600}S:all=1[e{i}]")
    bus += f"[e{i}]"
graph.append(
    bus + f"amix=inputs={1+len(cues)}:normalize=0:duration=first:dropout_transition=0,"
    "alimiter=limit=0.836:attack=3:release=65:level=false:latency=true,"
    "atrim=duration=28.8,afade=t=out:st=28.55:d=0.25[mix]"
)
run(cmd + ["-filter_complex", ";".join(graph), "-map", "[mix]", "-ar", "48000",
           "-c:a", "pcm_s24le", str(folder / "mix.wav")], check=True)
