const AUTO_KEYS = 'azertyuiopqsdfghjklmwxcvbn'

const MODIFIER_KEYS = new Set(['shift', 'control', 'alt', 'meta', 'dead', 'unidentified', 'capslock'])

const CODE_TOKEN: Record<string, string> = {
  Space: ' ',
  Enter: 'enter',
  ArrowUp: 'arrowup',
  ArrowDown: 'arrowdown',
  ArrowLeft: 'arrowleft',
  ArrowRight: 'arrowright',
  Home: 'home',
  End: 'end',
  PageUp: 'pageup',
  PageDown: 'pagedown',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Semicolon: ';',
  Quote: "'",
  Backquote: '`',
  Backslash: '\\',
  IntlBackslash: '<',
  Comma: ',',
  Period: '.',
  Slash: '/',
}

const NUMPAD: Record<string, string> = {
  Numpad0: 'num0',
  Numpad1: 'num1',
  Numpad2: 'num2',
  Numpad3: 'num3',
  Numpad4: 'num4',
  Numpad5: 'num5',
  Numpad6: 'num6',
  Numpad7: 'num7',
  Numpad8: 'num8',
  Numpad9: 'num9',
  NumpadAdd: 'numadd',
  NumpadSubtract: 'numsub',
  NumpadMultiply: 'nummult',
  NumpadDivide: 'numdiv',
  NumpadDecimal: 'numdec',
}

const TOKEN_ACCEL: Record<string, string> = {
  ' ': 'Space',
  enter: 'Return',
  arrowup: 'Up',
  arrowdown: 'Down',
  arrowleft: 'Left',
  arrowright: 'Right',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown',
  '-': 'Minus',
  '=': '=',
  numadd: 'numadd',
  numsub: 'numsub',
  nummult: 'nummult',
  numdiv: 'numdiv',
  numdec: 'numdec',
}

const TOKEN_LABEL: Record<string, string> = {
  ' ': 'Espace',
  enter: 'Entrée',
  arrowup: '↑',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
  home: 'Début',
  end: 'Fin',
  pageup: 'Page ↑',
  pagedown: 'Page ↓',
  numadd: 'Pavé +',
  numsub: 'Pavé -',
  nummult: 'Pavé *',
  numdiv: 'Pavé /',
  numdec: 'Pavé .',
  ctrl: 'Ctrl',
  alt: 'Alt',
  shift: 'Maj',
}

function baseToken(e: KeyboardEvent) {
  const numpad = NUMPAD[e.code]
  if (numpad) return numpad
  if (/^F\d{1,2}$/.test(e.code)) return e.code.toLowerCase()
  // The number row is registered by its position: on AZERTY the key that types "é" is still the 2 key.
  if (e.code.startsWith('Digit')) return e.code.slice('Digit'.length)
  const key = e.key.toLowerCase()
  if (/^[a-z]$/.test(key) && e.code.startsWith('Key')) return key
  return CODE_TOKEN[e.code] ?? (key.length === 1 ? key : null)
}

export function hotkeyFromEvent(e: KeyboardEvent) {
  if (e.metaKey || e.repeat) return null
  if (MODIFIER_KEYS.has(e.key.toLowerCase())) return null
  const base = baseToken(e)
  if (!base || base === 'escape' || base === 'tab') return null
  const mods: string[] = []
  if (e.ctrlKey) mods.push('ctrl')
  if (e.altKey) mods.push('alt')
  const named = base.startsWith('num') || base.startsWith('arrow') || /^f\d+$/.test(base)
  if (e.shiftKey && (e.ctrlKey || e.altKey || named)) mods.push('shift')
  return [...mods, base].join('+')
}

export function toAccelerator(hotkey: string) {
  const parts = hotkey.split('+')
  const key = parts.pop()
  if (!key) return null
  const mods = parts.map((part) => ({ ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift' })[part] ?? null)
  if (mods.some((part) => part === null)) return null
  let accel: string | null = null
  if (/^num\d$/.test(key)) accel = 'num' + key.slice(3)
  else if (/^f\d{1,2}$/.test(key)) accel = key.toUpperCase()
  else if (/^[a-z0-9]$/.test(key)) accel = key.toUpperCase()
  else if (key.length === 1) accel = key
  else accel = TOKEN_ACCEL[key] ?? null
  if (!accel) return null
  return [...mods, accel].join('+')
}

export function formatKey(hotkey: string) {
  return hotkey
    .split('+')
    .map((part) => {
      if (/^num\d$/.test(part)) return `Pavé ${part.slice(3)}`
      if (TOKEN_LABEL[part]) return TOKEN_LABEL[part]
      if (/^f\d+$/.test(part)) return part.toUpperCase()
      if (part.length === 1) return part.toUpperCase()
      return part.charAt(0).toUpperCase() + part.slice(1)
    })
    .join('+')
}

export function blocksTyping(hotkey: string) {
  if (hotkey.includes('+')) return false
  return !(hotkey.startsWith('num') || hotkey.startsWith('arrow') || /^f\d+$/.test(hotkey))
}

export function nextFreeKey(used: Set<string>) {
  return [...AUTO_KEYS].find((key) => !used.has(key)) ?? null
}
