"""Generate short, non-musical mono effects using only the standard library."""
from pathlib import Path
from math import sin, pi, exp
from random import Random
import struct
import wave

RATE = 44100


def write(name, seconds, sample):
    count = round(seconds * RATE)
    with wave.open(str(Path(__file__).with_name(name + ".wav")), "wb") as out:
        out.setparams((1, 2, RATE, count, "NONE", ""))
        values = [sample(i / RATE) * min(1, i / 90, (count - i - 1) / 180)
                  for i in range(count)]
        scale = 24000 / max(map(abs, values))
        out.writeframes(struct.pack("<%dh" % count, *(round(v * scale) for v in values)))


def buzz(t):
    u = t if t < .18 else t - .215
    if not 0 < u < .145:
        return 0
    phase = 2 * pi * (122 * u + 54 * u * u)
    return min(1, u * 40, (.145 - u) * 22) * (sin(phase) + .38 * sin(2 * phase))


def road():
    rng = Random(19)
    slow = fast = 0
    def noise(t):
        nonlocal slow, fast
        fast += .18 * (rng.uniform(-1, 1) - fast)
        slow += .06 * (fast - slow)
        return min(1, t * 6, (2.6 - t) * 2) * (slow + .1 * fast + .03 * sin(471 * t))
    return noise


if __name__ == "__main__":
    write("road", 2.6, road())
    write("buzz", .39, buzz)
    write("tap", .09, lambda t: exp(-88 * t) * (sin(3200 * t) + .3 * sin(8300 * t)))
