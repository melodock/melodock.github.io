import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { X } from 'lucide-react'
export function IconButton({
  label,
  children,
  active,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string
  active?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className={'icon-btn ' + (active ? 'active ' : '') + (className ?? '')}
      {...props}
      title={label}
      aria-label={label}
      aria-pressed={active}
    >
      {children}
    </button>
  )
}
export function Dialog({
  title,
  close,
  children,
  className,
}: {
  title: string
  close: () => void
  children: ReactNode
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={className}
      onCancel={(event) => {
        // A file picker inside the dialog can also emit a bubbling cancel event.
        if (event.target === event.currentTarget) close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
      aria-label={title}
    >
      <div className="dialog-title">
        <h2>{title}</h2>
        <IconButton label="Close dialog" onClick={close}>
          <X />
        </IconButton>
      </div>
      {children}
    </dialog>
  )
}
export function Field({
  label,
  value,
  onCommit,
  min,
  max,
  step = 'any',
  disabled = false,
}: {
  label: string
  value: number
  onCommit: (v: number) => void
  min?: number
  max?: number
  step?: string
  disabled?: boolean
}) {
  return (
    <label className="field">
      {label}
      <input
        type="number"
        disabled={disabled}
        aria-label={label}
        min={min}
        max={max}
        step={step}
        key={value}
        defaultValue={Number(value.toFixed(4))}
        onBlur={(e) => {
          const input = e.currentTarget
          if (input.value && input.validity.valid && Number.isFinite(input.valueAsNumber)) {
            if (Math.abs(input.valueAsNumber - value) > 0.00005) onCommit(input.valueAsNumber)
          } else input.value = String(value)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
    </label>
  )
}
