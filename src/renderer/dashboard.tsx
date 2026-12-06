import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Snapshot } from '../browser/session';
declare global { interface Window { walled: { command(action: string): Promise<Snapshot> } } }

function Dashboard() {
  const [data, setData] = useState<Snapshot>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const result = await window.walled.command('status');
        if (alive) { setData(result); setError(false); }
      } catch { if (alive) setError(true); }
      if (alive) timer = setTimeout(poll, 900);
    };
    void poll();
    return () => { alive = false; clearTimeout(timer); };
  }, []);
  async function run(command: string) {
    setBusy(true);
    try { setData(await window.walled.command(command)); setError(false); }
    catch { setError(true); }
    finally { setBusy(false); }
  }
  const counts = data?.counts;
  const state = error ? 'Error' : data?.state ?? 'Initializing';
  return <main>
    <header><div className="brand"><span className="mark" aria-hidden="true">W</span> Walled DLP</div><span className="local">Local protection</span></header>
    <h1>Protection overview</h1>
    <section className="session" aria-label="Browser session"><div><div className="status"><i data-state={state}/>{state}</div>
      <p role="status">{error ? 'Could not reach the desktop engine.' : data?.scans ? 'Inspecting files on this Mac…' : data?.pending ? 'Waiting for a native confirmation.' : data?.note}</p></div>
      <button disabled={!data || busy} className="primary" onClick={() => run(data?.connected ? 'stop' : 'start')}>{data?.signingIn ? 'Finish sign-in' : data?.connected ? 'Stop session' : 'Start session'}</button></section>
    <section className="platforms" aria-label="Managed Chrome tabs">{(['ChatGPT','Perplexity'] as const).map(name => {
      const tabs = data?.monitored.filter(tab => tab.name === name) ?? [];
      const tabStatus = !tabs.length ? 'No managed tab' : tabs.some(tab => tab.verification) ? 'Browser verification required' :
        tabs.every(tab => tab.ready) ? 'Editor connected' : 'Waiting for editor';
      return <div key={name}><div><h2>{name}</h2><span>{tabStatus}</span></div>
        <button disabled={!data || Boolean(data.signingIn) || busy} onClick={() => run((data?.connected ? '' : 'sign-in-') + name.toLowerCase())}>
          {data?.connected ? 'Open ↗' : 'Sign in'}</button></div>;
    })}</section>
    <div className="policy"><span>Active marker</span><code>WALLED_SENSITIVE</code></div>
    <div className="metrics">{Object.entries({ Inspected: counts?.inspected, Sensitive: counts?.sensitive, Approved: counts?.approved, Blocked: counts?.blocked }).map(([label,n]) =>
      <div key={label}><span>{label}</span><strong>{n ?? 0}</strong></div>)}</div>
    <section className="activity"><h2>Recent activity</h2>{!data?.history.length ? <p>Reviewed actions will appear here during this app session.</p> :
      <table><thead><tr><th>Time</th><th>Destination</th><th>Content</th><th>Result</th><th>Decision</th></tr></thead><tbody>
        {data.history.map((row,i) => <tr key={row.time + '-' + i}><td>{new Date(row.time).toLocaleTimeString()}</td><td>{row.platform}</td>
          <td>{row.kind}</td><td>{row.result}{row.reason && <small>{row.reason}</small>}</td><td>{row.allowed ? 'Allowed' : 'Blocked'}</td></tr>)}</tbody></table>}</section>
  </main>;
}
createRoot(document.getElementById('root')!).render(<Dashboard/>);
