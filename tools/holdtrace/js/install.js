// Register only the hosted copy. Exported single-file previews stand on their own.
export function createInstall(container) {
  if (!container) return;
  container.style.cssText = 'margin:16px 0;border:1px solid #b7c8b63d;border-radius:8px;background:#0e211c;padding:14px';
  container.innerHTML = `
    <strong style="display:block;font:700 17px var(--display);color:#f9ecd4;letter-spacing:.04em">Offline access</strong>
    <div class="ht-offline-status" role="status" style="margin-top:5px;font:500 14px/1.4 var(--body);color:#c4d1c8"></div>
    <button type="button" class="ghost ht-install" hidden style="margin-top:12px;min-height:44px;width:100%;font-size:15px">Install Holdtrace</button>
    <div class="ht-install-note" style="margin-top:5px;font:500 14px/1.4 var(--body);color:#f5bd7b"></div>`;
  const status = container.querySelector('.ht-offline-status');
  const button = container.querySelector('.ht-install');
  const note = container.querySelector('.ht-install-note');
  const tell = value => { status.textContent = value; };

  if (location.protocol === 'file:' || !document.querySelector('link[rel="manifest"]') ||
      !/\/(?:index\.html)?$/.test(location.pathname)) {
    tell('Keep this saved HTML file to reopen it offline in a browser.');
    return;
  }
  if (!window.isSecureContext || !('serviceWorker' in navigator)) {
    tell('Offline installation is unavailable here. Open the hosted version over HTTPS in a supported browser.');
    return;
  }
  const standalone = () => window.navigator.standalone === true ||
    matchMedia('(display-mode: standalone)').matches;
  let prompt = null;
  function installed() {
    prompt = null;
    button.hidden = true;
    note.textContent = 'Installed on this device.';
  }
  if (standalone()) installed();
  else {
    note.textContent = 'If available, choose Install or Add to Home Screen from your browser menu.';
    window.addEventListener('beforeinstallprompt', event => {
      if (standalone() || typeof event.prompt !== 'function') return;
      event.preventDefault();
      prompt = event;
      note.textContent = '';
      button.hidden = false;
    });
    window.addEventListener('appinstalled', installed);
    button.onclick = async () => {
      const choice = prompt;
      if (!choice) return;
      prompt = null;
      button.hidden = true;
      try {
        await choice.prompt();
        const response = await choice.userChoice;
        if (response?.outcome !== 'accepted') note.textContent = 'You can install later from the browser menu.';
      } catch { note.textContent = 'Try the install option in your browser menu.'; }
    };
  }
  tell('Saving clubhouse files for offline use…');
  const pending = 'Update ready. Close all Holdtrace windows and reopen to use it.';
  const incomplete = 'Offline files unavailable. Reopen while connected to try again.';
  const workerURL = new URL('./sw.js', document.baseURI);
  navigator.serviceWorker.register(workerURL.href, {
    scope: './', updateViaCache: 'none'
  }).then(reg => {
    let serial = 0;
    function report() {
      const id = ++serial;
      if (reg.waiting && reg.active) { tell(pending); return; }
      const worker = reg.active;
      if (!worker || worker.state !== 'activated') {
        if (!reg.installing && !reg.waiting && !worker) tell(incomplete);
        return;
      }
      if (worker.scriptURL !== workerURL.href) { tell(incomplete); return; }
      const channel = new MessageChannel();
      const timer = setTimeout(() => {
        channel.port1.close();
        if (id === serial) tell('Offline availability could not be verified.');
      }, 4500);
      channel.port1.onmessage = event => {
        clearTimeout(timer);
        channel.port1.close();
        if (id !== serial) return;
        tell(event.data?.ready ? 'Ready offline on this device.' : incomplete);
      };
      try { worker.postMessage('offline-status', [channel.port2]); }
      catch { clearTimeout(timer); channel.port1.close(); tell(incomplete); }
    }
    function watch() {
      const worker = reg.installing || reg.waiting || reg.active;
      if (worker) worker.addEventListener('statechange', report);
      report();
    }
    reg.addEventListener('updatefound', watch);
    navigator.serviceWorker.addEventListener('controllerchange', report);
    window.addEventListener('online', report);
    window.addEventListener('offline', report);
    watch();
  }).catch(() => tell(incomplete));
}
