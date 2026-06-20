import sharp from "sharp";

export type RasterHash = {
  bits: bigint;
  size: number;
};

const HASH_SIZE = 8;

export async function perceptualHash(filePath: string): Promise<RasterHash> {
  const pixels = await sharp(filePath)
    .rotate()
    .resize(HASH_SIZE, HASH_SIZE, { fit: "fill" })
    .greyscale()
    .raw()
    .toBuffer();

  const average = pixels.reduce((total, value) => total + value, 0) / pixels.length;
  let bits = 0n;

  for (const value of pixels) {
    bits <<= 1n;
    if (value >= average) {
      bits |= 1n;
    }
  }

  return {
    bits,
    size: HASH_SIZE * HASH_SIZE
  };
}

export function hashSimilarity(left: RasterHash, right: RasterHash): number {
  const diff = left.bits ^ right.bits;
  const distance = countBits(diff);
  return 1 - distance / Math.max(left.size, right.size);
}

function countBits(value: bigint): number {
  let remaining = value;
  let count = 0;

  while (remaining > 0n) {
    count += Number(remaining & 1n);
    remaining >>= 1n;
  }

  return count;
}
