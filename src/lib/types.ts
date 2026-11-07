export interface Pad {
  id: string
  name: string
  hue: number
  hotkey: string | null
  volume: number
  loop: boolean
  order: number
  duration: number
  peaks: number[]
  blob: Blob
}

export const HUES = [25, 55, 95, 150, 190, 235, 285, 335] as const
