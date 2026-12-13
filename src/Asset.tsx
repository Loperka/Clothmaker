import React, { useEffect, useRef } from 'react'
import { blob } from './images'
import type { ImageRef } from './models'
export function Asset({
  asset,
  ...props
}: { asset: ImageRef } & Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'>) {
  const ref = useRef<HTMLImageElement>(null)
  useEffect(() => {
    let href = '',
      alive = true
    const el = ref.current!
    async function read() {
      try {
        const b = await blob(asset)
        if (alive) {
          href = URL.createObjectURL(b)
          // Own src in the same effect as the URL. A queued state update
          // can otherwise install a stale thumbnail during the next commit.
          el.src = href
        }
      } catch {
        if (alive) el.alt = 'Нет изображения'
      }
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          obs.disconnect()
          void read()
        }
      },
      { rootMargin: '200px' },
    )
    obs.observe(el)
    return () => {
      alive = false
      obs.disconnect()
      if (href) {
        if (el.getAttribute('src') === href) el.removeAttribute('src')
        URL.revokeObjectURL(href)
      }
    }
  }, [asset.hash])
  return <img {...props} alt={props.alt ?? ''} ref={ref} />
}
