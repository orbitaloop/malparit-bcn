# Sound: sources and licences

Everything heard in the game is made by the scripts of this repository. No sample library, no recording of a real place, no existing song.

| What | How | Licence |
| --- | --- | --- |
| Effects (59 names, 101 clips, 9 loops), street beds (5) | synthesised by `pipeline/voices_sfx.py` and `pipeline/voices_amb.py`; the crowd bed (`amb.m4a`) contains Piper voices | ours, with the voices below |
| Player's vehicle | computed live by `src/audio/vehicle-worklet.js` | ours |
| Nine songs of the three radio stations | written note by note in `pipeline/voices_music.py`, instruments in `voices_band.py`, choirs in `voices_sing.py`; all except `rambla2` contain Piper voices | ours, with the voices below |
| Everything said in Catalan (insults, street lines, police, radio) | read by Matxa-TTS v2, then acted (pitch, rhythm, timbre) by `pipeline/voices.py` | see below |
| Insults, street lines and answers in Spanish, French, English, Italian and German | played by Qwen3-TTS VoiceDesign from characters described in words (`pipeline/voices_qwen.py`), no real person imitated | model under Apache 2.0 |
| Police radio, announcements in Spanish, gasps and screams, choirs, babble of the crowd | read by the Piper voices below, then reworked by `pipeline/voices.py` | see below |

## Catalan voices

[Matxa-TTS v2, central Catalan](https://huggingface.co/BSC-LT/matxa-tts-v2-ca-central-graphemes), Language Technologies Laboratory, Barcelona Supercomputing Center. The model is under GPL 3.0 (it is used at build time only and is not part of this repository). It was trained on Festcat (UPC, CC BY-SA 3.0) and OpenSLR 69 (Google, CC BY-SA 4.0), 80 native speakers.

## Piper voices (rhasspy/piper-voices, licence as written in each MODEL_CARD, cached in `raw/piper/`)

| Voice | Used for | Dataset licence |
| --- | --- | --- |
| ca_ES upc_ona*, upc_pau | Catalan | [CC BY-SA 3.0 ES](https://creativecommons.org/licenses/by-sa/3.0/es/) ([UPC, Festcat, Collectivat](https://collectivat.cat/asr#upc-festcat-tts-corpora)) |
| es_ES davefx | Spanish | CC0 |
| es_ES sharvard* | Spanish | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) ([Sharvard corpus, University of Edinburgh](https://datashare.ed.ac.uk/handle/10283/574)) |
| fr_FR upmc* (Jessica, Pierre) | French, the player | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) (UPMC, MaryTTS: [Jessica](https://github.com/marytts/upmc-jessica-data), [Pierre](https://github.com/marytts/upmc-pierre-data)) |
| fr_FR siwis* | French | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) ([SIWIS, Idiap and University of Edinburgh](https://datashare.ed.ac.uk/handle/10283/2353)) |
| en_GB vctk* | English | CC BY 4.0 ([VCTK 0.92, University of Edinburgh](https://datashare.ed.ac.uk/handle/10283/3443)) |
| de_DE thorsten_emotional | German | CC0 (Thorsten Mueller) |
| de_DE kerstin* | German | CC0 |
| it_IT paola* | Italian (also lowered into a man's voice) | CC0 |

The voices marked * were fine-tuned from a base model trained on the [Hi-Fi TTS dataset](https://www.openslr.org/109/) (Bakhturina et al., NVIDIA), CC BY 4.0.

To show in the credits of the game: "Catalan voices: Matxa-TTS v2, Barcelona Supercomputing Center, trained on Festcat (UPC) and OpenSLR 69 (Google, CC BY-SA 4.0). Other languages: Qwen3-TTS VoiceDesign. Songs, crowd and radio made with Piper, from the Festcat (UPC, CC BY-SA 3.0 ES), Sharvard (CC BY 3.0), UPMC (CC BY-SA 4.0), SIWIS (CC BY 4.0) and VCTK (CC BY 4.0) corpora, plus CC0 voices by davefx, Thorsten Mueller, kerstin and paola; base model trained on Hi-Fi TTS (NVIDIA, CC BY 4.0). Voices were modified."

Because of the share-alike corpora (Festcat, OpenSLR 69 and UPMC), treat the files of `public/assets/voices/` and `public/assets/audio/` as CC BY-SA 4.0 when they are redistributed. The code is not concerned. This is our reading of the licences, not legal advice.

Left out on purpose: it_IT riccardo (M-AILABS, licence text could not be checked), every card marked non commercial (CC BY-NC-SA), AGPL or "all rights reserved".

Tools: Piper, Matxa-TTS and Qwen3-TTS through mlx-audio (speech synthesis, build time only), pyworld (WORLD vocoder, build time only), whisper.cpp (listening test, build time only), ffmpeg.

## How to rebuild

- A line changed in `src/game/insults.ts` or `src/audio/radio-lines.ts`: `.venv/bin/python pipeline/voices.py [--lang ca] [--check]` (only what changed is rendered, `--check` listens to the takes with whisper.cpp). Put the Matxa model in `raw/matxa2/model.onnx` and give a Python that has mlx-audio in `QWEN_PYTHON` (Apple silicon); without them the Piper voices read everything.
- An effect: `.venv/bin/python pipeline/voices_sfx.py`. A bed: `voices_amb.py`. Songs: `voices_music.py [name]`, only the encoding: `--encode`.
- Then `node --no-warnings tools/audio_names.mjs` (every name used in the code exists, every line has a voice), `dev/audio.html?check` (decodes everything) and `dev/audio.html?check=levels` (loudness of 50 situations through the real mixing desk).
