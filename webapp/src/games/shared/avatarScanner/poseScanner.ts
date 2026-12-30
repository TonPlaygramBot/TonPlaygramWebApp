// Lazily used during the optional capture step, never in gameplay. Model and
// WASM served by the same origin; nothing from the photograph leaves the device.
import {normalizePose,type PoseCapture} from './bodyPoseEvidence'
import type {BodyMask} from './bodySilhouette'
const ROOT='/assets/avatar-scanner/pose/'
export async function localPoseSession(){
 const {PoseLandmarker,FilesetResolver}=await import('@mediapipe/tasks-vision')
 const files=await FilesetResolver.forVisionTasks(ROOT+'wasm')
 const model=await PoseLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:ROOT+'model.task',delegate:'CPU'},runningMode:'IMAGE',numPoses:2,minPoseDetectionConfidence:.5,minPosePresenceConfidence:.55,outputSegmentationMasks:false})
 return {detect(canvas:HTMLCanvasElement,mask:BodyMask):PoseCapture{
  const pose=model.detect(canvas)
  if(pose.landmarks.length!==1)return []
  return normalizePose(pose.landmarks[0],mask)
 },close(){model.close()}}
}
