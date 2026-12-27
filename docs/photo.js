// The photo button: shows the picture just taken and lets you share or save it.
import { closeEmojis } from './emoji.js';

const $ = (id) => document.getElementById(id);
const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent); // its share sheet also saves to Photos, a download does not
let file = null, url = null;

const canShare = () => { try { return !!navigator.canShare?.({ files: [file] }); } catch { return false; } };

function close() {
  $('shot').hidden = true;
  $('picture').removeAttribute('src');
  if (url) URL.revokeObjectURL(url);
  file = url = null;
}

export function showPhoto(blob) {
  close();
  const d = new Date(), stamp = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace(/[:T]/g, '-');
  file = new File([blob], `ar-fireworks-${stamp}.jpg`, { type: 'image/jpeg' });
  url = URL.createObjectURL(file);
  $('picture').src = $('save').href = url;
  $('save').download = file.name;
  $('share').hidden = !canShare();
  $('save').hidden = isApple && canShare();
  $('share').textContent = $('save').hidden ? 'Save or share' : 'Share';
  $('shot').hidden = false;
}

// onTake has to deliver the picture to showPhoto().
export function initPhoto(onTake) {
  $('photo').addEventListener('click', () => {
    closeEmojis();
    navigator.vibrate?.(12);
    const flash = document.createElement('i');
    flash.className = 'flash';
    flash.addEventListener('animationend', () => flash.remove());
    document.body.append(flash);
    onTake();
  });
  $('share').addEventListener('click', () => navigator.share({ files: [file] }).catch(() => {})); // also ends here if cancelled
  $('close').addEventListener('click', close);
  $('gear').addEventListener('click', close);
}
