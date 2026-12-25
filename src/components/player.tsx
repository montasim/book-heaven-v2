import { Link, useRouter, useRouterState } from '@tanstack/react-router'
import { type ReactNode, createContext, useContext, useEffect, useRef, useState } from 'react'
import { catchUp, keepPlace, notePlace, placeOf } from '#/lib/place.ts'
import type { Item } from '#/lib/view.ts'
import { useApp } from './app.tsx'
import { Cover, Pill } from './ui.tsx'

/** What is in the player. All times in seconds; `sleep` is how long it may still play, 0 is off. */
type Track = { book: number; file: number; on: boolean; pos: number; len: number; speed: number; sleep: number }
type Player = {
  track: Track | null
  /** puts an audiobook in the player, where the person stopped */
  load: (book: Item) => void
  toggle: () => void
  pause: () => void
  seek: (to: number) => void
  /** moves on or back */
  skip: (by: number) => void
  faster: () => void
  later: () => void
  stop: () => void
}
const Ctx = createContext<Player>(null!)
export const usePlayer = () => useContext(Ctx)

const SPEEDS = [1, 1.25, 1.5, 2, 0.8]
const SLEEPS = [0, 15, 30, 60]
const two = (n: number) => String(n).padStart(2, '0')
/** "2:32:10" */
export const clock = (t: number) => {
  const s = Math.max(0, Math.round(t))
  return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`
}

/** One audio element for the whole site: it keeps playing while people look around. */
export function PlayerProvider({ children }: { children: ReactNode }) {
  const { lib, v, say } = useApp()
  const router = useRouter()
  const path = useRouterState({ select: (s) => s.location.pathname })
  const [track, setTrack] = useState<Track | null>(null)
  const el = useRef<HTMLAudioElement>(null)
  /** where to start as soon as the file is known */
  const start = useRef(0)
  /** it failed, and was asked for again */
  const again = useRef(false)
  const saved = useRef(0)
  const tick = useRef(0)

  const patch = (p: Partial<Track>) => setTrack((t) => t && { ...t, ...p })
  /** the browser's own time, or where it will start */
  const now = () => (el.current!.readyState ? el.current!.currentTime : start.current)
  const save = async (fresh = true) => {
    if (!track) return
    const t = now()
    const moved = t !== saved.current
    saved.current = t
    /* the last seconds are only thanks */
    if (moved) await keepPlace(lib, track.file, t, track.len > 0 && track.len - t <= Math.min(30, track.len / 50))
    if (fresh && t) await router.invalidate()
  }
  const play = () => {
    tick.current = Date.now()
    el.current!.play().catch((e: Error) => e.name === 'NotAllowedError' && patch({ on: false }))
  }

  const p: Player = {
    track,
    load(book) {
      const f = book.audio!
      if (track?.file === f.id) return
      if (track) void save()
      start.current = saved.current = placeOf(lib, f)
      again.current = false
      const a = el.current!
      a.src = `/api/files/${f.id}`
      a.playbackRate = a.defaultPlaybackRate = 1
      setTrack({ book: book.id, file: f.id, on: false, pos: start.current, len: f.seconds ?? 0, speed: 1, sleep: 0 })
    },
    toggle() {
      if (!track) return
      if (track.on) return p.pause()
      if (track.len && now() >= track.len - 0.5) p.seek(0)
      again.current = false
      if (el.current!.error) {
        start.current = track.pos
        el.current!.load()
      }
      patch({ on: true })
      play()
    },
    pause: () => el.current!.pause(),
    seek(to) {
      if (!track) return
      const t = Math.min(track.len || to, Math.max(0, to))
      if (el.current!.readyState) el.current!.currentTime = t
      else start.current = t
      patch({ pos: t })
    },
    skip: (by) => p.seek(now() + by),
    faster() {
      const speed = SPEEDS[(SPEEDS.indexOf(track!.speed) + 1) % SPEEDS.length]
      el.current!.playbackRate = el.current!.defaultPlaybackRate = speed
      patch({ speed })
    },
    later: () => patch({ sleep: 60 * (SLEEPS.find((m) => m > Math.ceil(track!.sleep / 60)) ?? 0) }),
    stop() {
      if (track) void save()
      quiet()
    },
  }
  function quiet() {
    const a = el.current!
    a.pause()
    a.removeAttribute('src')
    a.load()
    setTrack(null)
  }
  /* what listeners made earlier should call */
  const latest = useRef({ p, save, lib })
  useEffect(() => void (latest.current = { p, save, lib }))


  /* the book is gone, or is no longer for this person, or somebody else is looking now */
  const item = track ? v.byId.get(track.book) : undefined
  const lost = !!track && !(item?.audio?.can && item.audio.id === track.file)
  const who = `${lib.role} ${lib.me?.id}`
  const was = useRef(who)
  useEffect(() => {
    if (lost || (was.current !== who && track)) quiet()
    was.current = who
  }, [lost, who])

  useEffect(() => {
    let left = 0
    const retry = () => catchUp(latest.current.lib)
    const look = async () => {
      if (document.hidden) {
        left = Date.now()
        return void latest.current.save(false)
      }
      await retry()
      /* back after a while: another device may have gone on */
      if (left && Date.now() - left > 60_000) void router.invalidate()
    }
    document.addEventListener('visibilitychange', look)
    window.addEventListener('online', retry)
    return () => {
      document.removeEventListener('visibilitychange', look)
      window.removeEventListener('online', retry)
    }
  }, [])
  /* it did: a player that stands still goes there too */
  const at = item?.audio?.at
  useEffect(() => {
    if (!track || track.on || !item?.audio || Math.abs(now() - saved.current) > 1) return
    const t = placeOf(lib, item.audio)
    if (Math.abs(t - saved.current) <= 1) return
    p.seek(t)
    saved.current = t
  }, [at])
  /* no player on the sign-in page, so no sound either */
  useEffect(() => {
    if (path === '/signin') latest.current.p.pause()
  }, [path])

  /* the lock screen of a phone, and the keys of a keyboard */
  const title = item?.title
  const author = item?.author
  useEffect(() => {
    const m = navigator.mediaSession
    if (!m || !title) return
    m.metadata = new MediaMetadata({ title, artist: author })
    const keys: [MediaSessionAction, () => void][] = [
      ['play', () => !el.current!.paused || latest.current.p.toggle()],
      ['pause', () => latest.current.p.pause()],
      ['seekbackward', () => latest.current.p.skip(-15)],
      ['seekforward', () => latest.current.p.skip(30)],
    ]
    for (const [k, f] of keys) m.setActionHandler(k, f)
    return () => {
      m.metadata = null
      for (const [k] of keys) m.setActionHandler(k, null)
    }
  }, [title, author])

  const onTime = () => {
    if (!track) return
    const t = now()
    if (el.current!.paused) return patch({ pos: t })
    const passed = (Date.now() - tick.current) / 1000
    tick.current = Date.now()
    const sleep = Math.max(0, track.sleep - passed)
    if (track.sleep && !sleep) p.pause()
    notePlace(lib, track.file, t)
    if (Math.abs(t - saved.current) >= 15) void save(item?.own?.mark === 'unread')
    patch({ pos: t, sleep })
  }
  const onError = () => {
    if (!track || !el.current!.hasAttribute('src')) return
    if (again.current) {
      patch({ on: false })
      return say('This file cannot be opened')
    }
    /* the private link has run out: ask for a new one and go on from the same second */
    again.current = true
    start.current = track.pos
    el.current!.load()
    if (track.on) play()
  }

  const mini = item && track && !lost && (track.on || track.pos > 0) && !/^\/(add|signin|books\/\d+\/(read|listen))\/?$/.test(path)
  return (
    <Ctx value={p}>
      {children}
      <audio
        ref={el}
        preload="metadata"
        onLoadedMetadata={(e) => {
          e.currentTarget.currentTime = start.current
          if (Number.isFinite(e.currentTarget.duration)) patch({ len: e.currentTarget.duration })
        }}
        onTimeUpdate={onTime}
        onPlaying={() => {
          again.current = false
          tick.current = Date.now()
          patch({ on: true })
        }}
        onPause={(e) => {
          if (e.currentTarget.error) return
          patch({ on: false })
          void save()
        }}
        onEnded={() => patch({ on: false, sleep: 0 })}
        onError={onError}
      />
      {mini && (
        <div role="group" aria-label="Now playing" data-mini className="animate-[rise_.4s_var(--soften)] fixed right-1/2 bottom-3 z-5 flex w-max max-w-[calc(100%-24px)] translate-x-1/2 items-center gap-1.5 rounded-[34px] bg-card py-[7px] pr-[9px] pl-[7px] shadow-[0_0_0_.5px_rgb(var(--sh)/.12),0_22px_44px_-14px_rgb(var(--sh)/.55)] tab:right-gutter tab:translate-x-0">
          <Link to="/books/$id/listen" params={{ id: String(item.id) }} aria-label={`Now playing, ${item.title}`} className="flex min-h-12 min-w-0 items-center gap-3 rounded-3xl font-medium">
            <Cover look={item.look} className="ml-2 w-8 flex-none rounded-[2px_4px_4px_2px]" />
            <span className="min-w-0">
              <span className="block truncate">{item.title}</span>
              <small className="flex items-center gap-1.5 text-[13px] font-normal text-soft tabular-nums">
                {track.on && (
                  <span aria-hidden="true" className="flex h-2.5 items-end gap-0.5 text-acc">
                    {['', '[animation-delay:-.5s]', '[animation-delay:-.25s]'].map((d) => (
                      <i key={d} className={`h-full w-[2.5px] origin-bottom animate-[sound_.75s_ease-in-out_infinite_alternate] rounded-full bg-current ${d}`} />
                    ))}
                  </span>
                )}
                {clock(track.len - track.pos)} left
              </small>
            </span>
          </Link>
          <Pill icon={track.on ? 'pause' : 'play'} label={track.on ? 'Pause' : 'Play'} onClick={p.toggle} />
          <Pill icon="x" label="Stop" onClick={p.stop} />
        </div>
      )}
    </Ctx>
  )
}
