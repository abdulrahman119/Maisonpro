// Sound, vibration and device alerts for new notices and messages.
// Browsers only allow sound after the user has touched the page, so the audio context is unlocked on the first tap.
import { strings, type StringKey } from './strings'
import type { NoticeKind } from './notices'

const KEY = 'misonpro.alerts'
export const alertsEnabled = () => localStorage.getItem(KEY) !== 'off'
export function setAlertsEnabled(on: boolean) {
  localStorage.setItem(KEY, on ? 'on' : 'off')
}

let ctx: AudioContext | null = null
function unlockAudio() {
  if (!ctx) {
    const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtor) return
    ctx = new AudioCtor()
  }
  if (ctx.state === 'suspended') void ctx.resume()
}
if (typeof window !== 'undefined') {
  const onFirstTouch = () => {
    unlockAudio()
    window.removeEventListener('pointerdown', onFirstTouch)
  }
  window.addEventListener('pointerdown', onFirstTouch)
}

/** Two short rising tones, like a chat app. */
function playChime() {
  if (!ctx || ctx.state !== 'running') return
  const t0 = ctx.currentTime
  for (const [freq, at] of [[880, 0], [1320, 0.16]] as const) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, t0 + at)
    gain.gain.exponentialRampToValueAtTime(0.25, t0 + at + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.45)
    osc.connect(gain).connect(ctx.destination)
    osc.start(t0 + at)
    osc.stop(t0 + at + 0.5)
  }
}

function vibrate() {
  // Android and most Chromium browsers. iPhone Safari has no vibration API.
  if ('vibrate' in navigator) navigator.vibrate([180, 90, 180])
}

function language(): number {
  const lang = localStorage.getItem('misonpro.language')
  return lang === 'fr' ? 1 : lang === 'en' ? 2 : 0
}

/** A device notification, shown only when the app is in the background and the user allowed it. */
function deviceNotify(kind: NoticeKind, url: string) {
  if (!document.hidden || !('Notification' in window) || Notification.permission !== 'granted') return
  const title = 'MISONPRO'
  const body = strings[({ request_received: 'notif.requestReceived', request_updated: 'notif.requestUpdated', review_received: 'notif.reviewReceived', message: 'notif.newMessage' } as Record<NoticeKind, StringKey>)[kind]][language()]
  try {
    const note = new Notification(title, { body, tag: 'misonpro' })
    note.onclick = () => { window.focus(); location.href = url; note.close() }
  } catch {
    // Some mobile browsers refuse a page-made notification. The sound and vibration still play.
  }
}

/** Called for every new notice or message that belongs to the signed-in user. */
export function announce(kind: NoticeKind) {
  if (!alertsEnabled()) return
  playChime()
  vibrate()
  deviceNotify(kind, kind === 'message' ? '/account/messages' : '/account/notifications')
  window.dispatchEvent(new CustomEvent<NoticeKind>('misonpro:notice', { detail: kind }))
}
