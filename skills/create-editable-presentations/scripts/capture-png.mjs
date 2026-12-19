import zlib from 'node:zlib';

export function decodeCapturePng(buffer, expected) {
  if (buffer.length < 33 || buffer.toString('hex', 0, 16) !== '89504e470d0a1a0a0000000d49484452') {
    throw new Error('invalid PNG signature or IHDR');
  }
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  const [bitDepth, colorType, compression, filter, interlace] = buffer.subarray(24, 29);
  if (!width || !height || compression || filter) throw new Error('invalid PNG header');
  const info = { width, height, bitDepth, colorType, interlace };
  if (expected && (width !== expected.width || height !== expected.height)) return info;
  if (bitDepth !== 8 || ![2, 6].includes(colorType) || interlace !== 0) return info;

  const data = [];
  let offset = 8;
  let ended = false;
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const end = offset + 8 + length;
    if (end + 4 > buffer.length) throw new Error('truncated PNG chunk');
    if (zlib.crc32 && zlib.crc32(buffer.subarray(offset + 4, end)) !== buffer.readUInt32BE(end)) {
      throw new Error('invalid PNG chunk checksum');
    }
    if (type === 'IDAT') data.push(buffer.subarray(offset + 8, end));
    if (type === 'IEND') {
      ended = length === 0 && end + 4 === buffer.length;
      break;
    }
    offset = end + 4;
  }
  if (!ended || !data.length) throw new Error('incomplete PNG');
  const stride = 1 + width * (colorType === 6 ? 4 : 3);
  const bytes = stride * height;
  const raw = zlib.inflateSync(Buffer.concat(data), { maxOutputLength: bytes });
  if (raw.length !== bytes) throw new Error('unexpected PNG scanline length');
  for (let row = 0; row < raw.length; row += stride) {
    if (raw[row] > 4) throw new Error('invalid PNG scanline filter');
  }
  return { ...info, raw };
}
