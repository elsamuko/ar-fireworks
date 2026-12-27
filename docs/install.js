// Optional: offline copy and an install button. The site works the same without either.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.controller?.postMessage('refresh');
    navigator.serviceWorker.register('sw.js').catch(() => {}); // e.g. self-signed certificate
  });
}

// Only some browsers (Chrome, Edge) offer this; others have it in their own menu.
const button = document.getElementById('install');
let offer = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  offer = e;
  button.hidden = false;
});
window.addEventListener('appinstalled', () => { button.hidden = true; });
button.addEventListener('click', () => {
  offer?.prompt();
  offer = null; // an offer can be used only once
  button.hidden = true;
});
