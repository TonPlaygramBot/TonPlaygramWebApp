# Offline dialogue and facial animation
The shipped test audio was synthesized offline with Piper 1.9.3 using the
single-speaker Albanian Edon model. See the asset NOTICE and source model card.
The JSON contains the original sample intervals, not a guessed text alignment.
Do not claim distinct neural identities by pitch shifting one model.

## License assessment (30 December 2026)
- [Piper](https://github.com/OHF-Voice/piper1-gpl): GPL-3.0; independent offline
  tool only, not copied into the shipped JS client.
- [Edon](https://huggingface.co/rhasspy/piper-voices/blob/main/sq/sq_AL/edon/medium/MODEL_CARD):
  CC0 documented training dataset and base model, MIT voice repository;
  model requires Piper 1.5+, pinned local artifact SHA documented in NOTICE.
- [TalkingHead](https://github.com/met4citizen/TalkingHead): MIT; its demo
  avatars/cloud speech dependencies are not included. Requires actual named
  facial shapes on the model. Its default speech mappings are not validated
  for Albanian.
- [HeadAudio](https://github.com/met4citizen/HeadAudio): MIT; English-trained
  audio classifier. Albanian and live WebRTC streams still require testing.
- [Rhubarb](https://github.com/DanielSWolf/rhubarb-lip-sync): MIT; independent
  phonetic mode is a candidate for prerecorded clips without aligned samples;
  nine mouth shapes are not 15 Oculus-compatible visemes.
- [MediaPipe SDK](https://github.com/google-ai-edge/mediapipe/blob/master/LICENSE)
  and [Face Landmarker](https://huggingface.co/litert-community/MediaPipe-FaceLandmarker):
  Apache-2.0. Optional camera tracking is not implemented in this batch.
  Any future implementation must request explicit permission, process locally,
  and not send raw camera images or biometrics to third parties.
- Llafazani Kokoro Shqip is a candidate for additional synthetic voices;
  separate model provenance/commercial license verification and local tests
  are required. Noncommercial MMS weights are not eligible.

## Runtime
VoiceManager plays bounded same-origin clips on user action with actual
audio.currentTime as the facial clock; no remote APIs, unsupported models
stay neutral. The controller consumes named ARKit/Oculus shapes where present,
with a limited fallback to the existing RPM mouthOpen target. This is not a
complete facial rig for the whole game catalog. No live microphones, camera
capture, spatial proximity chat, invented character voice identities,
arbitrary user text synthesis, or paid service is enabled in this change.

## Reproduce local dialogue
Acquire the ONNX and JSON configuration from the pinned Edon source yourself
and verify the model/config SHA-256 (the script refuses any other artifacts).
Run the build tool in an isolated Python virtual environment with the pinned
requirements. It is offline after package/model acquisition:

```sh
python -m venv .voice-venv
. .voice-venv/bin/activate
pip install -r requirements.txt
python build_dialogue.py --model /path/sq_AL-edon-medium.onnx --input dialogue-example.json \
  --out /tmp/dialogue-cache --preview-dir /tmp/dialogue-preview
```

Review the generated voices, timing and permissions before replacing any
bundled game assets. The cache key identifies exact text, synthesis controls,
engine, model/config and mapping version. Emotion metadata is facial-control
metadata, not a claim of neural emotional speech or real-person imitation.
