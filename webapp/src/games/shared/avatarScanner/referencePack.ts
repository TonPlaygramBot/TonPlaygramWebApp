import {AI_COMPLETE_PROMPT,AI_COMPLETE_PANELS} from './aiReferencePrompt'
import {EXPRESSION_REFERENCE_PROMPT,EXPRESSION_REFERENCE_PANELS} from './expressionEvidence'
import {ORAL_REFERENCE_PROMPT,ORAL_REFERENCE_PANELS} from './oralEvidence'

// The user provides one authorized source image and gets three distinct
// files, not a single crowded 28-tile collage. The panel orders deliberately
// match the existing importers, so no layout inference is needed.
export const REFERENCE_PACK=[
 {name:'Sheet 1 · Neutral head and body',columns:4,rows:3,panels:AI_COMPLETE_PANELS,prompt:AI_COMPLETE_PROMPT.split('\nGenerate expression sheet')[0]},
 {name:'Sheet 2 · Facial expressions',columns:4,rows:2,panels:EXPRESSION_REFERENCE_PANELS,prompt:EXPRESSION_REFERENCE_PROMPT},
 {name:'Sheet 3 · Mouth, teeth and tongue',columns:4,rows:2,panels:ORAL_REFERENCE_PANELS,prompt:ORAL_REFERENCE_PROMPT}
] as const

export const FULL_REFERENCE_PACK_PROMPT=[
 'TONPLAYGRAM AVATAR — THREE SEPARATE REFERENCE IMAGES',
 'Use my ONE attached authorized original photo throughout. Generate exactly THREE separate downloadable high-resolution photorealistic images, in the order below. Do not place the three sheets into a single image. Each tile must maintain a single consistent identity, camera scale, natural texture and original clothing. Where the original image does not reveal a feature, make a consistent estimate and never claim it was photographed. Real captured angles are preferable. If your tool can generate only one image at a time, generate each sheet sequentially using the same original photograph and the preceding neutral sheet.',
 ...REFERENCE_PACK.map(s=>s.name+' ('+s.columns+' columns × '+s.rows+' rows, '+s.panels.length+' panels)\n'+s.prompt),
 'Deliver three distinct image files with no embedded title, numbering, page margin or watermarks. Keep every required feature inside its tile.'
].join('\n\n')
