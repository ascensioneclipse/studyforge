import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

// In-app replacements for the browser's confirm(), prompt() and alert().
const Ctx = createContext(null);
export const useDialog = () => useContext(Ctx);

export function DialogProvider({ children }) {
  const [d, setD] = useState(null);
  const open = useCallback(opts => new Promise(resolve => setD({ ...opts, resolve })), []);
  const api = useRef({
    confirm: opts => open({ kind: 'confirm', ...opts }),
    prompt: opts => open({ kind: 'prompt', ...opts }),
    alert: opts => open({ kind: 'alert', ...(typeof opts === 'string' ? { title: opts } : opts) }),
  }).current;
  return (
    <Ctx.Provider value={api}>
      {children}
      {d && <DialogBox d={d} close={v => { d.resolve(v); setD(null); }} />}
    </Ctx.Provider>
  );
}

function DialogBox({ d, close }) {
  const [value, setValue] = useState(d.value ?? '');
  const input = useRef();
  const ok = useRef();
  useEffect(() => {
    (d.kind === 'prompt' ? input : ok).current?.focus();
    const esc = e => e.key === 'Escape' && close(d.kind === 'prompt' ? null : false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);
  const mustType = d.typeToConfirm;
  const valid = d.kind !== 'prompt' || (mustType ? value === mustType : String(value).trim() !== '');
  const submit = e => { e.preventDefault(); if (valid) close(d.kind === 'prompt' ? (mustType ? true : value) : true); };
  return (
    <div className="modal-back" onMouseDown={e => e.target === e.currentTarget && close(d.kind === 'prompt' ? null : false)}>
      <form className="modal dialog" role="alertdialog" aria-modal="true" aria-labelledby="dlg-title" onSubmit={submit}>
        <h2 id="dlg-title">{d.title}</h2>
        {d.body && <p className="muted">{d.body}</p>}
        {d.kind === 'prompt' && (
          <label className="field">{d.label || (mustType ? `Type ${mustType} to confirm` : '')}
            <input ref={input} className="input" type={d.type || 'text'} value={value} min={d.min} placeholder={d.placeholder} onChange={e => setValue(e.target.value)} />
          </label>
        )}
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 18 }}>
          {d.kind !== 'alert' && <button type="button" className="btn ghost" onClick={() => close(d.kind === 'prompt' ? null : false)}>Cancel</button>}
          <button ref={ok} className={`btn ${d.danger ? 'danger-solid' : 'primary'}`} disabled={!valid}>{d.confirm || (d.kind === 'alert' ? 'OK' : 'Continue')}</button>
        </div>
      </form>
    </div>
  );
}
