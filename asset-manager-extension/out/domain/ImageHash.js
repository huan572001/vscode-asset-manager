"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hashSimilarity = hashSimilarity;
function hashSimilarity(leftHex, rightHex) {
    const left = BigInt(`0x${leftHex}`);
    const right = BigInt(`0x${rightHex}`);
    const diff = left ^ right;
    const distance = countBits(diff);
    const maxBits = Math.max(leftHex.length, rightHex.length) * 4;
    return 1 - distance / maxBits;
}
function countBits(value) {
    let remaining = value;
    let count = 0;
    while (remaining > 0n) {
        count += Number(remaining & 1n);
        remaining >>= 1n;
    }
    return count;
}
//# sourceMappingURL=ImageHash.js.map