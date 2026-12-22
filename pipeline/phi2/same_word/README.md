Steps behind the short-word tone check (`app/src/audio/sameWord.ts`), run in an empty work folder:

1. `python decode.py <folder>` writes `rows.json` and the sound of every short recording (`pcm/`).
2. Bundle the app's code: `npx esbuild src/audio/sameWord.ts --bundle --format=esm --platform=node --outfile=<folder>/same.mjs`, and `src/audio/pitch.ts` as `lib.mjs`.
3. `node track.mjs 0 2`, `node track.mjs 1 2`: the app's pitch tracker over every clip.
4. `node lines.mjs 0 4` to `3 4`, then `node feats.mjs 1`, `2` and `3`.
5. From `pipeline/`: `python -m phi2.same_word_fit <folder>` prints the test figures and writes the model.
