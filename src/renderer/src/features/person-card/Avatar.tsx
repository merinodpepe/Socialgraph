import { initials } from '@domain/encoding'
import { cn } from '@renderer/lib/cn'
import { photoUrl } from '@shared/ipc'
import type { Person } from '@shared/schema'
import { Camera } from 'lucide-react'
import { type DragEvent, useState } from 'react'

interface AvatarProps {
  person: Person
  color: string
  size?: 'sm' | 'lg'
  /** Si se pasa, el avatar se puede pulsar o recibir una imagen arrastrada. */
  onPick?: () => void
  onDropImage?: (bytes: Uint8Array) => void
}

export function Avatar({ person, color, size = 'sm', onPick, onDropImage }: AvatarProps) {
  const [over, setOver] = useState(false)
  const box = size === 'lg' ? 'size-20 text-2xl' : 'size-9 text-sm'
  const content = person.photoPath ? (
    <img
      src={photoUrl(person.photoPath)}
      alt=""
      className="size-full rounded-full object-cover"
      draggable={false}
    />
  ) : (
    initials(person.name)
  )
  if (!onPick) {
    return (
      <span
        className={cn('flex shrink-0 items-center justify-center rounded-full font-semibold text-white', box)}
        style={{ background: color }}
        aria-hidden
      >
        {content}
      </span>
    )
  }
  const onDrop = async (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    const file = e.dataTransfer.files[0]
    if (file && onDropImage) onDropImage(new Uint8Array(await file.arrayBuffer()))
  }
  return (
    <button
      type="button"
      onClick={onPick}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      aria-label={person.photoPath ? 'Cambiar foto' : 'Añadir foto'}
      title="Clic o arrastra una imagen aquí"
      className={cn(
        'group relative flex shrink-0 items-center justify-center rounded-full font-semibold text-white',
        box,
        over && 'ring-4 ring-accent',
      )}
      style={{ background: color }}
    >
      {content}
      <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 opacity-0 transition group-hover:opacity-100">
        <Camera className="size-5" />
      </span>
    </button>
  )
}
