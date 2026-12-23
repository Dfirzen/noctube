import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
export default function SettingsDialog({ title, description, children, onClose, onSave, invalid = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement;
    dialog.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { dialog.close(); document.body.style.overflow = overflow; previous?.focus(); };
  }, []);
  return <dialog ref={ref} className="settings-dialog" aria-labelledby="settings-title" aria-describedby="settings-description" onCancel={e => { e.preventDefault(); onClose(); }}>
    <form onSubmit={e => { e.preventDefault(); if (!invalid) onSave(); }}>
      <header className="settings-header"><div><h2 id="settings-title">{title}</h2><p id="settings-description">{description}</p></div><button type="button" className="icon-btn" aria-label="Fechar configurações" onClick={onClose}><X size={20} /></button></header>
      <div className="settings-body">{children}</div>
      <footer className="settings-footer"><button type="button" className="btn-secondary" onClick={onClose}>Cancelar</button><button type="submit" className="btn-primary" disabled={invalid}>Salvar configurações</button></footer>
    </form>
  </dialog>;
}
