// Several mobile and fallback fonts lack the right-angle arrow glyphs.
// Keep the turn silhouette independent of the device's installed fonts.
const paths: Record<string,string> = {
  left:'M18 21V11Q18 8 15 8H4M9 3L4 8L9 13',
  right:'M6 21V11Q6 8 9 8H20M15 3L20 8L15 13',
  uturn:'M19 21V10A6.5 6.5 0 0 0 6 10V17M2 13L6 17L10 13',
  straight:'M12 21V3M5 10L12 3L19 10',
  rejoin:'M4 20L19 5M7 5H19V17',
  destination:'M12 21S5 14 5 10A7 7 0 1 1 19 10Q19 14 12 21ZM12 8A2 2 0 1 0 12 12A2 2 0 1 0 12 8',
  arrive:'M3 12L9 18L21 5',
  unavailable:'M6 8A6 5 0 1 1 14 13Q12 14 12 16M12 20V20.4'
};

export function DirectionIcon({direction}:{direction:string}){
  return <svg className="ts-navigation-arrow" viewBox="0 0 24 24" width="29" height="29"
    aria-hidden="true" data-direction={direction} fill="none" stroke="currentColor"
    strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[direction]??paths.unavailable}/>
  </svg>;
}
