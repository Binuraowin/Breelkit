# Third-party software

This repository does not contain these projects. The setup command downloads them to the user's computer.

| Project | Used for | License |
|---|---|---|
| [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) voice model, packaged by [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | Voice | Apache-2.0 |
| [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 1.13 | Running the voice model | Apache-2.0 |
| [eSpeak NG](https://github.com/espeak-ng/espeak-ng), included in the two downloads above | Pronunciation | GPL-3.0 |
| [Playwright](https://github.com/microsoft/playwright) | Driving the browser | Apache-2.0 |
| [Chromium](https://www.chromium.org), only if no browser is found | Drawing frames | BSD and others |
| [FFmpeg](https://ffmpeg.org) through [ffmpeg-static](https://github.com/eugeneware/ffmpeg-static), only if FFmpeg is not installed | Video encoding | GPL-3.0 |
| Bricolage Grotesque, Fraunces, Instrument Sans, Space Grotesk and JetBrains Mono, from [Fontsource](https://fontsource.org) | Text | OFL-1.1 |

If you redistribute any of these with the plugin instead of letting setup download them, follow that project's license terms.
