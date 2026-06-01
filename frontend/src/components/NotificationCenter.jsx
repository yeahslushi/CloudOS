import React from 'react';
import './NotificationCenter.css';

export default function NotificationCenter({ notifications, onDismiss }) {
  if (!notifications.length) return null;
  return (
    <div className="notif-center">
      {notifications.map(n => (
        <div key={n.id} className="notif-toast slide-in-right">
          <div className="notif-icon">{n.icon || '🔔'}</div>
          <div className="notif-body">
            <div className="notif-title">{n.title}</div>
            {n.body && <div className="notif-text">{n.body}</div>}
            {!!n.actions?.length && (
              <div className="notif-actions">
                {n.actions.map(action => <button key={action.label} onClick={action.onClick}>{action.label}</button>)}
              </div>
            )}
          </div>
          <button className="notif-close" onClick={() => onDismiss(n.id)}>✕</button>
        </div>
      ))}
    </div>
  );
}
