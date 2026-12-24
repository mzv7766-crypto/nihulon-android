// Makes the short two-note ring of ניהולון notifications (0.45 seconds), so no sound file is needed.
import fs from 'node:fs';

export function writeShortRing(file) {
  const rate = 22050;
  const n = Math.round(rate * 0.45);
  const wav = Buffer.alloc(44 + n * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(n * 2, 40);
  const second = Math.round(rate * 0.16);
  for (let i = 0; i < n; i++) {
    const at = i < second ? i : i - second;
    const freq = i < second ? 880 : 1175;
    const attack = Math.min(1, at / 110);
    const fade = Math.exp(-at / (rate * (i < second ? 0.07 : 0.1)));
    const end = Math.min(1, (n - i) / 220);
    wav.writeInt16LE(Math.round(Math.sin((2 * Math.PI * freq * at) / rate) * attack * fade * end * 22000), 44 + i * 2);
  }
  fs.writeFileSync(file, wav);
}
