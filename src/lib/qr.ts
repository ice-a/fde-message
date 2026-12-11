/**
 * 极简 QR 码生成器（纯 TypeScript，无依赖）。
 * 仅支持 byte 模式、纠错级别 L、版本 1–10，足够编码 URL。
 * 参考 ISO/IEC 18004；实现针对本项目的分享链接场景做了精简。
 */

const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
;(function initTables() {
  let value = 1
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = value
    GF_LOG[value] = i
    value <<= 1
    if (value & 0x100) value ^= 0x11d
  }
  for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255]
})()

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0
  return GF_EXP[GF_LOG[a]! + GF_LOG[b]!]
}

function rsGenerator(degree: number): number[] {
  let poly = [1]
  for (let i = 0; i < degree; i += 1) {
    const next = new Array<number>(poly.length + 1).fill(0)
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= gfMul(poly[j]!, 1)
      next[j + 1] ^= gfMul(poly[j]!, GF_EXP[i]!)
    }
    poly = next
  }
  return poly
}

function rsEncode(data: number[], eccLength: number): number[] {
  const generator = rsGenerator(eccLength)
  const remainder = new Array<number>(eccLength).fill(0)
  for (const byte of data) {
    const factor = byte ^ remainder[0]!
    remainder.shift()
    remainder.push(0)
    if (factor !== 0) {
      for (let i = 0; i < eccLength; i += 1) {
        remainder[i]! ^= gfMul(generator[i + 1]!, factor)
      }
    }
  }
  return remainder
}

interface VersionSpec {
  version: number
  size: number
  dataCodewords: number
  eccPerBlock: number
  blocks: number
}

const SPECS: VersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 19, eccPerBlock: 7, blocks: 1 },
  { version: 2, size: 25, dataCodewords: 34, eccPerBlock: 10, blocks: 1 },
  { version: 3, size: 29, dataCodewords: 55, eccPerBlock: 15, blocks: 1 },
  { version: 4, size: 33, dataCodewords: 80, eccPerBlock: 20, blocks: 2 },
  { version: 5, size: 37, dataCodewords: 108, eccPerBlock: 26, blocks: 2 },
  { version: 6, size: 41, dataCodewords: 136, eccPerBlock: 18, blocks: 4 },
  { version: 7, size: 45, dataCodewords: 156, eccPerBlock: 20, blocks: 4 },
  { version: 8, size: 49, dataCodewords: 194, eccPerBlock: 24, blocks: 4 },
  { version: 9, size: 53, dataCodewords: 232, eccPerBlock: 30, blocks: 5 },
  { version: 10, size: 57, dataCodewords: 274, eccPerBlock: 18, blocks: 8 },
]

const ALIGN_CENTERS: Record<number, number[]> = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
}

function byteData(text: string): number[] {
  const bytes = new TextEncoder().encode(text)
  const spec = SPECS.find((candidate) => {
    const capacity = candidate.dataCodewords * candidate.blocks - candidate.blocks + 1
    const overhead = 2 + Math.min(candidate.blocks - 1, 1)
    return bytes.length + overhead <= candidate.dataCodewords * candidate.blocks - candidate.eccPerBlock * candidate.blocks + 0
      ? false
      : bytes.length + overhead <= capacity
  })
  if (!spec) throw new Error('内容过长，无法生成二维码。')
  const lengthBits = spec.version < 10 ? 8 : 16
  const bits: number[] = []
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >> i) & 1)
  }
  push(0b0100, 4)
  push(bytes.length, lengthBits)
  for (const byte of bytes) push(byte, 8)
  const capacityBits = spec.dataCodewords * spec.blocks * 8
  push(0, Math.min(4, capacityBits - bits.length))
  while (bits.length % 8 !== 0) bits.push(0)
  const codewords: number[] = []
  for (let i = 0; i < bits.length; i += 8) {
    let value = 0
    for (let j = 0; j < 8; j += 1) value = (value << 1) | bits[i + j]!
    codewords.push(value)
  }
  const padBytes = [0xec, 0x11]
  let padIndex = 0
  while (codewords.length < spec.dataCodewords * spec.blocks) {
    codewords.push(padBytes[padIndex++ % 2]!)
  }
  return codewords
}

function interleave(codewords: number[], spec: VersionSpec): number[] {
  const ecc: number[][] = []
  const data: number[][] = []
  const blockSize = Math.floor(codewords.length / spec.blocks)
  for (let block = 0; block < spec.blocks; block += 1) {
    const start = block * blockSize
    const chunk = codewords.slice(start, start + blockSize)
    data.push(chunk)
    ecc.push(rsEncode(chunk, spec.eccPerBlock))
  }
  const result: number[] = []
  const maxData = Math.max(...data.map((chunk) => chunk.length))
  for (let i = 0; i < maxData; i += 1) {
    for (const chunk of data) if (i < chunk.length) result.push(chunk[i]!)
  }
  for (let i = 0; i < spec.eccPerBlock; i += 1) {
    for (const chunk of ecc) result.push(chunk[i]!)
  }
  return result
}

