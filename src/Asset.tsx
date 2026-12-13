import React, { useEffect, useRef, useState } from 'react'
import { blob } from './images'
import type { ImageRef } from './models'
export function Asset({
  asset,
  ...props
}: { asset: ImageRef } & Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'>) {
  const ref = useRef<HTMLImageElement>(null)
  const [src, update] = useState<string>()
  useEffect(() => {
    let href = '',
      alive = true
    const el = ref.current!
    async function read() {
      try {
        const b = await blob(asset)
        if (alive) {
          href = URL.createObjectURL(b)
          update(href)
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
      if (href) URL.revokeObjectURL(href)
    }
  }, [asset.hash])
  return <img {...props} alt={props.alt ?? ''} src={src} ref={ref} />
}
