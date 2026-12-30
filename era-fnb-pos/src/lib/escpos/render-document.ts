import iconv from "iconv-lite";

export function escposCols(widthMm: number): number {
  return widthMm === 58 ? 32 : 48;
}

function padLine(width: number, left: string, right: string): string {
  const leftW = [...left].length;
  const rightW = [...right].length;
  let space = width - leftW - rightW;
  if (space < 1) space = 1;
  return left + " ".repeat(space) + right;
}

export function encodeEscPosText(text: string, codePage: string): Buffer {
  const enc = (codePage || "CP857").toUpperCase().replace(/-/g, "");
  if (iconv.encodingExists(enc)) {
    return iconv.encode(text, enc);
  }
  return iconv.encode(text, "latin1");
}

export function finalizeEscPos(bodyText: string, codePage: string): Buffer {
  const init = Buffer.from([0x1b, 0x40]);
  const encoded = encodeEscPosText(bodyText, codePage);
  const tail = Buffer.from([0x0a, 0x1d, 0x56, 0x00]);
  return Buffer.concat([init, encoded, tail]);
}

export { padLine };