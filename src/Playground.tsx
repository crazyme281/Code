import { useEffect, useRef, useState } from 'react';
import { Page } from './lib';

// Code runs in a worker inside a sandboxed iframe with the network blocked.
const runner = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:"><script>
const src='onmessage=e=>{const out=[],lines=e.data.stdin.split(String.fromCharCode(10));const show=a=>out.push(a.map(x=>typeof x==="object"?JSON.stringify(x):String(x)).join(" "));console.log=console.info=console.warn=console.error=(...a)=>show(a);let status="Finished",f;const t=performance.now();try{f=new Function("input",e.data.code)}catch(x){status="Compile error";show([x])}if(f)try{f(()=>lines.shift()||"")}catch(x){status="Runtime error";show([x])}postMessage({status,out:out.join(String.fromCharCode(10)),ms:Math.round(performance.now()-t)})}';
onmessage=e=>{const w=new Worker(URL.createObjectURL(new Blob([src])));const done=r=>{w.terminate();parent.postMessage(r,'*')};
const timer=setTimeout(()=>done({status:'Time limit exceeded',out:'',ms:5000}),5000);w.onmessage=m=>{clearTimeout(timer);done(m.data)};w.postMessage(e.data)}<\/script>`;
const starter = "// Read a line with input(), print with console.log()\nconst name = input() || 'CyberLab';\nconsole.log('Hello, ' + name);\n";

export function Playground() {
  const frame = useRef<HTMLIFrameElement>(null);
  const gutter = useRef<HTMLPreElement>(null);
  const [code, setCode] = useState(starter);
  const [stdin, setStdin] = useState('');
  const [result, setResult] = useState<{ status: string; out: string; ms: number } | null>(null);
  const [running, setRunning] = useState(false);
  useEffect(() => {
    const on = (e: MessageEvent) => { if (e.source === frame.current?.contentWindow) { setResult(e.data); setRunning(false); } };
    addEventListener('message', on);
    return () => removeEventListener('message', on);
  }, []);
  const run = () => { setResult(null); setRunning(true); frame.current?.contentWindow?.postMessage({ code, stdin }, '*'); };
  return <Page title="Code editor">
    <div className="ide">
      <div className="bar"><span>main.js · JavaScript</span>
        <button onClick={() => { setCode(starter); setStdin(''); setResult(null); }}>Reset</button>
        <button className="run" disabled={running} onClick={run}>▶ Run</button></div>
      <div className="editor">
        <pre className="gutter" ref={gutter}>{code.split('\n').map((_, i) => i + 1).join('\n') + '\n\n'}</pre>
        <textarea aria-label="Source code" spellCheck={false} autoCapitalize="off" autoCorrect="off" wrap="off" value={code}
          onChange={e => setCode(e.target.value)}
          onScroll={e => { if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop; }}
          onKeyDown={e => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); }
            if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); document.execCommand('insertText', false, '  '); }
          }} />
      </div>
      <div className="bar"><span>Input (stdin)</span></div>
      <textarea aria-label="Program input" rows={3} value={stdin} onChange={e => setStdin(e.target.value)} />
      <div className="bar"><span>Console</span><small role="status">{running ? 'Running…' : result ? `${result.status} · ${result.ms} ms` : 'Ready'}</small></div>
      <pre className="out">{result?.out}</pre>
    </div>
    <iframe ref={frame} sandbox="allow-scripts" srcDoc={runner} title="runner" hidden />
  </Page>;
}
