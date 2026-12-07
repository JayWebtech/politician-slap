# Slap or Respect — Africa Edition

A phone-friendly web game. Players pick African countries, turn on their selfie camera, and each president pops up at the bottom of the screen. They **slap 👋** (swing a hand across the picture — hand tracking, no buttons) or **respect 👍** (hold a thumbs-up) each one, and the whole thing is recorded as a 9:16 video (camera, card, effects, sounds and voice) that they can save or share to TikTok, WhatsApp or Instagram.

Everything runs in the browser. No video is uploaded anywhere.

## Run it on your computer

```bash
cd public && python3 -m http.server 5173
```

Then open http://localhost:5173. The camera only works on `localhost` or an `https://` site.

## Put it online

`public/` is a plain static site. Upload it to any host that gives you HTTPS, for example Vercel, Netlify or GitHub Pages. Phones need HTTPS to use the camera.

## Add or change a president

1. Put the photo in `public/img/<id>.jpg` (portrait photo, about 600px wide).
2. Add a line to `public/data.js`, for example `{ id: "sudan", name: "Sudan", code: "SD", region: "East" }`.

The funny pop-up lines are also in `public/data.js` (`SLAP_LINES`, `RESPECT_LINES`).

## Files

- `public/index.html`: the screens (home, game, results)
- `public/app.js`: game logic, camera, hand tracking (MediaPipe Gesture Recognizer, loaded from a CDN), sounds and video recording. Slap sensitivity is `SLAP_SPEED` and `ZONE`; thumbs-up hold time is `THUMB_FRAMES`.
- `public/style.css`: styles
- `african-presidents/`: your original photos (the game uses the smaller copies in `public/img/`)
