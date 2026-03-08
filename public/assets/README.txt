DROP YOUR BACKGROUND IMAGE HERE
================================

File name must be:   background.png   (or rename the constant in BackgroundRenderer.js)

Supported formats: PNG, JPG, WebP — all work fine in Canvas drawImage().

Tips for YouTube Playables:
  - YouTube Playables target: total bundle < 5 MB (uncompressed), < 2 MB gzipped
  - Current JS bundle: ~140 KB gzipped — leaves plenty of headroom
  - Recommended image size: 1920×1080 px (matches virtual canvas)
  - Recommended format: WebP for smallest file at best quality
    e.g. 1920×1080 WebP at quality 80 ≈ 150–300 KB — well within budget
  - JPEG at quality 80 is also fine: ≈ 200–400 KB
  - PNG can be large (600 KB–1 MB+) — convert to WebP or JPEG if needed

Rename background.webp / background.jpg:
  Change the BG_IMAGE_SRC constant at the top of src/BackgroundRenderer.js
  from  '/assets/background.png'
  to    '/assets/background.webp'   (or .jpg)

Once you drop the file here and run `npm run dev`, the image will appear
immediately as the game background. The grass, flowers and animated tufts
are still drawn on top to keep the scene lively.
