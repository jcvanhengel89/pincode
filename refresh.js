// A slow request may resolve after the app has gone into the background.
export function screenAwake(api, status) {
  let lock = null, pending = false, wanted = false;
  async function set(enabled) {
    wanted = enabled;
    if (!wanted) {
      status('Uitgeschakeld.');
      const previous = lock;
      lock = null;
      try { await previous?.release(); } catch {}
      return;
    }
    if (!api) { status('Niet ondersteund door deze browser.'); return; }
    if (pending || lock) return;
    pending = true;
    try {
      const current = await api.request('screen');
      if (!wanted) { await current.release(); return; }
      lock = current;
      status('Actief zolang Pincode op de voorgrond staat.');
      current.addEventListener('release', () => {
        if (lock !== current) return;
        lock = null;
        if (wanted) status('Tik in de app om het scherm weer wakker te houden.');
      }, {once:true});
    } catch {
      if (wanted) status('Niet actief. Controleer de energiebesparing of tik om opnieuw te proberen.');
    } finally { pending = false; }
  }
  return {set};
}

export async function installUpdates(service, {button, message, ready, canReload, reload}) {
  const unavailable = () => message('Offline installeren lukt nu niet. Open Pincode later opnieuw met internet.');
  if (!service) return unavailable;
  let registration, requested = false;
  const offer = () => {
    button.dataset.available = 'true';
    button.setAttribute('aria-label','Update laden');
    message('Er is een update. Tik op Vernieuwen om die te laden.');
  };
  try {
    service.addEventListener('controllerchange', () => {
      if (!requested) return;
      requested = false;
      if (canReload()) reload();
      else message('De update staat klaar. Sluit dit scherm pas als je partij is opgeslagen.');
    });
    registration = await service.register('./service-worker.js',{updateViaCache:'none'});
    const watch = () => {
      const worker = registration.installing;
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && registration.active) offer();
      });
    };
    registration.addEventListener('updatefound',watch);
    if (registration.waiting) offer();
    watch();
    service.ready.then(ready).catch(unavailable);
  } catch {
    unavailable();
    return unavailable;
  }
  return async () => {
    if (!canReload()) {
      message('Vernieuwen uitgesteld. Bewaar eerst je voortgang of speel deze partij uit.');
      return;
    }
    button.disabled = true;
    try {
      if (!registration.waiting) await registration.update();
      if (registration.waiting && canReload()) {
        requested = true;
        message('Pincode wordt bijgewerkt…');
        registration.waiting.postMessage({type:'SKIP_WAITING'});
      } else if (registration.installing) {
        message('De update wordt gedownload. Je kunt verder spelen.');
      } else {
        message('Geen nieuwe versie gevonden.');
      }
    } catch {
      requested = false;
      message('Controleer je internetverbinding en probeer het later opnieuw.');
    } finally { button.disabled = false; }
  };
}
