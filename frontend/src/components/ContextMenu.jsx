import React, { useEffect, useRef } from 'react';
import './ContextMenu.css';

export default function ContextMenu({ x, y, items, onClose }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Keep within viewport
    const rect = el.getBoundingClientRect();
    if (rect.right > window.innerWidth) el.style.left = `${x - rect.width}px`;
    if (rect.bottom > window.innerHeight - 48) el.style.top = `${y - rect.height}px`;
  }, [x, y]);

  return (
    <div
      ref={ref}
      className="context-menu fade-in"
      style={{ left: x, top: y }}
      onClick={e => e.stopPropagation()}
    >
      {items.map((item, i) =>
        item.separator
          ? <div key={i} className="ctx-separator" />
          : <button key={i} className="ctx-item" onClick={() => { item.action(); onClose(); }} disabled={item.disabled}>
              {item.label}
            </button>
      )}
    </div>
  );
}
