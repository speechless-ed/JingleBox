import { Megaphone, Smile } from 'lucide-react'
import type { GameType } from './rooms'

export const games = [
  { type: 'emoji', title: 'Guess the Emoji', description: 'Eight questions, 20 seconds each.', icon: Smile, tone: 'evergreen' },
  { type: 'hot_takes', title: 'Christmas Hot Takes', description: 'Eight votes, 20 seconds each. Popular picks score extra.', icon: Megaphone, tone: 'red' },
] as const

export const gameTitle = (type: GameType) => games.find((game) => game.type === type)?.title ?? 'Game'
