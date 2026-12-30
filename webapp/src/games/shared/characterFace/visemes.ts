// Original Albanian IPA-to-Oculus mapping. Timing must come from an actual
// aligner/audio analysis, never from text length or microphone amplitude.
export const visemes = ['sil','PP','FF','TH','DD','kk','CH','SS','nn','RR','aa','E','ih','oh','ou'] as const
export type Viseme = typeof visemes[number]
export type PhonemeAlignment = {phoneme:string;num_samples:number}
export type VisemeCue = {start:number;end:number;viseme:Viseme}
const ipa: Record<string, Viseme> = Object.assign(Object.create(null), {
  'p':'PP','b':'PP','m':'PP','f':'FF','v':'FF','θ':'TH','ð':'TH',
  't':'DD','d':'DD','k':'kk','g':'kk','ɡ':'kk','c':'kk','ɟ':'CH','q':'kk',
  'tʃ':'CH','dʒ':'CH','ʃ':'CH','ʒ':'CH','ɕ':'CH','ʑ':'CH','ts':'SS','dz':'SS','s':'SS','z':'SS',
  'n':'nn','ɲ':'nn','ŋ':'nn','l':'nn','ɫ':'nn','r':'RR','ɾ':'RR','ɹ':'RR',
  'a':'aa','ɑ':'aa','ɐ':'aa','ʌ':'aa','æ':'aa','ə':'E','ɜ':'E','ɛ':'E','e':'E',
  'i':'ih','ɪ':'ih','j':'ih','o':'oh','ɔ':'oh','u':'ou','ʊ':'ou','w':'ou','y':'ou','ʏ':'ou',
  'h':'sil','x':'sil','ɣ':'sil'
})
export function phonemeToViseme(phoneme:string):Viseme {
  const p = phoneme.normalize('NFC').replace(/[ˈˌːˑ͜͡ʲ]/gu,'').trim()
  return ipa[p] ?? 'sil'
}
export function alignedVisemes(chunks:ReadonlyArray<PhonemeAlignment>, sampleRate:number, sampleCount:number):VisemeCue[] {
  if(!Number.isInteger(sampleRate)||sampleRate<8000||sampleRate>192000||
     !Number.isSafeInteger(sampleCount)||sampleCount<1||chunks.length>20000) throw Error('Invalid audio alignment.')
  let samples=0
  const cues:VisemeCue[]=[]
  for(let i=0;i<chunks.length;i++) {
    const p=chunks[i]
    if(typeof p.phoneme!=='string'||p.phoneme.length>40||!Number.isSafeInteger(p.num_samples)||p.num_samples<0||
       p.num_samples>sampleCount-samples) throw Error('Invalid phoneme duration.')
    if(!p.num_samples)continue
    const add=(v:Viseme,n:number)=>{
      if(!n)return
      const start=samples/sampleRate; samples+=n
      const last=cues[cues.length-1]
      if(last?.viseme===v)last.end=samples/sampleRate
      else cues.push({start,end:samples/sampleRate,viseme:v})
    }
    // These eSpeak tokens are timed by the model; retain their duration.
    // Diphthongs move between their two vowel positions within that interval.
    if(p.phoneme==='aɪ'||p.phoneme==='ɔɪ'||p.phoneme==='eɪ'){
      const first=Math.round(p.num_samples*.65)
      add(p.phoneme==='aɪ'?'aa':p.phoneme==='eɪ'?'E':'oh',first);add('ih',p.num_samples-first)
    }else if(p.phoneme==='ˈ'||p.phoneme==='ˌ'||p.phoneme==='h'){
      add(phonemeToViseme(chunks[i+1]?.phoneme??''),p.num_samples)
    }else add(phonemeToViseme(p.phoneme),p.num_samples)
  }
  if(samples!==sampleCount) throw Error('Alignment does not cover audio.')
  return cues
}
export function validateCues(cues:ReadonlyArray<VisemeCue>,duration:number) {
  if(!Number.isFinite(duration)||duration<=0||duration>120||cues.length>20000||!cues.length)throw Error('Invalid speech timeline.')
  let last=0
  for(const cue of cues){
    if(!visemes.includes(cue.viseme)||!Number.isFinite(cue.start)||!Number.isFinite(cue.end)||
       cue.start<last-1e-6||cue.end<=cue.start||cue.end>duration+.02)throw Error('Invalid speech cue.')
    last=cue.end
  }
}
const smooth=(x:number)=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t)}
// Continuous bounded transition within 35ms each side of the boundary.
// Short PP/FF closures always get a center; user-provided silences do not
// accidentally inherit the preceding vowel (gaps in cues are legal).
export function sampleVisemes(cues:ReadonlyArray<VisemeCue>,time:number,weights:Float32Array) {
  weights.fill(0)
  if(!Number.isFinite(time)||time<0||!cues.length)return
  let lo=0,hi=cues.length
  while(lo<hi){const mid=(lo+hi)>>>1;if(cues[mid].end<=time)lo=mid+1;else hi=mid}
  const cue=cues[lo]
  if(!cue||time<cue.start)return
  const id=visemes.indexOf(cue.viseme)
  if(id<0)return
  const prev=cues[lo-1],next=cues[lo+1]
  const ramp=Math.min(.035,(cue.end-cue.start)*.25)
  let strength=1
  if(time<cue.start+ramp){
    const blend=.5+.5*smooth((time-cue.start)/ramp)
    const contiguous=prev&&Math.abs(prev.end-cue.start)<1e-6
    // Preserve continuity at silence; ramp from zero at first/gap.
    strength=contiguous?blend:smooth((time-cue.start)/ramp)
    if(contiguous&&prev.viseme!=='sil')weights[visemes.indexOf(prev.viseme)]=1-strength
  }else if(time>cue.end-ramp){
    const contiguous=next&&Math.abs(next.start-cue.end)<1e-6
    const blend=.5*smooth((time-cue.end+ramp)/ramp)
    strength=contiguous?1-blend:smooth((cue.end-time)/ramp)
    if(contiguous&&next.viseme!=='sil')weights[visemes.indexOf(next.viseme)]=blend
  }
  if(cue.viseme!=='sil')weights[id]=Math.min(1,weights[id]+strength)
}
