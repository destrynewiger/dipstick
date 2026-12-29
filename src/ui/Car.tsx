import type { Outlook } from '../lib/forecast'
import { level } from './scale'

const W = 460
const H = 800

interface Props {
  outlooks: Outlook[]
  month: number
  selected?: string
  onSelect: (id: string) => void
}

/** Top view, nose up. The engine bay is drawn larger than life so its parts fit. */
export function Car({ outlooks, month, selected, onSelect }: Props) {
  return (
    <div className="car">
      <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        <g className="wheel">
          <rect x="26" y="112" width="34" height="96" rx="10" />
          <rect x="400" y="112" width="34" height="96" rx="10" />
          <rect x="26" y="592" width="34" height="96" rx="10" />
          <rect x="400" y="592" width="34" height="96" rx="10" />
        </g>
        <path className="body" d="M120 22 Q230 2 340 22 Q398 36 406 108 L412 330 Q416 470 410 620 L404 712 Q396 770 336 782 Q230 796 124 782 Q64 770 56 712 L50 620 Q44 470 48 330 L54 108 Q62 36 120 22Z" />
        <path className="line" d="M74 346 Q230 306 386 346 L356 410 Q230 384 104 410Z" />
        <path className="line" d="M104 410 L104 560 M356 410 L356 560 M104 560 Q230 580 356 560 L380 622 Q230 650 80 622Z" />
        <path className="line" d="M50 470 L104 476 M410 470 L356 476 M78 60 Q90 190 74 346 M382 60 Q370 190 386 346" />
        <rect className="block" x="150" y="84" width="165" height="204" rx="12" />
        <text x="230" y="478">
          Front is up.
        </text>
        <text x="230" y="502">
          Engine bay enlarged.
        </text>
      </svg>
      {outlooks.map((o, i) => {
        if (!o.job.pos) return null
        const [along, across] = o.job.pos
        return (
          <button
            key={o.job.id}
            type="button"
            className={`pin ${o.reported ? 'broken' : `l${level(o.curve[month])}`}`}
            style={{ left: `${(across / W) * 100}%`, top: `${((along * 0.8) / H) * 100}%` }}
            aria-pressed={selected === o.job.id}
            aria-label={`${i + 1}, ${o.job.name}`}
            title={o.job.name}
            onClick={() => onSelect(o.job.id)}
          >
            {i + 1}
          </button>
        )
      })}
    </div>
  )
}
