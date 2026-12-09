// Поддельные видео для тестов. / Fake videos for tests.

const box = (type: string, body: Uint8Array) => {
  const out = new Uint8Array(8 + body.length);
  new DataView(out.buffer).setUint32(0, out.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(body, 8);
  return out;
};
const cat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

/** Минимальный MP4: ftyp, mdat, moov/mvhd (moov в конце, как часто бывает). / A minimal MP4. */
export function fakeMp4(seconds: number, pad = 0, version = 0): Uint8Array {
  const mvhd = new Uint8Array(version === 1 ? 108 : 96);
  const v = new DataView(mvhd.buffer);
  v.setUint8(0, version);
  if (version === 1) {
    v.setUint32(20, 1000);
    v.setUint32(28, Math.round(seconds * 1000));
  } else {
    v.setUint32(12, 600);
    v.setUint32(16, Math.round(seconds * 600));
  }
  return cat(box('ftyp', new Uint8Array(12)), box('mdat', new Uint8Array(pad)), box('moov', box('mvhd', mvhd)));
}