export interface QrOptions {
  scale?: number
  margin?: number
  dark?: string
  light?: string
}

export function QRCode(text: string, options: QrOptions = {}): string {
  const margin = options.margin ?? 2
  const dark = options.dark ?? '#1d1d1f'
  const light = options.light ?? '#ffffff'

  const payload = byteData(text)
  const spec = SPECS.find((candidate) => {
    const total = candidate.blocks * (candidate.dataCodewords + candidate.eccPerBlock)
    return payload.length <= total
  })
  if (!spec) throw new Error('内容过长，无法生成二维码。')
  const codewords = interleave(payload, spec)
  const size = spec.size
  const modules: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false))
  const reserved: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false))

  function setFinder(row: number, column: number) {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const targetRow = row + r
        const targetColumn = column + c
        if (targetRow < 0 || targetRow >= size || targetColumn < 0 || targetColumn >= size) continue
        const inRing =
          (r >= 0 && r <= 6 && (c === 0 || c === 6)) ||
          (c >= 0 && c <= 6 && (r === 0 || r === 6))
        const inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4
        modules[targetRow]![targetColumn] = inRing || inCore
        reserved[targetRow]![targetColumn] = true
      }
    }
  }

  setFinder(0, 0)
  setFinder(0, size - 7)
  setFinder(size - 7, 0)

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    modules[6]![i] = i % 2 === 0
    reserved[6]![i] = true
    modules[i]![6] = i % 2 === 0
    reserved[i]![6] = true
  }

  // Alignment patterns
  const centers = ALIGN_CENTERS[spec.version]!
  for (const row of centers) {
    for (const column of centers) {
      if (
        (row === 6 && column === 6) ||
        (row === 6 && column === size - 7) ||
        (row === size - 7 && column === 6)
      )
        continue
      for (let r = -2; r <= 2; r += 1) {
        for (let c = -2; c <= 2; c += 1) {
          const targetRow = row + r
          const targetColumn = column + c
          const inRing = Math.max(Math.abs(r), Math.abs(c)) === 2
          const inCore = r === 0 && c === 0
          modules[targetRow]![targetColumn] = inRing || inCore
          reserved[targetRow]![targetColumn] = true
        }
      }
    }
  }

  // Reserve format info areas
  for (let i = 0; i < 9; i += 1) {
    reserved[8]![i] = true
    reserved[i]![8] = true
  }
  for (let i = 0; i < 8; i += 1) {
    reserved[8]![size - 1 - i] = true
    reserved[size - 1 - i]![8] = true
  }

  // Dark module
  modules[size - 8]![8] = true
  reserved[size - 8]![8] = true

  // Place data with mask 0 (checkerboard)
  const totalCodewordBits = codewords.length * 8
  let bitIndex = 0
  let upward = true
  for (let column = size - 1; column > 0; column -= 2) {
    const left = column === 6 ? column - 1 : column
    for (let step = 0; step < size; step += 1) {
      const row = upward ? size - 1 - step : step
      for (const targetColumn of [left, left - 1]) {
        if (reserved[row]![targetColumn]!) continue
        if (bitIndex < totalCodewordBits) {
          const byte = codewords[bitIndex >> 3]!
          const bit = (byte >> (7 - (bitIndex & 7))) & 1
          bitIndex += 1
          const mask = (row + targetColumn) % 2 === 0
          modules[row]![targetColumn] = mask ? bit === 0 : bit === 1
        }
      }
    }
    upward = !upward
  }

  // Format info: EC level L (01) + mask 0 (000) => 0b010000000001110 ≡ BCH computed below
  const formatBits = (() => {
    const data = 0b01 << 3 // level L
    const rem = (() => {
      let value = data << 10
      const generator = 0b10100110111
      for (let i = 14; i >= 10; i -= 1) {
        if ((value >> i) & 1) value ^= generator << (i - 10)
      }
      return value
    })()
    let value = ((data << 10) | rem) ^ 0b101010000010010
    return Array.from({ length: 15 }, (_, i) => ((value >> (14 - i)) & 1) === 1)
  })()

  const formatPositions: [number, number][] = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ]
  formatPositions.forEach(([row, column], index) => {
    const bit = formatBits[index]!
    modules[row]![column] = bit
    modules[column]![row] = row !== 6 && column !== 6 ? bit : modules[column]![row]!
  })

  const quiet = size + margin * 2
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${quiet} ${quiet}" shape-rendering="crispEdges">`
  svg += `<rect width="${quiet}" height="${quiet}" fill="${light}"/>`
  svg += `<path fill="${dark}" d="`
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      if (modules[row]![column]) {
        svg += `M${column + margin} ${row + margin}h1v1h-1z`
      }
    }
  }
  svg += '"/></svg>'
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
