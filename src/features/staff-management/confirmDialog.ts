function open(message: string, buttons: [string, boolean, string][]): Promise<boolean> {
  return new Promise(resolve => {
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:5000;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:16px';
    const box = document.createElement('div');
    box.setAttribute('role', 'alertdialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', message);
    box.style.cssText = 'background:#fff;color:#0f172a;border-radius:12px;padding:20px;width:min(400px,100%);font-family:inherit';
    const text = document.createElement('p');
    text.textContent = message;
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;justify-content:flex-end;gap:8px;margin-top:16px';
    const close = (result: boolean): void => {
      window.removeEventListener('keydown', onKey, true);
      overlay.remove();
      resolve(result);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') { e.stopImmediatePropagation(); close(false); }
    };
    buttons.forEach(([label, result, color]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText = `border:1px solid #cbd5e1;border-radius:8px;padding:8px 16px;cursor:pointer;background:${color};color:${color === '#fff' ? '#0f172a' : '#fff'}`;
      b.onclick = () => close(result);
      row.appendChild(b);
    });
    box.append(text, row);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    window.addEventListener('keydown', onKey, true);
    (row.firstElementChild as HTMLButtonElement).focus();
  });
}

export const confirmDialog = (message: string): Promise<boolean> =>
  open(message, [['Cancel', false, '#fff'], ['Confirm', true, '#dc2626']]);

export const showMessage = (message: string): Promise<boolean> =>
  open(message, [['OK', true, '#2563eb']]);
