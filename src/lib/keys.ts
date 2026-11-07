const AUTO_KEYS = 'azertyuiopqsdfghjklmwxcvbn'

export const RESERVED_KEYS = new Set(['escape'])

export function normalizeKey(key: string) {
  return key.toLowerCase()
}

export function isAssignable(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey) return false
  if (['shift', 'control', 'alt', 'meta', 'dead', 'unidentified', 'capslock', 'tab'].includes(e.key.toLowerCase())) return false
  return !RESERVED_KEYS.has(normalizeKey(e.key))
}

export function formatKey(key: string) {
  if (key === ' ') return 'Espace'
  if (key.length === 1) return key.toUpperCase()
  const names: Record<string, string> = {
    arrowup: '↑',
    arrowdown: '↓',
    arrowleft: '←',
    arrowright: '→',
    enter: 'Entrée',
  }
  return names[key] ?? key.charAt(0).toUpperCase() + key.slice(1)
}

export function nextFreeKey(used: Set<string>) {
  return [...AUTO_KEYS].find((k) => !used.has(k)) ?? null
}
