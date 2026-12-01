# Five Letters

A five-letter word guessing game for the school tech festival. Windows desktop app (Electron), fully offline.

## Play

Copy `release/FiveLetters.exe` to any Windows PC and double-click it. No install needed.
The first start takes a few seconds while it unpacks.

- Type a word, press **Enter**. 6 tries.
- Green: right letter, right spot. Gold: in the word, wrong spot. Gray: not in the word.
- **Play again** (or Enter) gives a new random word. Words don't repeat until all 366 have been used.
- **F11**: full screen.

### For the host

- **Stats → Reset stats** (click twice) clears the numbers between students.
- **Settings**: Hard mode, Chinese meaning on/off, easy-to-see colors (orange/blue), dark mode.
- Stats and settings are saved per computer.

## Develop

```powershell
npm install
npm run dev        # browser preview at http://localhost:5173
npm start          # build and open in Electron
npm test           # scoring rules + word list checks
npm run dist       # build release/FiveLetters.exe
```

## Words

- `src/words/answers.ts`: the hidden words, each with a Chinese meaning. Edit freely; `npm test` checks
  every word is 5 letters, unique, and typeable.
- `src/words/allowed.ts`: every word players may type (12,578 words, generated from the MIT-licensed
  `word-list` package by `npm run gen:words`). Do not edit by hand.

## Fonts

Newsreader (titles, tiles) and Inter (everything else), both SIL Open Font License, bundled with the app.
All font settings live in `src/fonts.css`. To use another font you hold a license for, add its files
there and change `--font-display`.

## Icon

`build/icon.png` is drawn by `npm run icon`.
