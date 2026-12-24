# ASCII Studio

ASCII Studio renders images, video clips, a webcam, and two animated 3D scenes as ASCII art in the browser. It uses WebGL 2 for the preview and processes media on the device.

## Run locally

Open `index.html` in a current browser or run `python3 -m http.server 8000` and visit `http://localhost:8000`. For the webcam, use localhost or HTTPS and allow camera access.

1. Drop image and video files into the studio, select **Use webcam**, or choose **Crystal** or **Globe** from the 3D scene menu. Switching sources or selecting **Stop webcam** releases the camera.
2. Pick a preset, adjust the character density and brightness, and use **Compare** to inspect the result.
3. Select a frame shape and file format, then download the current source or the queued files. Keep the tab visible during video export.

### Formats

- Images use the browser’s image decoder. Common inputs include PNG, JPEG, WebP, GIF, BMP, SVG, and AVIF. Animated image files are imported as a single frame. HEIC and HEIF require a compatible browser.
- Video inputs include MP4, M4V, MOV, WebM, and other containers the browser can decode. Playback also depends on the codec inside the file.
- Download a still as PNG, JPEG, or WebP, or export the character grid as UTF-8 plain text. The text file preserves rows and glyphs. Raster frames also include color and effects.
- Video exports use the browser’s available MP4 or WebM encoder. Downloads are silent. Webcam, scene, sample, and still-image recordings last six seconds.
- **Automatic** exports images as PNG and other sources as video when an encoder is available. It falls back to PNG when video recording is unavailable. Mixed image and video queues can download together as a ZIP.

## Deploy to Netlify

The Netlify config runs `sh build.sh` and publishes `dist`. The build copies only the files the web app serves. No environment variables, backend, or dependencies are required.

- **Git deployment.** Commit the redesigned files to the intended repository branch, then import the repository into Netlify. Netlify reads the checked-in configuration.
- **Manual deployment.** Run `sh build.sh` and drop the resulting `dist` folder into [Netlify Drop](https://app.netlify.com/drop). The release archive contains that folder.

See [Netlify’s deployment documentation](https://docs.netlify.com/deploy/create-deploys/).

## Wallpaper Engine

`project.json` and the existing wallpaper callbacks remain available in the source folder. To use a local background in Wallpaper Engine, place `video.mp4` or `video.webm` beside `index.html`. Press **S** to show or hide the editor.
