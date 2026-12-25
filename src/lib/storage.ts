const ROOM_KEY = 'jinglebox.roomId'

export function readRoomId() {
  try {
    return localStorage.getItem(ROOM_KEY)
  } catch {
    return null
  }
}

export function saveRoomId(roomId: string | null) {
  try {
    if (roomId) localStorage.setItem(ROOM_KEY, roomId)
    else localStorage.removeItem(ROOM_KEY)
  } catch {
    // Without storage the only loss is returning to the lobby after a refresh.
  }
}
