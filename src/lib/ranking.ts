import type { Player } from './rooms'

/** Highest score first. Equal scores share a place (1, 1, 3) and keep the order players joined. */
export function rankPlayers(players: Player[]) {
  return [...players]
    .sort((a, b) => b.score - a.score)
    .map((player) => ({ player, rank: 1 + players.filter((other) => other.score > player.score).length }))
}
