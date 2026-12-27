export type ResultFxGame =
  | 'hi-lo'
  | 'andar-bahar'
  | 'dragon-tiger'
  | 'teen-patti'
  | 'nex-slots'
  | 'dice'
  | 'dragon-tower'
  | 'neon-vault'
  | 'jhandi-munda'
  | 'lucky-wheel'
  | 'plinko'
  | 'colour-prediction'
  | 'starfall'

export type ResultEvent = { game: ResultFxGame; won: boolean; id: number }
export const RESULT_FX_EVENT = 'X111:game-result-fx'
let sequence = 0

export function fireGameResultFx(game: ResultFxGame, won: boolean) {
  window.dispatchEvent(new CustomEvent<ResultEvent>(RESULT_FX_EVENT, { detail: { game, won, id: ++sequence } }))
}
