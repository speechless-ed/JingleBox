import { ArrowLeft } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { PageShell } from '../components/PageShell'
import { Button } from '../components/ui/Button'
import { GlassCard } from '../components/ui/GlassCard'
import { Input } from '../components/ui/Input'
import { CODE_LENGTH, createRoom, joinRoom, NAME_LENGTH, normalizeCode, toRoomError, type RoomError } from '../lib/rooms'

type RoomFormPageProps = {
  mode: 'create' | 'join'
  initialCode?: string
  onBack: () => void
  onEntered: (roomId: string) => void
}

export function RoomFormPage({ mode, initialCode = '', onBack, onEntered }: RoomFormPageProps) {
  const [code, setCode] = useState(initialCode)
  const [name, setName] = useState('')
  const [error, setError] = useState<RoomError | null>(null)
  const [busy, setBusy] = useState(false)

  const joining = mode === 'join'
  const ready = name.trim().length > 0 && (!joining || code.length === CODE_LENGTH)
  const codeError = error && (error.code === 'ROOM_NOT_FOUND' || error.code === 'ROOM_CLOSED' || error.code === 'ROOM_FULL')
  const nameError = error && (error.code === 'NAME_TAKEN' || error.code === 'INVALID_NAME')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    setError(null)
    try {
      onEntered(joining ? await joinRoom(code, name) : await createRoom(name))
    } catch (cause) {
      setError(toRoomError(cause))
      setBusy(false)
    }
  }

  return (
    <PageShell
      action={
        <Button variant="secondary" size="sm" onClick={onBack}>
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back
        </Button>
      }
    >
      <GlassCard>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <h1 className="font-display text-2xl font-bold">{joining ? 'Join a room' : 'Create a room'}</h1>
          <p className="text-sm text-muted">
            {joining ? 'Get the six-character code from your host.' : "You'll be the host and get a code to share."}
          </p>
          {joining && (
            <Input
              label="Room code"
              value={code}
              onChange={(event) => setCode(normalizeCode(event.target.value))}
              error={codeError ? error.message : undefined}
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              className="text-center font-display text-2xl tracking-[0.35em] uppercase"
            />
          )}
          <Input
            label="Your name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            error={nameError ? error.message : undefined}
            maxLength={NAME_LENGTH}
            autoComplete="nickname"
          />
          {error && !codeError && !nameError && (
            <p role="alert" className="text-sm text-accent-soft">
              {error.message}
            </p>
          )}
          <Button type="submit" disabled={!ready || busy}>
            {busy ? 'One moment…' : joining ? 'Join Room' : 'Create Room'}
          </Button>
        </form>
      </GlassCard>
    </PageShell>
  )
}
