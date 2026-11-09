export {}

declare global {
  interface Window {
    soundboard?: {
      setHotkeys: (bindings: { hotkey: string; accelerator: string }[]) => Promise<string[]>
      onHotkey: (callback: (hotkey: string) => void) => () => void
    }
  }
}
