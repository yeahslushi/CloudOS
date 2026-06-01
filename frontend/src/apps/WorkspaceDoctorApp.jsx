import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import './WorkspaceDoctorApp.css';

export default function WorkspaceDoctorApp() {
  const [report, setReport] = useState(null);
  const [msg, setMsg] = useState('');
  const load = () => api.getDoctorReport().then(setReport).catch(err => setMsg(err.message));
  useEffect(() => { load(); }, []);
  const fix = async f => { try { const r = await api.applyDebugFix(f); setMsg(r.message || 'Fix complete'); load(); } catch (e) { setMsg(e.message); } };
  return (
    <div className="doctor-app">
      <header><h2>Workspace Doctor</h2><button className="btn btn-ghost btn-sm" onClick={load}>Check</button></header>
      {msg && <div className="doctor-msg">{msg}</div>}
      {(report?.checks || []).map(check => <div className={`doctor-row ${check.ok ? 'ok' : 'bad'}`} key={check.id}><div><strong>{check.label}</strong><span>{check.detail}</span></div><button onClick={() => fix(check.fix)}>{check.ok ? 'Recheck' : 'Repair'}</button></div>)}
    </div>
  );
}
