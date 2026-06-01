import React from 'react';
import { api } from '../utils/api';
import './PreviewApp.css';

export default function PreviewApp({ path }) {
  const ext = String(path || '').split('.').pop()?.toLowerCase();
  const url = path ? api.previewUrl(path) : '';
  return (
    <div className="preview-app">
      {!path ? <div className="preview-empty">No file selected.</div> : (
        <>
          {['png','jpg','jpeg','gif','webp','svg','bmp'].includes(ext) && <img src={url} alt="" />}
          {['mp4','webm'].includes(ext) && <video src={url} controls />}
          {['mp3','wav','ogg'].includes(ext) && <audio src={url} controls />}
          {ext === 'pdf' && <iframe src={url} title={path} />}
          {!['png','jpg','jpeg','gif','webp','svg','bmp','mp4','webm','mp3','wav','ogg','pdf'].includes(ext) && <div className="preview-empty">Preview unavailable for .{ext}</div>}
        </>
      )}
    </div>
  );
}
