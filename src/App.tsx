import { useEffect, useState } from 'react'
import { LandingPage } from './pages/LandingPage'
import { LobbyPage } from './pages/LobbyPage'
import { RoomFormPage } from './pages/RoomFormPage'
import { CODE_LENGTH, leaveRoom, normalizeCode } from './lib/rooms'
import { readRoomId, saveRoomId } from './lib/storage'

type Screen =
  | { name: 'home' }
  | { name: 'create' }
  | { name: 'join'; code: string }
  | { name: 'lobby'; roomId: string }

function savedScreen(): Screen {
  const roomId = readRoomId()
  return roomId ? { name: 'lobby', roomId } : { name: 'home' }
}

// An invite link (?room=CODE) wins over the room remembered from last time.
function firstScreen(): Screen {
  const code = normalizeCode(new URLSearchParams(window.location.search).get('room') ?? '')
  return code.length === CODE_LENGTH ? { name: 'join', code } : savedScreen()
}

const clearInvite = () => window.history.replaceState(null, '', window.location.pathname)

export default function App() {
  const [screen, setScreen] = useState<Screen>(firstScreen)

  // Makes the phone's back button return here instead of leaving the site.
  useEffect(() => {
    const onBack = () => setScreen(savedScreen())
    window.addEventListener('popstate', onBack)
    return () => window.removeEventListener('popstate', onBack)
  }, [])

  const open = (next: Screen) => {
    window.history.pushState(null, '')
    setScreen(next)
    window.scrollTo(0, 0)
  }

  const goHome = () => {
    clearInvite()
    setScreen({ name: 'home' })
  }

  const enterRoom = (roomId: string) => {
    const previous = readRoomId()
    if (previous && previous !== roomId) void leaveRoom(previous).catch(() => {})
    saveRoomId(roomId)
    clearInvite()
    setScreen({ name: 'lobby', roomId })
    window.scrollTo(0, 0)
  }

  const exitRoom = () => {
    saveRoomId(null)
    goHome()
  }

  switch (screen.name) {
    case 'create':
      return <RoomFormPage key="create" mode="create" onBack={goHome} onEntered={enterRoom} />
    case 'join':
      return <RoomFormPage key="join" mode="join" initialCode={screen.code} onBack={goHome} onEntered={enterRoom} />
    case 'lobby':
      return <LobbyPage roomId={screen.roomId} onExit={exitRoom} />
    default:
      return <LandingPage onCreate={() => open({ name: 'create' })} onJoin={() => open({ name: 'join', code: '' })} />
  }
}
