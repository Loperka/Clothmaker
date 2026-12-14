// Original line drawings. Coordinates are local to the figure's centreline.
import { create, ctx, content, copy, raster, fit, fingerprint, type Canvas } from './images'
import { directions, layout, anchors, union } from './geometry'
import { compatible, konturFit } from './fit'
import type { BaseFile, LibraryFile, Part, Slot, Item, ImageRef } from './models'
const black = '#191b28',
  shade = '#1e204139',
  glint = '#ffffff68'
class Ink {
  c: Canvas[]
  g: CanvasRenderingContext2D[]
  constructor(w: number, h: number, n: number, x: number) {
    this.c = Array.from({ length: n + 1 }, () => create(w, h))
    this.g = this.c.map((c) => {
      const g = ctx(c)
      g.lineJoin = g.lineCap = 'round'
      g.translate(x, 0)
      return g
    })
  }
  flip() {
    this.g.forEach((g) => g.scale(-1, 1))
  }
  both(fn: () => void) {
    fn()
    this.flip()
    fn()
    this.flip()
  }
  draw(d: string, zone = 1, width = 4) {
    const path = new Path2D(d),
      g = this.g[0]
    g.globalCompositeOperation = 'destination-out'
    g.fill(path)
    g.globalCompositeOperation = 'source-over'
    this.g.forEach((v, i) => {
      if (!i) return
      v.globalCompositeOperation = i === zone ? 'source-over' : 'destination-out'
      v.fillStyle = '#fff'
      v.fill(path)
      v.globalCompositeOperation = 'source-over'
    })
    if (width) this.line(d, width)
  }
  line(d: string, w = 2.8, color = black) {
    const g = this.g[0]
    g.lineWidth = w
    g.strokeStyle = color
    g.stroke(new Path2D(d))
  }
  wash(d: string, color = shade) {
    const g = this.g[0]
    g.fillStyle = color
    g.fill(new Path2D(d))
  }
  composite(colors: string[]) {
    const [ink, ...masks] = this.c
    const out = create(ink.width, ink.height)
    masks.forEach((m, i) => {
      const c = create(m.width, m.height)
      const g = ctx(c)
      g.drawImage(m, 0, 0)
      g.globalCompositeOperation = 'source-in'
      g.fillStyle = colors[i]
      g.fillRect(0, 0, c.width, c.height)
      ctx(out).drawImage(c, 0, 0)
    })
    ctx(out).drawImage(ink, 0, 0)
    return out
  }
}
type RearThumb = 'tucked' | 'rounded'

