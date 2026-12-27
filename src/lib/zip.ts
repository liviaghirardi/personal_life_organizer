/** Junta textos num .zip sem compressão: poucos arquivos pequenos não justificam uma biblioteca. */

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c
})

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

const u16 = (n: number) => [n & 0xff, (n >>> 8) & 0xff]
const u32 = (n: number) => [...u16(n & 0xffff), ...u16(n >>> 16)]
const UTF8_NAMES = 0x0800

export function zip(
  files: { name: string; text: string }[],
  date = new Date(),
): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder()
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1)
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
  const body: Uint8Array[] = []
  const directory: Uint8Array[] = []
  let offset = 0
  let directorySize = 0

  for (const file of files) {
    const name = encoder.encode(file.name)
    const data = encoder.encode(file.text)
    // Campos iguais no cabeçalho do arquivo e no índice do fim.
    const common = [
      ...u16(20),
      ...u16(UTF8_NAMES),
      ...u16(0),
      ...u16(time),
      ...u16(day),
      ...u32(crc32(data)),
      ...u32(data.length),
      ...u32(data.length),
      ...u16(name.length),
      ...u16(0),
    ]
    const header = Uint8Array.from([...u32(0x04034b50), ...common, ...name])
    const entry = Uint8Array.from([
      ...u32(0x02014b50),
      ...u16(20),
      ...common,
      ...u16(0),
      ...u16(0),
      ...u16(0),
      ...u32(0),
      ...u32(offset),
      ...name,
    ])
    body.push(header, data)
    directory.push(entry)
    offset += header.length + data.length
    directorySize += entry.length
  }

  const end = Uint8Array.from([
    ...u32(0x06054b50),
    ...u16(0),
    ...u16(0),
    ...u16(files.length),
    ...u16(files.length),
    ...u32(directorySize),
    ...u32(offset),
    ...u16(0),
  ])
  const out = new Uint8Array(offset + directorySize + end.length)
  let at = 0
  for (const part of [...body, ...directory, end]) {
    out.set(part, at)
    at += part.length
  }
  return out
}
