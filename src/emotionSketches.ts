import type { Expression } from './character'
import type { ImageRef } from './models'
import { create, ctx, raster } from './images'
import { eyeShapes, freckles } from './portraitEyes'

export const sketchWidth = 640
export const intensities = ['low', 'normal', 'high'] as const
export type EmotionIntensity = (typeof intensities)[number]
export type EmotionMix = Record<'brows' | 'eyes' | 'mouth', EmotionIntensity>
export type PortraitStyle = { eyes?: 'classic' | keyof typeof eyeShapes; freckles?: boolean }
const ink = '#191b28'

// Одни и те же пропорции «Формы 01», разная работа бровей, век и рта.
// Координаты глаза и брови даны для правой половины рисунка.
type Features = {
  brow: string
  furrow?: string
  eye: string
  iris?: readonly [number, number, number]
  crease?: string
  mouth: string
  fill?: string
  teeth?: string
  tongue?: string
  detail?: string
}
const neutral: Features = {
  brow: 'M10 100 Q24 94 38 100',
  eye: 'M10 117 Q20 103 37 113 Q28 125 10 117Z',
  iris: [22, 114, 5.8],
  mouth: 'M-13 150 Q0 151 13 150',
}
const faces: Record<Exclude<Expression, 'neutral'>, Record<EmotionIntensity, Features>> = {
  joy: {
    low: {
      brow: 'M10 98 Q24 90 38 98',
      eye: 'M10 116 Q22 102 37 113 Q24 121 10 116Z',
      iris: [22, 114, 5.7],
      mouth: 'M-16 146 Q0 158 16 146',
    },
    normal: {
      brow: 'M10 96 Q25 84 39 96',
      eye: 'M11 117 Q22 103 36 114',
      crease: 'M30 123 Q36 121 39 117',
      mouth: 'M-21 139 Q0 148 21 139 Q13 161 0 161 Q-13 161 -21 139Z',
      fill: ink,
      teeth: 'M-17 142 Q0 148 17 142 L13 148 Q0 152 -13 148Z',
      tongue: 'M-10 156 Q0 151 10 156 Q0 164 -10 156Z',
    },
    high: {
      brow: 'M9 88 C18 76 32 77 41 87',
      eye: 'M9 114 Q22 95 39 112',
      crease: 'M35 119 L44 115 M14 120 Q25 123 31 119',
      mouth: 'M-26 135 Q0 148 26 135 C19 158 13 166 0 166 C-13 166 -19 158 -26 135Z',
      fill: ink,
      teeth: 'M-22 139 Q0 149 22 139 L17 147 Q0 155 -17 147Z',
      tongue: 'M-13 159 Q0 149 13 159 Q0 169 -13 159Z',
    },
  },
  anger: {
    low: {
      brow: 'M8 103 Q24 101 38 96',
      eye: 'M10 116 Q23 110 37 110 Q26 125 10 116Z',
      iris: [22, 114, 5.6],
      mouth: 'M-15 152 Q-9 149 1 150 L15 150',
    },
    normal: {
      brow: 'M6 107 Q23 103 39 91',
      eye: 'M10 115 L37 107 Q30 127 10 115Z',
      iris: [21, 113, 5],
      furrow: 'M4 98 L7 101',
      crease: 'M33 124 L39 119',
      mouth: 'M-17 153 Q-11 147 -5 147 L7 147 Q13 148 17 151',
    },
    high: {
      brow: 'M4 110 Q17 106 40 87',
      eye: 'M9 117 Q22 106 39 102 Q34 124 9 117Z',
      iris: [21, 112, 4.7],
      furrow: 'M3 96 L5 102',
      crease: 'M14 122 Q27 125 38 116',
      mouth: 'M-21 156 C-19 143 -10 142 0 143 C10 142 19 143 21 156 Q0 151 -21 156Z',
      fill: '#fff',
      detail: 'M-18 151 Q0 146 18 151',
    },
  },
  sadness: {
    low: {
      brow: 'M10 95 Q24 100 38 101',
      eye: 'M10 115 Q20 106 37 118 Q23 125 10 115Z',
      iris: [22, 118, 5.6],
      mouth: 'M-13 153 Q0 146 13 153',
    },
    normal: {
      brow: 'M10 90 Q16 99 37 103',
      eye: 'M10 115 Q20 111 36 120 Q21 126 10 115Z',
      iris: [21, 120, 5.6],
      crease: 'M16 125 Q24 130 30 127',
      mouth: 'M-14 156 Q0 142 14 156',
    },
    high: {
      brow: 'M7 84 C12 96 24 103 39 103',
      eye: 'M10 111 Q21 123 38 121',
      furrow: 'M4 92 L6 97',
      crease: 'M11 120 Q22 130 33 127',
      mouth: 'M-18 159 C-11 149 -7 144 0 146 C7 144 11 149 18 159 Q0 153 -18 159Z',
      fill: ink,
      detail: 'M-6 161 Q0 158 6 161',
    },
  },
  fear: {
    low: {
      brow: 'M8 96 Q14 91 23 95 L38 100',
      eye: 'M10 117 C12 103 32 103 37 116 Q26 124 10 117Z',
      iris: [22, 113, 5.3],
      mouth: 'M-17 153 Q-14 149 -7 150 L7 150 Q14 149 17 153',
    },
    normal: {
      brow: 'M8 92 Q14 84 25 91 L39 100',
      eye: 'M10 118 C11 98 33 97 37 117 Q24 123 10 118Z',
      iris: [21, 113, 4.7],
      furrow: 'M3 86 L4 90',
      crease: 'M11 122 Q26 127 35 121',
      mouth: 'M-18 153 Q-12 141 -3 144 C6 146 12 141 18 153 Q0 149 -18 153Z',
      fill: '#fff',
    },
    high: {
      brow: 'M6 88 Q10 81 20 83 L40 92',
      eye: 'M8 118 C9 89 36 88 39 116 Q25 125 8 118Z',
      iris: [21, 111, 4],
      furrow: 'M3 79 L4 83',
      crease: 'M10 123 Q23 130 37 121 M18 130 L27 130',
      mouth:
        'M-23 157 C-23 147 -16 140 -7 142 Q0 144 7 142 C16 140 23 147 23 157 Q21 161 14 158 Q0 155 -14 158 Q-21 161 -23 157Z',
      fill: ink,
      teeth: 'M-19 149 Q-16 142 -7 144 Q0 146 7 144 Q16 142 19 149 Q0 148 -19 149Z',
    },
  },
  surprise: {
    low: {
      brow: 'M10 95 Q24 85 38 95',
      eye: 'M10 115 C13 102 34 102 37 114 Q25 128 10 115Z',
      iris: [22, 113, 6.1],
      mouth: 'M-7 151 Q0 145 7 151 Q0 157 -7 151Z',
      fill: ink,
    },
    normal: {
      brow: 'M9 91 Q23 76 39 89',
      eye: 'M10 114 C10 96 36 96 36 114 C36 128 10 128 10 114Z',
      iris: [22, 113, 6.4],
      mouth: 'M-9 152 C-9 136 9 136 9 152 C9 168 -9 168 -9 152Z',
      fill: ink,
      tongue: 'M-6 157 Q0 151 6 157 Q0 165 -6 157Z',
    },
    high: {
      brow: 'M7 85 Q22 65 40 83',
      eye: 'M7 111 C7 89 39 89 39 111 C39 132 7 132 7 111Z',
      iris: [22, 111, 6.4],
      mouth: 'M-13 154 C-13 135 13 135 13 154 C13 175 -13 175 -13 154Z',
      fill: ink,
      tongue: 'M-9 162 Q0 154 9 162 Q0 172 -9 162Z',
    },
  },
}

