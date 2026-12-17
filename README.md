# Ultrawide Experience

[![Checks](https://github.com/patakhfung/ultrawide-experience/actions/workflows/checks.yml/badge.svg)](https://github.com/patakhfung/ultrawide-experience/actions/workflows/checks.yml)

A Safari extension that zooms YouTube and Netflix video to fill an ultrawide screen.

The button in the player's control bar offers Original, Fill and Custom for what you are
watching now. The toolbar button can change every setting.

Full screen and windowed viewing have separate settings, and so do widescreen videos and
videos that are 4:3 or narrower. Choices are remembered for each site. By default, only
widescreen video in full screen fills. Everything else keeps its original shape.

YouTube videos also start at their highest available quality. You can still pick a lower one
for the current video, or switch this off in the toolbar button. Netflix has no such control:
set "Data usage per screen" to High in your Netflix account's playback settings instead.

## Adaptive viewpoint

Filling the screen crops the top and bottom of a 16:9 video. On YouTube, the adaptive viewpoint moves
that crop to keep the main subject in view: faces first, then people, then whatever stands out. Switch
it off in either menu to crop to the middle instead. Videos with black bars at the top and bottom
stay in the middle too, as filling the screen already removes the bars. Netflix always crops to the middle,
because its copy protection hides the picture from extensions.

Small copies of the video frame go to the Mac app, which finds subjects with Apple's Vision framework,
which is on-device machine learning.
Nothing is stored or leaves the Mac.

To improve it:

- `viewpoint.js` decides where to point the crop and what counts as a cut. Its settings are at the top.
- `follower.js` decides how often to look and when to move.
- `SubjectDetector.swift` decides what counts as a subject.
- `npm run review -- <video id> [start seconds] [duration seconds]` plays a real video in Chrome, scores the
  result against a middle crop, and saves a sheet of frames in `viewpoint-reviews/`. YouTube blocks
  playback for a while after many runs.

## Install

You need macOS 15 or later, Safari 18 or later, Xcode, and an Apple ID added in Xcode > Settings > Accounts.

1. Run `./scripts/build.sh`. It builds the app and installs it in Applications.
2. Open Ultrawide Experience once.
3. In Safari > Settings > Extensions, turn on Ultrawide Experience and allow it on youtube.com and netflix.com.
4. Reload any open YouTube or Netflix tabs.

## How it fits together

| File in `extension/` | What it does |
| --- | --- |
| `zoom.js` | Zoom maths and settings rules, with no page access |
| `content.js` | Keeps the zoom in step with the video, the view and the settings |
| `video-zoom.js` | Puts the zoom on the video: a transform on YouTube, a resize on Netflix |
| `player-controls.js`, `mode-menu.js` | The button in the player, and the menu it opens |
| `youtube-quality.js` | Starts YouTube videos at their highest quality |
| `follower.js`, `viewpoint.js`, `frame-reader.js` | The adaptive viewpoint: timing, rules, and reading frames |
| `background.js` | Passes frames to the Mac app and subjects back |
| `popup.*` | The toolbar button's menu |

`Ultrawide Experience/` is the small Mac app that Safari needs to carry the extension. It also finds the
subjects for the adaptive viewpoint.

## Develop

Node 20 or later and Google Chrome are needed for the tests.

- `npm install && npx playwright install webkit` sets everything up.
- `npm run test:all` runs the linter, the unit tests and the browser tests on mock pages.
- `npm run test:live` checks the real YouTube page in Chrome. It can fail when YouTube changes its player.
- `swift scripts/make-icons.swift` redraws the icons.

The bundle ID is still `com.kahangfung.ultrawide-fill`, the project's first name. Changing it would make Safari
treat this as a new extension and lose saved settings.

New extension files must be added to the Xcode project too. `npm test` checks this.

### Releasing

1. Raise the version in `package.json`, `manifest.json` and the Xcode project.
2. Describe what changed in `CHANGELOG.md`, under a heading for that version.
3. Push to `main`.

GitHub runs every check, then creates the tag and the release, with the app it built attached. If a check fails,
nothing is published. Pushes that do not change the version only run the checks.

GitHub runs the same checks, and builds the app, on every push to `main` and every pull request.

Nothing automated covers Safari itself or real Netflix, so try both after each update.

## Demo video

`demo/` makes the explainer video from the real tracking code. It needs `ffmpeg` and a 16:9 video you have the
rights to. The times in `demo/scenes.js` are chosen for "Le châtelet sur le toit - Marion Barbeau" by Jean-Luc
Perreard (CC BY 3.0, on Wikimedia Commons).

```bash
node demo/track.js <video> 20 184 <work folder>
node demo/render.js <video> <work folder> demo/ultrawide-experience-demo.mp4
```

## Licence

[MIT](LICENSE). Ultrawide Experience is an independent project and is not affiliated with YouTube, Netflix or Apple.
