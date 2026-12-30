import { strFromU8, strToU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'

import { createZip } from './zip'

describe('createZip', () => {
  it('archives files with their names and contents', async () => {
    const data = await createZip([
      { name: 'a-compressed.png', data: strToU8('alpha') },
      { name: 'b-compressed.webp', data: strToU8('beta') },
    ])
    const entries = unzipSync(data)
    expect(Object.keys(entries).sort()).toEqual(['a-compressed.png', 'b-compressed.webp'])
    expect(strFromU8(entries['a-compressed.png']!)).toBe('alpha')
    expect(strFromU8(entries['b-compressed.webp']!)).toBe('beta')
  })

  it('renames duplicate names instead of overwriting them', async () => {
    const data = await createZip([
      { name: 'photo-compressed.png', data: strToU8('one') },
      { name: 'photo-compressed.png', data: strToU8('two') },
      { name: 'photo-compressed.png', data: strToU8('three') },
    ])
    const entries = unzipSync(data)
    expect(Object.keys(entries).sort()).toEqual([
      'photo-compressed-1.png',
      'photo-compressed-2.png',
      'photo-compressed.png',
    ])
    expect(strFromU8(entries['photo-compressed.png']!)).toBe('one')
    expect(strFromU8(entries['photo-compressed-1.png']!)).toBe('two')
    expect(strFromU8(entries['photo-compressed-2.png']!)).toBe('three')
  })

  it('produces an empty archive for an empty file list', async () => {
    const data = await createZip([])
    expect(unzipSync(data)).toEqual({})
  })
})