// The original tucked contour remains the default. Redraw both ink and
// mask only below the wrist so rasterisation of the rest of the pose is stable.
function rearHand(b: Ink, thumb: RearThumb) {
  for (const g of b.g) {
    g.save()
    g.beginPath()
    g.rect(128, 453, 70, 94)
    g.clip()
    g.clearRect(128, 453, 70, 94)
  }
  b.draw(
    'M97 372 C100 409 134 427 148 463 C154 476 151 486 155 494 Q156 507 146 526 C142 536 150 540 157 525 L153 536 C151 547 160 547 164 534 C164 545 173 545 177 527 C180 537 186 529 188 515 L191 506 Q192 493 181 465 L180 455 L132 345Z',
    1,
    4.2,
  )
  if (thumb === 'rounded') {
    // A small part of the far thumb shows beside the index finger. Erase
    // the covered edge with an opaque fill; the previous wash is translucent.
    const edge = 'M150.6 471 C152 480 143 487 143 495 C143 502 149 504 155 498'
    b.g[0].fillStyle = black
    b.draw(edge + ' L160 492 L160 471Z', 1, 0)
    b.line(edge, 4.2)
    b.line('M155 498 Q156 493 154 486', 3.1)
  }
  b.g.forEach((g) => g.restore())
  // Follow the arc of the fingers, with the short pinky at the outer edge.
  b.line('M157 525 Q164 510 164 502 M164 534 Q174 514 173 500 M177 527 Q183 512 182 498', 3.5)
  b.wash('M154 482 Q158 488 164 494 L163 507 L158 517 L156 517 L159 498Z')
}
function rearDetails(b: Ink, thumb: RearThumb) {
  // Remove just the point of the chin inside the neck; keep the outer contour.
  b.g[0].clearRect(-21, 164, 42, 20)
  b.line('M-22 170 C-10 163 10 163 22 170', 3.8)
  b.wash('M-41 142 C-28 160 28 160 41 142 Q34 156 21 170 Q0 159 -21 170 Q-34 156 -41 142Z')
  b.line('M0 217 Q-2 246 0 278 M0 396 L0 427', 2.4)
  b.both(() => {
    // Tendons at the nape, the trapezius and the edge of the shoulder blade.
    b.line('M12 181 C12 203 32 213 54 220', 2.8)
    b.line('M54 238 Q35 244 27 255 Q24 274 34 300 Q42 296 48 285', 2.8)
    b.wash('M54 238 Q29 252 34 274 L34 300 Q24 274 27 255 Q35 244 54 238Z')
    rearHand(b, thumb)
    b.line('M107 358 L118 366 Q124 362 124 354 M160 473 Q164 480 164 488', 2.6)
    // Sacral dimples and the crease behind the knee.
    b.line('M9 452 Q17 446 27 444 M52 729 Q69 739 85 723 M62 739 Q68 750 67 767', 2.6)
    // The foreshortened forefoot sits behind the heel.
    b.line('M80 947 Q88 967 82 985 M98 950 Q93 970 100 987 C109 1010 105 1024 93 1026', 3)
    b.wash('M101 987 Q110 1014 100 1025 Q119 1023 121 1015Z')
  })
}
function figure(b: Ink, side: boolean, back: boolean, thumb: RearThumb) {
  if (side) {
    b.draw(
      'M-29 147 Q-23 181 -39 204 C-56 227 -40 301 -50 350 Q-58 394 -66 435 C-90 482 -72 606 -60 708 C-105 807 -102 870 -85 968 Q-106 1018 -85 1026 L-36 1025 Q-16 1014 -3 1023 Q77 1045 80 1023 Q83 1015 56 1006 L-27 961 Q-28 858 20 733 C56 644 98 483 70 401 Q52 341 62 302 C70 278 38 242 21 207 Q11 177 25 163Z',
    )
    b.line(
      'M-29 964 Q-2 972 49 996 Q113 1004 108 988 Q107 982 86 979 L15 944 Q7 855 38 724 Q101 506 77 470',
      3.8,
    )
    // The far leg is filled separately below the silhouette.
    b.draw(
      'M-28 150 C-106 83 -18 2 45 63 L65 91 L60 123 Q54 133 63 146 L39 176 Q26 178 9 170 L-7 162',
      1,
      0,
    )
    b.line(
      'M-16 159 Q-91 110 -44 60 Q-1 20 45 63 L65 91 L60 123 Q54 133 63 146 L39 176 Q26 178 9 170',
      4.1,
    )
    b.draw(
      'M-53 258 C-69 202 -27 183 -11 222 Q-1 245 -9 266 L-2 349 C23 393 7 430 35 463 Q51 474 65 496 Q66 507 58 505 L48 493 L62 528 Q62 539 55 533 L42 509 L55 538 Q56 548 46 542 L31 515 L42 538 Q40 546 31 538 L19 516 Q28 540 18 530 L-6 489 L-7 468 Q-43 416 -47 361Z',
      1,
      3.8,
    )
  } else {
    const half =
      'C22 529 17 699 43 726 C49 777 64 895 73 956 Q66 974 76 991 L72 1012 Q72 1032 97 1030 L121 1028 Q140 1024 126 1008 L105 981 Q115 787 95 738 Q87 710 98 676 C129 503 63 461 54 342 L61 297 L97 372 C100 409 134 427 148 463 Q132 481 133 496 Q135 507 145 499 L155 488 L145 522 Q141 540 153 526 L161 511 L152 536 Q151 547 160 540 L169 517 L162 539 Q164 550 171 540 L179 516 L175 533 Q179 541 184 529 L189 499 L180 455 L132 345 Q110 283 98 239 Q88 208 59 213 Q23 213 23 169'
    const start = 'M0 534 '
    b.both(() => {
      b.draw(start + half + ' L0 158Z', 1, 0)
      b.line(start + half, 4.2)
    })
    b.both(() => {
      b.draw('M0 45 C49 45 62 78 54 120 Q70 106 54 145 L44 150 Q32 170 0 181Z', 1, 0)
      b.line('M0 45 C49 45 62 78 54 120 Q70 106 54 145 L44 150 Q32 170 0 181 M54 120 L44 150', 4.3)
      const wrist = back ? '' : ' M149 464 L159 456'
      b.line('M54 343 Q64 278 63 250' + wrist, 3)
      if (!back) b.line('M0 534 L40 507', 2.7)
    })
    if (back) rearDetails(b, thumb)
  }
}
function garment(b: Ink, style: string, s: boolean, back: boolean) {
  const { both, draw, line, wash } = Object.fromEntries(
    ['both', 'draw', 'line', 'wash'].map((k) => [k, (b as any)[k].bind(b)]),
  ) as any
  if (style === 'cap') {
    draw(
      s
        ? 'M-69 98 C-66 28 49 11 67 92 L114 111 Q111 121 51 115 L-69 111Z'
        : 'M-61 109 Q-63 40 0 39 Q63 40 61 109 Q0 93 -61 109Z',
    )
    wash(s ? 'M-67 97 Q-60 53 -27 48 L-45 89 L35 94Z' : 'M-59 98 Q-53 54 -25 48 L-39 97Z')
    if (s) line('M-68 100 L67 92 M2 40 Q23 54 22 93 M67 92 L51 115')
    else if (back) {
      draw('M-22 101 Q-19 73 0 73 Q19 73 22 101Z', 2)
      line('M-58 95 Q-52 48 0 39 L0 73', 2)
    } else {
      draw('M-60 95 Q0 75 60 95 L75 125 Q0 105 -75 125Z')
      line('M-25 87 Q-30 51 -1 39 Q27 49 25 88 M-65 116 Q0 99 65 116', 2)
    }
    if (!back) draw(s ? 'M40 65L52 76L42 84L32 75Z' : 'M0 55L11 66L0 77L-11 66Z', 2, 2)
  } else if (style === 'hat') {
    draw(
      s
        ? 'M-72 118 Q-84 72 -59 47 Q-30 27 -19 40 Q26 12 53 53 Q72 85 61 107Z'
        : 'M-64 110 Q-76 55 -38 42 Q-25 23 5 35 Q59 23 63 107Z',
    )
    draw(s ? 'M-77 96 L65 76 L70 107 L-72 130Z' : 'M-67 90 Q0 76 67 90 L69 120 Q0 107 -69 120Z')
    for (let i = -54; i < 55; i += 10) line('M' + i + ' ' + (s ? 92 - i * 0.13 : 90) + 'l1 21', 2, shade)
    draw('M28 87L53 88L53 109L28 108Z', 2, 2)
  } else if (style === 'scarf') {
    if (!s) draw('M-45 199 Q-88 219 -70 305 L-92 399 L-50 406 Q-24 323 -17 204Z')
    else draw('M-58 205 Q-94 221 -69 328 L-88 413 L-62 419 L-29 211Z')
    draw(
      s
        ? 'M-62 177 L50 175 Q75 207 55 242 L-65 224 Q-85 212 -62 177Z'
        : 'M-60 181 Q0 195 60 181 Q91 218 51 239 L-36 249 Q-90 225 -60 181Z',
    )
    line('M-57 195 Q-4 222 49 193 M-47 236 L46 209')
    wash('M-62 198 Q-41 239 4 238 L54 213 L-43 220Z')
  } else if (style === 'bag') {
    if (s) {
      draw('M-44 245 Q-74 210 -103 251 L-128 440 Q-130 476 -56 469 L-41 370Z')
      draw('M-102 313 L-71 317 L-77 424 L-119 418Z', 2)
      line('M-112 346 L-73 348 M-41 239 Q43 200 11 359 L-43 391', 12)
      line('M-41 239 Q43 200 11 359 L-43 391', 6, '#697995')
    } else if (back) {
      draw('M-90 413L-72 248 Q0 191 72 248 L90 413 Q92 471 0 468 Q-92 471 -90 413Z')
      draw('M-70 335 Q0 320 70 335 L70 437 Q0 453 -70 437Z', 2)
      line('M-67 364 Q0 353 67 364 M-58 288 Q0 245 58 288', 5)
      draw('M-17 280H17V312H-17Z', 2)
    } else
      both(() => {
        draw('M45 218 L68 207 Q97 222 75 290 L51 383 L34 371 Q65 272 45 218Z')
        draw('M49 288L74 294L68 315L45 309Z', 2, 2)
      })
  } else if (style === 'sneakers' || style === 'boots') {
    if (s) {
      if (style === 'boots') {
        draw('M-104 833 L16 831 L-8 973 L-98 973Z')
        line('M-95 861 L12 855 M-97 895 L9 886', 6)
      }
      draw(
        'M-97 949 Q-42 968 -14 941 L15 949 Q49 982 100 980 Q126 989 122 1015 L87 1043 L-103 1043 Q-111 1001 -97 949Z',
      )
      draw('M-104 1009 Q-20 1029 122 1001 L122 1021 L88 1044 L-103 1044Z', 2)
      draw('M-75 976 L-16 1004 L41 981 L4 976 L-18 983 L-53 968Z', 2, 2)
      line(
        'M-86 958 L-84 1012 M49 987 Q88 990 96 980 M-14 943 L-36 959 M-2 955 L-22 968 M10 961 L-8 973',
        3,
      )
    } else
      both(() => {
        if (style === 'boots') {
          draw('M41 834 L121 829 L119 979 L65 975Z')
          line('M50 855 L120 849 M55 883 L116 877', 6)
        }
        draw(
          'M59 943 Q83 951 114 941 L124 978 Q131 995 146 1007 Q156 1034 131 1039 L82 1043 Q54 1043 55 1017Z',
        )
        draw('M55 1011 Q89 1026 148 1010 L149 1031 Q144 1042 96 1043 Q52 1046 55 1032Z', 2)
        if (back) draw('M70 962 L110 958 L121 1004 L70 1009Z', 2)
        else {
          line('M78 960 L102 958 M76 974 L109 970 M76 986 L114 982 M62 1005 Q95 983 136 1004', 3.5)
          draw('M65 963 L70 988 L62 996Z', 2, 2)
        }
      })
  } else if (style === 'skirt') {
    draw(
      s
        ? 'M-68 383 L65 378 L131 631 Q-23 661 -142 615Z'
        : 'M-75 382 Q0 393 75 382 L173 628 Q0 664 -173 628Z',
    )
    for (let i = -2; i <= 2; i++) {
      let x = i * (s ? 21 : 25)
      wash('M' + x + ' 406L' + x * 2.7 + ' 631l20 2Z')
      line('M' + x + ' 406L' + x * 2.7 + ' 630', 2.5)
    }
    draw('M-73 377 Q0 388 73 377 L78 412 Q0 426 -78 412Z', 2)
    line(s ? 'M-138 602 Q0 637 127 617' : 'M-166 615 Q0 647 166 615', 5)
  } else if (style === 'pants' || style === 'jeans' || style === 'shorts') {
    const short = style === 'shorts',
      denim = style === 'jeans'
    if (s) {
      draw(
        short
          ? 'M-65 383 L66 379 L109 595 L-94 605Z'
          : 'M-64 383 L63 379 Q105 457 82 569 L65 684 L76 697 L54 736 Q3 821 43 939 L25 958 L-93 966 L-112 940 Q-119 779 -83 721 L-97 699 L-88 667 Q-115 466 -64 383Z',
      )
      if (!short) {
        wash('M-73 712 L39 695 L5 735 L-48 754 L-33 911 L-92 952 L-111 927 L-103 834Z')
        line(
          'M-58 429 Q-55 636 -48 707 Q-91 842 -68 944 M-95 691 L-38 718 L46 678 M-107 905 L-18 940 L29 922',
          3,
        )
      }
      if (!denim) {
        draw('M-62 490 L30 485 L32 574 L-62 581Z', 2, 3)
        draw('M-64 488 L32 483 L33 514 L-64 520Z')
        line('M-48 515L-47 567 M16 512L16 564', 2)
      }
      line('M-67 409 L66 405 M-9 408 Q1 445 80 447')
    } else {
      both(() => {
        draw(
          short
            ? 'M0 382 L72 377 Q114 435 127 592 L18 609 L0 530Z'
            : 'M0 383 L73 377 C114 461 123 578 114 664 L132 695 L121 722 L136 878 L128 907 L142 932 L116 963 L50 964 L25 939 L31 914 L13 840 L17 730 L5 681 L0 567Z',
          1,
          0,
        )
        line(
          short
            ? 'M0 382 L72 377 Q114 435 127 592 L18 609 L0 530'
            : 'M0 383 L73 377 C114 461 123 578 114 664 L132 695 L121 722 L136 878 L128 907 L142 932 L116 963 L50 964 L25 939 L31 914 L13 840 L17 730 L5 681 L0 567',
          4.2,
        )
        if (!short) {
          wash(
            'M0 475 L27 566 L42 704 L86 691 L36 724 L56 900 L112 934 L56 956 L31 939 L39 908 L14 829 L19 723Z',
          )
          line(
            'M98 470 L96 688 L119 912 M20 702 L67 709 L106 682 M117 715 L81 721 M33 904 L89 934 L128 907 M35 943 L61 932 M58 948 L118 946',
            2.7,
          )
          if (!denim) {
            draw('M59 536 L121 519 L128 635 L66 645Z', 2, 3.2)
            draw('M58 535 L121 517 L126 556 L61 572Z')
            line('M75 570 L79 629 M111 564 L114 621 M82 545 L109 538', 2)
          }
        }
        if (back) {
          draw('M19 427 L82 416 L93 480 L54 499 L23 489Z', 2, 2.7)
          line('M25 444L82 433', 2)
        } else line('M48 409 Q52 442 97 459 M4 479 L36 491', 3)
        line('M0 412 L82 404 M30 384L34 410', 4)
      })
      line('M0 382 L0 537 Q0 553 0 567', 3)
      if (!back) draw('M-16 385H16V404H-16Z', 2, 3)
    }
  } else top(b, style, s, back)
}
function top(b: Ink, style: string, s: boolean, back: boolean) {
  const both = b.both.bind(b),
    draw = b.draw.bind(b),
    line = b.line.bind(b),
    wash = b.wash.bind(b)
  const tee = style === 'tee',
    bomber = style === 'jacket',
    coat = style === 'coat',
    hood = style === 'hood'
  if (s) {
    draw(
      tee
        ? 'M-50 205 L-27 192 Q-8 209 18 201 L63 267 L75 440 L-79 445Z'
        : coat
          ? 'M-65 207L-19 186 L31 198 L84 278 L74 375 L119 748 L-130 779 L-87 381Z'
          : 'M-61 205 L-7 177 L40 207 Q85 275 81 320 L90 410 L70 444 L-78 446 L-92 411Z',
    )
    wash('M-65 230 L22 296 L58 423 L-72 438Z')
    if (!tee && !coat) draw('M-80 413Q0 425 79 414L73 448L-76 452Z', 2)
    if (hood || coat)
      draw('M-69 249 Q-145 216 -84 175 Q-54 157 -24 178 L40 198 L29 233 Q-29 210 -69 249Z', 2)
    if (bomber) draw('M-46 187L33 187L45 221L-54 209Z', 2)
    if (coat) {
      line('M-87 682L87 661 M71 375L-81 387', 5)
      draw('M36 451L78 450L82 506L48 511Z', 2)
    }
    if (tee)
      b.g.forEach((g) => {
        g.globalCompositeOperation = 'destination-out'
        g.fill(new Path2D('M-52 296L-7 296L3 348C26 404 11 428 39 466L-13 470Q-46 408 -49 360Z'))
        g.globalCompositeOperation = 'source-over'
      })
    draw(
      tee
        ? 'M-69 258 Q-65 190 -21 214 Q11 220 9 310 L-73 322Z'
        : 'M-71 245 Q-54 170 -4 230 Q11 246 6 346 L20 361 L19 384 L40 449 L-8 474 L-55 400 L-70 367 L-65 349 L-80 322Z',
    )
    if (!tee) {
      wash('M-59 251 L-42 334 L-10 355 L-41 366 L12 455 L-9 464 L-56 392 L-69 365 L-58 335Z')
      draw('M-15 459 L36 435 L46 465 L0 488Z', 2)
      line('M-58 344L-20 369L8 350 M-42 380L-12 375 M-5 418L16 416 M54 254L66 324', 3)
      if (bomber) draw('M-66 266L-14 257L-11 317L-58 325Z', 2, 3)
    } else line('M-72 311L6 300 M15 427L67 426', 2)
  } else {
    both(() => {
      const torso = tee
        ? 'M0 197 L29 191 L78 208 L109 222 L153 319 L88 344 L80 311 L89 445 L0 450'
        : coat
          ? 'M0 212 L31 186 L94 211 L127 305 L153 355 L145 369 L204 444 L150 481 L95 388 L81 338 L93 399 L145 738 L0 767'
          : 'M0 203 L29 190 L90 210 Q125 231 130 315 L146 341 L140 359 L164 380 L163 400 L199 439 L146 477 L103 423 L82 357 L83 394 L96 408 L78 438 L0 441'
      draw(torso + 'Z', 1, 0)
      line(torso, 4.4)
      if (tee) {
        line('M146 306 L84 331 M0 438L86 434 M80 312L71 256', 2.4)
        wash('M71 266L84 339L80 424L62 440L42 421L68 423L49 385L73 396Z')
      } else {
        wash(
          'M86 257 L104 341 L132 378 L125 391 L168 453 L152 470 L114 431 L84 350 L84 396 L55 425 L63 388 L44 393 L72 352Z',
        )
        draw('M143 465 L188 431 L203 457 L158 489Z', 2)
        line(
          'M111 375 L132 385 M95 362 L119 354 L137 325 M76 315L93 259 M134 421L157 424 M79 369L55 385',
          3,
        )
        if (bomber) {
          draw('M86 256 L120 255 L135 321 L93 319Z', 2, 3)
          line('M94 269L121 268 M96 278L123 277', 2, glint)
        }
        if (!coat) {
          draw('M0 413 L82 407 L80 447 L0 451Z', 2, 0)
          line('M0 413 L82 407 L80 447 L0 451', 3.3)
          for (let i = 8; i < 76; i += 8) line('M' + i + ' 416v24', 1.8, shade)
        } else {
          wash('M75 423L130 734L86 743Z')
          line('M0 749L131 724 M76 401 L0 406', 3)
          draw('M26 466 L86 453 L102 547 L34 562Z', 2, 3)
          line('M28 492L89 480')
        }
        if (!back) {
          if (bomber) {
            draw('M17 267H74V321H17Z', 1, 3.2)
            draw('M14 267H75V283H14Z', 2, 2.4)
            line('M59 342L28 394', 7)
            line('M60 342L28 394', 2, glint)
          }
          if (hood) line('M0 337 L32 337 Q42 375 73 380 L73 407 L0 407', 3)
        }
      }
    })
    if (tee) {
      draw(
        back
          ? 'M-38 196Q0 207 38 196L29 189Q0 198 -29 189Z'
          : 'M-38 196 Q0 255 38 196 L29 189 Q0 232 -29 189Z',
        2,
        2.8,
      )
      if (!back) {
        draw('M-59 266L-44 245L-27 264L-45 282Z', 2, 1.8)
        line('M-45 253 L-36 264 L-44 272', 2, glint)
      }
    } else {
      if (bomber) {
        draw('M-50 206L-42 175 Q0 188 42 175L51 206 Q0 244 -50 206Z', 2)
        if (back) {
          line('M-82 266L0 279L82 266', 4)
          draw('M-48 303L-15 290L5 314L21 289L53 303L0 353Z', 2, 2)
          line('M-21 313L0 334L22 310', 4, glint)
        }
      }
      if (!back && (bomber || coat)) {
        line('M0 205 V' + (coat ? '765' : '449'), 9)
        line('M0 213 V' + (coat ? '759' : '444'), 2, '#ced4dd')
        draw('M-5 229H5V254H-5Z', 1, 2)
        if (bomber) draw('M-63 249H-24V259H-63Z', 2, 2)
      }
      if (hood || coat) {
        draw(
          back
            ? 'M-87 228 Q-99 154 -38 168 Q0 174 38 168 Q99 154 87 228 L0 309Z'
            : 'M-57 172 Q-14 185 0 202 Q14 185 57 172 Q108 192 82 245 Q39 224 0 268 Q-39 224 -82 245 Q-108 192 -57 172Z',
          2,
        )
        if (!back) {
          line('M-71 186L0 253L71 186 M-22 236L-28 307 M22 236L34 289', 4)
          line('M-26 259L-30 303 M24 250 L32 289', 2, 'white')
        } else line('M-73 227L0 258 L73 227', 2)
      }
    }
  }
}
const guid = (i: number) => 'cd12846a-b814-44d0-81d1-' + String(i).padStart(12, '0')
const garments: [string, string, Slot, string, string, string][] = [
  ['jacket', 'Бомбер «Спектр»', 'torso', '#FA713C', '#303347', 'Стритвир'],
  ['pants', 'Брюки карго', 'legs', '#444C62', '#5C6680', 'Стритвир'],
  ['sneakers', 'Кеды «Токио»', 'feet', '#F6F5E9', '#8893A9', 'Базовые'],
  ['cap', 'Бейсболка', 'head', '#34384C', '#F87B43', 'Аксессуары'],
  ['hood', 'Худи оверсайз', 'torso', '#A49BDC', '#8778BB', 'Оверсайз'],
  ['tee', 'Футболка «Форма»', 'torso', '#F2EFDF', '#40543B', 'Базовые'],
  ['jeans', 'Прямые джинсы', 'legs', '#6282A2', '#8EA9BE', 'Базовые'],
  ['bag', 'Рюкзак «Север»', 'back', '#889B75', '#657764', 'Аксессуары'],
  ['coat', 'Длинная парка', 'torso', '#939F72', '#485950', 'Оверсайз'],
  ['skirt', 'Юбка плиссе', 'legs', '#A44150', '#402F43', 'Базовые'],
  ['boots', 'Высокие ботинки', 'feet', '#9F7462', '#3B3036', 'Стритвир'],
  ['hat', 'Шапка бини', 'head', '#E8AB41', '#F3E8D0', 'Аксессуары'],
  ['shorts', 'Шорты', 'legs', '#B6AE92', '#938871', 'Базовые'],
  ['scarf', 'Шарф', 'neck', '#E65E5D', '#FCE7D9', 'Аксессуары'],
]
export async function makeDemo(rearThumb: RearThumb = 'tucked') {
  const hands = create(1920, 1080),
    views = layout(1920, 1080),
    baseInk = [create(1920, 1080), create(1920, 1080)]
  for (const v of directions) {
    const r = views[v].rect,
      side = r.width === 400
    const b = new Ink(r.width, 1080, 1, r.width / 2)
    if (v === 'left') b.flip()
    if (side)
      b.draw(
        'M-29 964 Q-2 972 49 996 Q113 1004 108 988 Q107 982 86 979 L15 944 Q7 855 38 724 Q101 506 77 470 L10 463Z',
      )
    figure(b, side, v === 'back', rearThumb)
    if (side) {
      const g = ctx(hands)
      g.save()
      g.translate(r.x + r.width / 2, 0)
      if (v === 'left') g.scale(-1, 1)
      g.fillStyle = '#fff'
      g.beginPath()
      g.moveTo(-12, 486)
      g.lineTo(41, 461)
      g.lineTo(89, 482)
      g.lineTo(76, 561)
      g.lineTo(-14, 561)
      g.clip()
      const h = new Path2D(
        'M35 463 Q51 474 65 496 Q66 507 58 505 L48 493 L62 528 Q62 539 55 533 L42 509 L55 538 Q56 548 46 542 L31 515 L42 538 Q40 546 31 538 L19 516 Q28 540 18 530 L-6 489 L-7 468-7 445Z',
      )
      g.fill(h)
      g.lineJoin = 'round'
      g.strokeStyle = '#fff'
      g.lineWidth = 3.8
      g.stroke(h)
      g.restore()
    }
    baseInk.forEach((c, i) => ctx(c).drawImage(b.c[i], r.x, 0))
  }
  const base: BaseFile = {
    kind: 'base',
    formatVersion: '2.0',
    name: 'Форма 01',
    baseId: guid(1),
    layoutHash: '',
    version: rearThumb === 'rounded' ? '1.0.4' : '1.0.3',
    canvas: { width: 1920, height: 1080 },
    views,
    line: await raster(baseInk[0]),
    bodyMask: await raster(baseInk[1]),
    handMask: await raster(hands),
    bodyColor: '#F7F1E9',
  }
  base.layoutHash = await fingerprint(base)
  const items: Item[] = [],
    cover = create(600, 600)
  ctx(cover).fillStyle = '#292A38'
  ctx(cover).fillRect(0, 0, 600, 600)
  for (const [i, [style, name, slot, primary, second, tag]] of garments.entries()) {
    const zones = [
      { id: guid(100 + i * 2), name: 'Ткань', defaultColor: primary },
      { id: guid(101 + i * 2), name: 'Детали', defaultColor: second },
    ]
    const itemViews: Item['views'] = {}
    let thumb: ImageRef | undefined
    for (const v of directions) {
      const { rect: r, anchors: a } = views[v],
        side = r.width === 400
      const b = new Ink(r.width, 1080, 2, r.width / 2)
      if (v === 'left') b.flip()
      garment(b, style, side, v === 'back')
      const rect = union(b.c.map((c) => content(c)).filter((r) => !!r))
      const [line, ...masks] = await Promise.all(b.c.map((c) => raster(copy(c, rect))))
      const order = { torso: 50, feet: 20, head: 65, legs: 30, neck: 80, back: 85, arms: 56, hands: 58 }[
        slot
      ]
      const part: Part = {
        id: guid(1000 + i * 10 + directions.indexOf(v)),
        rect,
        name,
        order,
        plane: 'ahead',
        art: { mode: 'ink', line, fills: masks.map((mask, i) => ({ zoneId: zones[i].id, mask })) },
      }
      itemViews[v] = { pivot: a[anchors[slot]], parts: [part] }
      if (
        v === (style === 'bag' ? 'back' : style === 'sneakers' || style === 'boots' ? 'right' : 'front')
      ) {
        const c = b.composite([primary, second]),
          img = copy(c, rect),
          t = create(290, 270)
        fit(t, img, 6, 6, 278, 258)
        thumb = await raster(t, true)
        if (i < 4) fit(cover, img, 300 * (i % 2) + 28, 300 * Math.floor(i / 2) + 28, 244, 244)
      }
    }
    items.push({
      id: guid(20 + i),
      slot,
      name,
      thumb: thumb!,
      tags: [tag],
      zones,
      photos: [],
      views: itemViews,
    })
  }
  const lib: LibraryFile = {
    name: 'Контур • 01',
    version: '1.0.0',
    formatVersion: '2.0',
    kind: 'library',
    author: { name: 'Clothmaker' },
    items,
    baseId: base.baseId,
    // Kontur itself has not changed; preserve its original fitting key.
    layoutHash: compatible(konturFit, base) ? konturFit.layoutHash : base.layoutHash,
    preview: await raster(cover, true),
    packId: guid(2),
  }
  return { base, lib }
}
