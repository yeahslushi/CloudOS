import React from 'react';
import './BootScreen.css';

export default function BootScreen({ label = 'Restoring CloudOS session...' }) {
  return (
    <div className="boot-screen" role="status" aria-live="polite">
      <div className="boot-mark">OxideOS</div>
      <div className="boot-orbit">
        <span />
        <span />
        <span />
      </div>
      <p>{label}</p>
    </div>
  );
}
