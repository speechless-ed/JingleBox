import gift from '../assets/gift.png'

export function BrandMark() {
  return (
    <span className="flex items-center gap-2.5">
      <img src={gift} alt="" width="44" height="35" className="h-auto w-11" />
      <span className="font-display text-[22px] font-bold">
        Jingle<span className="text-accent">Box</span>
      </span>
    </span>
  )
}