// Предпросмотр не создаёт ресурсов проекта. Для эскиза рисуем те же линии в полном размере.
export function emotionPreview(
  slot: Expression,
  intensity: EmotionIntensity | EmotionMix = 'normal',
  width = 160,
  style?: PortraitStyle,
): HTMLCanvasElement {
  const canvas = create(width, Math.round((width * 6) / 5))
  const g = ctx(canvas)
  g.scale(canvas.width / 160, canvas.height / 192)
  g.translate(80, -34)
  g.lineJoin = g.lineCap = 'round'
  const skin = '#f7f1e9'
  const wash = '#1e20412b'
  function paint(d: string, fill: string, width = 0) {
    const path = new Path2D(d)
    if (fill) {
      g.fillStyle = fill
      g.fill(path)
    }
    if (width) {
      g.lineWidth = width
      g.strokeStyle = ink
      g.stroke(path)
    }
  }
  function dot(x: number, y: number, r: number, color: string) {
    g.beginPath()
    g.arc(x, y, r, 0, 2 * Math.PI)
    g.fillStyle = color
    g.fill()
  }
  paint('M-23 160 Q-21 195 -55 200 Q0 233 55 200 Q21 195 23 160Z', skin, 3.8)
  paint('M-21 166 L21 166 Q21 177 24 182 L0 194 L-21 183Z', wash)
  paint(
    'M0 45 C49 45 62 78 54 120 Q70 106 54 145 L44 150 Q32 170 0 181 Q-32 170 -44 150 L-54 145 Q-70 106 -54 120 C-62 78 -49 45 0 45Z',
    skin,
    4.3,
  )
  paint('M-54 120 L-44 150 M54 120 L44 150', '', 3.4)
  paint(
    'M-45 75 Q-54 95 -46 120 L-37 149 Q-28 164 0 178 Q-30 168 -42 149 L-52 119 Q-57 96 -45 75Z',
    wash,
  )
  if (style?.freckles) {
    for (const [x, y, radius] of freckles) dot(x, y, radius, '#ac674ad2')
  }
  paint('M0 120 L-5 133 L2 135', '', 2.3)
  const level = (key: keyof EmotionMix) => (typeof intensity === 'string' ? intensity : intensity[key])
  const part = (key: keyof EmotionMix) => (slot === 'neutral' ? neutral : faces[slot][level(key)])
  const { brow, furrow } = part('brows')
  const shape = style?.eyes && style.eyes !== 'classic' ? eyeShapes[style.eyes] : undefined
  const { eye, iris, crease }: Pick<Features, 'eye' | 'iris' | 'crease'> = !shape
    ? part('eyes')
    : slot === 'neutral'
      ? shape.neutral
      : shape[slot][level('eyes')]
  const { mouth, fill, teeth, tongue, detail } = part('mouth')
  // При широко открытых глазах оставляем просвет под менее поднятыми бровями.
  let lift = 0
  if (level('eyes') === 'high') {
    if (slot === 'fear') lift = { low: 8, normal: 5, high: 0 }[level('brows')]
    if (slot === 'surprise' && level('brows') === 'low') lift = 2
  }
  // Один проход по складкам сохраняет сглаживание готовых эскизов.
  const folds = [lift ? undefined : furrow, crease].filter(Boolean).join(' ')
  for (const direction of [-1, 1]) {
    g.save()
    g.scale(direction, 1)
    g.save()
    g.translate(0, -lift)
    paint(brow, '', 4.3)
    if (lift && furrow) paint(furrow, '', 1.8)
    g.restore()
    if (folds) paint(folds, '', 1.8)
    if (iris) {
      paint(eye, '#fff', 2.5)
      g.clip(new Path2D(eye))
      dot(...iris, ink)
      dot(iris[0] - direction * 1.7, iris[1] - 1.5, 1.5, '#fff')
    } else paint(eye, '', 4)
    g.restore()
  }
  paint(mouth, fill ?? '', 3.2)
  if (teeth) paint(teeth, '#fff')
  if (tongue) paint(tongue, '#d9918c')
  if (detail) paint(detail, '', 1.8)
  return canvas
}

export function emotionSketch(
  slot: Expression,
  intensity: EmotionIntensity | EmotionMix = 'normal',
  style?: PortraitStyle,
): Promise<ImageRef> {
  return raster(emotionPreview(slot, intensity, sketchWidth, style))
}
