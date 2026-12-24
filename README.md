# ASCII Studio

ASCII Studio converts videos into animated ASCII art in the browser. It uses WebGL 2 for the live preview and the browser’s MediaRecorder for silent video downloads. The available video format is MP4 or WebM, depending on the browser. Uploaded source videos stay on the device.

## Run locally

Open `index.html` in a current browser or serve the folder with `python3 -m http.server 8000`. The workspace starts with a sample animation.

1. Choose or drop one or more video files.
2. Pick a style, compare it with the source, and adjust the preview.
3. Select a frame shape and download a video or save a PNG. Multiple videos can go into one ZIP. Keep the tab visible during video export.

## Deploy to Netlify

The Netlify config runs `sh build.sh` and publishes `dist`. The build copies only the files the web app serves. No environment variables, backend, or dependencies are required.

- **Git deployment.** Commit the redesigned files to the intended repository branch, then import the repository into Netlify. Netlify reads the checked-in configuration.
- **Manual deployment.** Run `sh build.sh` and drop the resulting `dist` folder into [Netlify Drop](https://app.netlify.com/drop). The release archive contains that folder.

See [Netlify’s deployment documentation](https://docs.netlify.com/deploy/create-deploys/).

## Wallpaper Engine

`project.json` and the existing wallpaper callbacks remain available in the source folder. To use a local background in Wallpaper Engine, place `video.mp4` or `video.webm` beside `index.html`. Press **S** to show or hide the editor.
