// Renders build/icon.png (512x512) by drawing on a canvas in a hidden Electron window.
// Run: npm run icon
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const fontData = fs
  .readFileSync(path.join(root, 'node_modules/@fontsource/newsreader/files/newsreader-latin-700-normal.woff2'))
  .toString('base64');

const draw = `(async () => {
  const face = new FontFace('N', 'url(data:font/woff2;base64,${fontData})');
  await face.load();
  document.fonts.add(face);
  const S = 512, R = 116;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#3d7a64';
  g.beginPath();
  g.roundRect(0, 0, S, S, R);
  g.fill();
  g.fillStyle = '#fffdf8';
  g.font = '700 360px N';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const m = g.measureText('F');
  const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  g.fillText('F', S / 2, S / 2 + h / 2 - m.actualBoundingBoxDescent);
  return c.toDataURL('image/png');
})()`;

app.whenReady().then(async () => {
  try {
    const win = new BrowserWindow({ show: false });
    await win.loadURL('about:blank');
    const dataUrl = await win.webContents.executeJavaScript(draw);
    const png = Buffer.from(dataUrl.split(',')[1], 'base64');
    fs.mkdirSync(path.join(root, 'build'), { recursive: true });
    fs.writeFileSync(path.join(root, 'build', 'icon.png'), png);
    console.log('Wrote build/icon.png');
  } catch (err) {
    console.error(String(err && err.message ? err.message : err));
    process.exitCode = 1;
  }
  app.quit();
});
