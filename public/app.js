// AXIOM Frontend — app.js

const state = { trace: null, analysis: null, counterfactual: null, courtroom: { prosecutor:'', defense:'', judge:'' }, report: null };

// ── Router ────────────────────────────────────
function navigateTo(name) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  const v = document.getElementById(`view-${name}`);
  if (v) { v.classList.add('active'); window.scrollTo({ top:0, behavior:'smooth' }); }
  const b = document.querySelector(`.nav-btn[data-view="${name}"]`);
  if (b) b.classList.add('active');
}

document.querySelectorAll('.nav-btn').forEach(b => b.addEventListener('click', () => navigateTo(b.dataset.view)));
document.getElementById('logo-btn').addEventListener('click', () => navigateTo('home'));

// ── Toast / Status ────────────────────────────
function toast(msg, dur=3000) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), dur);
}
function setStatus(txt) { document.getElementById('status-text').textContent = txt; }

// ── API ───────────────────────────────────────
async function api(path, body) {
  const r = await fetch(path, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body) });
  if (!r.ok) { const e = await r.json().catch(()=>({error:r.statusText})); throw new Error(e.error||'Request failed'); }
  return r.json();
}

// ── Load Demo Traces & Trace ID ──────────────────────────
async function loadDemoTraces() {
  try {
    const traces = await fetch('/api/demo-traces').then(r=>r.json());
    const c = document.getElementById('trace-cards');
    c.innerHTML = '';
    const badge = document.querySelector('.section-badge');
    if (badge) badge.innerHTML = `<span class="live-dot"></span><span>${traces.length} trace${traces.length !== 1 ? 's' : ''} available</span>`;
    traces.forEach(t => {
      const card = document.createElement('div');
      card.className = 'trace-card';
      card.innerHTML = `
        <div class="tc-hdr"><span class="tc-name">${t.name}</span><span class="tc-badge">${t.outcome}</span></div>
        <p class="tc-task">${t.task}</p>
        <div class="tc-meta">
          <span style="font-family:'JetBrains Mono',monospace;font-size:11px;">🆔 ${(t.id||t.filename).slice(0,16)}…</span>
          <span>⚡ ${t.steps_count} steps</span>
        </div>
        <div class="tc-cta">Investigate this failure →</div>`;
      card.addEventListener('click', () => loadTraceById(t.id || t.filename));
      c.appendChild(card);
    });
  } catch { document.getElementById('trace-cards').innerHTML = '<p style="color:var(--text-muted)">Server not running. Run: node server.js</p>'; }
}

async function loadTrace(filename) {
  return loadTraceById(filename);
}

async function loadTraceById(id) {
  if (!id || !id.trim()) {
    toast('⚠️ Please enter a Trace ID');
    return;
  }
  const cleanId = id.trim();
  try {
    setStatus('Loading Trace...');
    toast(`🔍 Loading Trace ID: ${cleanId}`);
    const trace = await fetch(`/api/trace/${encodeURIComponent(cleanId)}`).then(r => {
      if (!r.ok) throw new Error('Trace not found');
      return r.json();
    });
    state.trace = trace;
    const input = document.getElementById('trace-id-input');
    if (input) input.value = trace.id || cleanId;
    await runAnalysis(trace);
  } catch(e) { setStatus('Error'); toast('❌ '+e.message); }
}

// ── Analysis ──────────────────────────────────
async function runAnalysis(trace) {
  try {
    setStatus('Analyzing...');
    toast('🔍 Running Black Box analysis...');
    const result = await api('/api/analyze', trace);
    state.analysis = result.analysis;
    renderAnalysis(trace, result.analysis);
    navigateTo('analyze');
    setStatus('Ready');
    toast('✅ Decision timeline ready');
  } catch(e) { setStatus('Error'); toast('❌ '+e.message); }
}

function renderAnalysis(trace, a) {
  document.getElementById('analyze-sub').textContent = `${trace.agent_name} — ${trace.task.slice(0,80)}...`;
  document.getElementById('run-replay-btn').disabled = false;
  document.getElementById('open-courtroom-btn').disabled = false;
  document.getElementById('val-pattern').textContent = a.failure_pattern?.replace(/_/g,' ') || '—';
  document.getElementById('val-severity').textContent = a.severity || '—';
  const pivots = (a.decision_analysis||[]).filter(d=>d.is_pivot_point).length;
  document.getElementById('val-pivots').textContent = pivots;
  document.getElementById('val-roots').textContent = a.root_causes?.length || 0;
  const sc = {CRITICAL:'var(--crimson)',HIGH:'var(--amber)',MEDIUM:'var(--amber)',LOW:'var(--emerald)'};
  document.getElementById('val-severity').style.color = sc[a.severity]||'var(--text-primary)';
  renderTree(trace, a);
  renderSteps(trace, a);
  renderRootCauses(a);
  populatePivots(trace, a);
}

// ── Decision Tree ─────────────────────────────
function renderTree(trace, analysis) {
  const container = document.getElementById('tree-container');
  container.innerHTML = '';
  const steps = trace.steps;
  const W = container.clientWidth || 480;
  const stepH = 58;
  const H = steps.length * stepH + 80;
  const svg = d3.select(container).append('svg').attr('width', W).attr('height', H);
  const g = svg.append('g').attr('transform','translate(0,40)');
  const cx = W/2;

  steps.forEach((step, i) => {
    const da = (analysis.decision_analysis||[]).find(d=>d.step_id===step.id);
    const y = i * stepH;
    const color = da?.decision_quality==='CRITICAL_ERROR' ? '#f87171' :
                  da?.decision_quality==='POOR'           ? '#fbbf24' :
                  da?.decision_quality==='QUESTIONABLE'   ? '#fbbf24' :
                  da?.decision_quality==='GOOD'           ? '#34d399' : '#6c7bf7';
    if (i < steps.length-1) {
      g.append('line').attr('x1',cx).attr('y1',y+16).attr('x2',cx).attr('y2',y+stepH)
        .attr('stroke', color).attr('stroke-width',1.5).attr('opacity',0.4)
        .attr('stroke-dasharray', da?.is_pivot_point ? '4,3' : 'none');
    }
    const ng = g.append('g').attr('transform',`translate(${cx},${y})`).style('cursor','pointer')
      .on('click', () => showModal(step, da));

    if (da?.is_pivot_point || da?.decision_quality==='CRITICAL_ERROR') {
      ng.append('circle').attr('r',20).attr('fill',color).attr('opacity',0.12);
    }
    ng.append('circle').attr('r',14).attr('fill','rgba(6,6,17,0.9)').attr('stroke',color).attr('stroke-width', da?.is_pivot_point?2.5:1.8);
    ng.append('text').attr('text-anchor','middle').attr('dominant-baseline','middle').attr('fill',color)
      .attr('font-size','10').attr('font-weight','700').attr('font-family','Inter,sans-serif').text(i+1);
    ng.append('text').attr('x',22).attr('dominant-baseline','middle')
      .attr('fill', da?.decision_quality==='CRITICAL_ERROR'?'#f87171': da?.is_pivot_point?'#fbbf24':'#94a3b8')
      .attr('font-size','11').attr('font-family','Inter,sans-serif')
      .text(() => (step.content||(step.tool?`Tool: ${step.tool}`:step.type)||'').slice(0, Math.floor((W/2-36)/6.5)));
    if (da?.is_pivot_point) {
      ng.append('text').attr('x',-22).attr('dominant-baseline','middle').attr('text-anchor','end')
        .attr('fill','#fbbf24').attr('font-size','14').text('🎯');
    }
  });

  const oy = steps.length * stepH;
  const oc = trace.outcome==='FAILED' ? '#f87171' : '#34d399';
  const og = g.append('g').attr('transform',`translate(${cx},${oy})`);
  og.append('rect').attr('x',-44).attr('y',-13).attr('width',88).attr('height',26).attr('rx',13)
    .attr('fill', trace.outcome==='FAILED'?'rgba(248,113,113,0.08)':'rgba(52,211,153,0.08)').attr('stroke',oc).attr('stroke-width',1.8);
  og.append('text').attr('text-anchor','middle').attr('dominant-baseline','middle')
    .attr('fill',oc).attr('font-size','11').attr('font-weight','700').attr('font-family','Inter,sans-serif')
    .text(trace.outcome==='FAILED'?'❌ FAILED':'✅ SUCCESS');
}

// ── Step List ─────────────────────────────────
function renderSteps(trace, analysis) {
  const list = document.getElementById('steps-list');
  list.innerHTML = '';
  trace.steps.forEach(step => {
    const da = (analysis.decision_analysis||[]).find(d=>d.step_id===step.id);
    const qClass = {GOOD:'sn-good',QUESTIONABLE:'sn-q',POOR:'sn-poor',CRITICAL_ERROR:'sn-crit'}[da?.decision_quality]||'sn-good';
    const barColor = {GOOD:'var(--emerald)',QUESTIONABLE:'var(--amber)',POOR:'var(--amber)',CRITICAL_ERROR:'var(--crimson)'}[da?.decision_quality]||'var(--indigo-light)';
    const preview = step.content||(step.tool?`${step.tool}(${JSON.stringify(step.args||{}).slice(0,35)}...)`:step.type)||'';
    const el = document.createElement('div');
    el.className = `step-item ${da?.is_pivot_point?'step-pivot':''} ${da?.decision_quality==='CRITICAL_ERROR'?'step-critical':''}`;
    el.innerHTML = `<div class="step-num ${qClass}">${step.index}</div><div class="step-body"><div class="step-type">${step.type}${da?.is_pivot_point?' 🎯':''}</div><div class="step-preview">${preview.slice(0,80)}</div><div class="causal-bar"><div class="causal-fill" style="width:${(da?.causal_weight||0)*100}%;background:${barColor}"></div></div></div>`;
    el.addEventListener('click', () => showModal(step, da));
    list.appendChild(el);
  });
}

// ── Root Causes ───────────────────────────────
function renderRootCauses(a) {
  const card = document.getElementById('root-causes-card');
  const list = document.getElementById('root-causes-list');
  if (!a.root_causes?.length) { card.style.display='none'; return; }
  card.style.display='block'; list.innerHTML='';
  a.root_causes.forEach((rc,i) => {
    const el = document.createElement('div');
    el.className = 'rc-item';
    el.innerHTML = `<div class="rc-rank">${i+1}</div><div><div class="rc-cause">${rc.cause}</div><div class="rc-meta"><span class="rc-cat">${rc.category}</span><span class="rc-conf">Confidence: ${Math.round(rc.confidence*100)}%</span></div></div>`;
    list.appendChild(el);
  });
}

// ── Modal ─────────────────────────────────────
function showModal(step, da) {
  const qColor = {GOOD:'var(--emerald)',QUESTIONABLE:'var(--amber)',POOR:'var(--amber)',CRITICAL_ERROR:'var(--crimson)'}[da?.decision_quality]||'var(--text-muted)';
  let toolHtml = '';
  if (step.type==='tool_call') {
    toolHtml = `<div class="modal-code">${step.tool}(\n${JSON.stringify(step.args||{},null,2)}\n)</div>`;
    if (step.result) toolHtml += `<div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--text-muted);margin-bottom:6px">Result</div><div class="modal-code">${JSON.stringify(step.result,null,2)}</div>`;
  }
  document.getElementById('modal-body').innerHTML = `
    <div class="modal-type">${step.type}</div>
    <div class="modal-id">${step.id} · ${step.timestamp}</div>
    ${step.content?`<div class="modal-content-box">${step.content}</div>`:''}
    ${toolHtml}
    ${da?`<div style="display:flex;gap:9px;align-items:center;margin-bottom:10px;flex-wrap:wrap"><span style="font-size:12px;font-weight:700;color:${qColor}">${da.decision_quality}</span>${da.is_pivot_point?'<span class="chip chip-violet" style="font-size:10px">🎯 Pivot Point</span>':''}<span style="font-size:11px;color:var(--text-muted)">Causal: ${Math.round((da.causal_weight||0)*100)}%</span></div>${da.reasoning?`<div style="font-size:12px;color:var(--text-secondary);line-height:1.65;margin-bottom:10px">${da.reasoning}</div>`:''}`:''}
    ${step.error?`<div class="modal-error">⚠️ ${step.error}</div>`:''}
    ${step.alternatives_considered?.length?`<div style="margin-top:12px"><div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--text-muted);margin-bottom:7px">Alternatives Considered</div>${step.alternatives_considered.map(a=>`<div style="font-size:11px;color:var(--text-muted);padding:5px;border-radius:6px;background:rgba(255,255,255,0.02);margin-bottom:4px">• ${a}</div>`).join('')}</div>`:''} `;
  document.getElementById('modal-bg').style.display='flex';
}

document.getElementById('modal-close').addEventListener('click', () => document.getElementById('modal-bg').style.display='none');
document.getElementById('modal-bg').addEventListener('click', e => { if(e.target===document.getElementById('modal-bg')) document.getElementById('modal-bg').style.display='none'; });

// ── Pivot Steps ───────────────────────────────
function populatePivots(trace, analysis) {
  const list = document.getElementById('pivot-steps-list');
  list.innerHTML='';
  const pivots = (analysis.decision_analysis||[]).filter(d=>d.is_pivot_point||d.decision_quality==='QUESTIONABLE'||d.decision_quality==='POOR'||d.decision_quality==='CRITICAL_ERROR');
  pivots.forEach(da => {
    const step = trace.steps.find(s=>s.id===da.step_id);
    if (!step) return;
    const btn = document.createElement('button');
    btn.className='pivot-btn'; btn.id=`pivot-${da.step_id}`;
    btn.innerHTML=`<span class="pivot-id">${da.step_id}</span><span class="pivot-desc">${(da.reasoning||step.content||'').slice(0,85)}...</span><span class="pivot-weight">⚡ ${Math.round(da.causal_weight*100)}% causal</span><button class="pivot-replay" id="replay-${da.step_id}">Replay →</button>`;
    btn.querySelector('.pivot-replay').addEventListener('click', e => { e.stopPropagation(); runCounterfactual(da.step_id); });
    list.appendChild(btn);
  });
  if (!pivots.length) list.innerHTML='<p style="color:var(--text-muted)">No pivot points found.</p>';
}

// ── Counterfactual ────────────────────────────
async function runCounterfactual(pivotStepId) {
  if (!state.trace) return toast('⚠️ Load a trace first');
  try {
    document.getElementById('cf-layout').style.display='none';
    document.getElementById('cf-insight').style.display='none';
    navigateTo('replay');
    setStatus('Simulating...');
    toast('♻️ Replaying alternative path...');
    document.querySelectorAll('.pivot-btn').forEach(b=>b.classList.remove('selected'));
    document.getElementById(`pivot-${pivotStepId}`)?.classList.add('selected');
    const result = await api('/api/replay', { trace: state.trace, pivot_step_id: pivotStepId });
    state.counterfactual = result.counterfactual;
    renderCF(state.trace, result.counterfactual, pivotStepId);
    setStatus('Ready');
    toast('✅ Counterfactual ready');
  } catch(e) { setStatus('Error'); toast('❌ '+e.message); }
}

function renderCF(trace, cf, pivotStepId) {
  document.getElementById('cf-layout').style.display='grid';
  const pivotIdx = trace.steps.findIndex(s=>s.id===pivotStepId);
  const orig = document.getElementById('cf-orig-steps');
  orig.innerHTML='';
  trace.steps.slice(Math.max(0,pivotIdx-1)).forEach((s,i) => {
    const div = document.createElement('div');
    div.className='cf-step cf-step-fail'; div.style.animationDelay=`${i*70}ms`;
    div.innerHTML=`<strong>${s.id===pivotStepId?'🎯 PIVOT: ':''}${s.id} · ${s.type}</strong>${s.content||(s.tool?`Tool: ${s.tool}`:'')}${s.error?`<br><span style="color:var(--crimson);font-size:10px">⚠️ ${s.error}</span>`:''}`;
    orig.appendChild(div);
  });
  const alt = document.getElementById('cf-alt-steps');
  alt.innerHTML='';
  cf.counterfactual_steps.forEach((s,i) => {
    const div = document.createElement('div');
    div.className='cf-step cf-step-ok'; div.style.animationDelay=`${i*100+400}ms`;
    div.innerHTML=`<strong>${s.step_id} · ${s.type}</strong>${s.content}`;
    alt.appendChild(div);
  });
  document.getElementById('cf-insight').style.display='flex';
  document.getElementById('cf-insight-text').textContent = cf.explanation;
  const pct = Math.round(cf.success_probability_increase*100);
  document.getElementById('score-num').textContent = `+${pct}%`;
  setTimeout(() => document.getElementById('score-fill').style.width=`${pct}%`, 200);
}

// ── Courtroom ─────────────────────────────────
async function startCourtroom() {
  if (!state.trace||!state.analysis) return toast('⚠️ Run analysis first');
  const btn = document.getElementById('start-court-btn');
  btn.disabled=true; btn.textContent='⚖️ In Session...';
  document.getElementById('verdict-box').style.display='none';
  ['prosecutor','defense','judge'].forEach(r => {
    document.getElementById(`text-${r}`).innerHTML='<span class="placeholder">Awaiting...</span>';
    document.getElementById(`status-${r}`).textContent='';
    state.courtroom[r]='';
  });
  document.getElementById('case-name').textContent=`Case: ${state.trace.agent_name} — ${state.trace.failure_reason?.slice(0,60)}...`;
  try {
    const res = await fetch('/api/courtroom', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ trace: state.trace, analysis: state.analysis }) });
    const reader = res.body.getReader(); const dec = new TextDecoder(); let buf=''; let cur=null;
    while(true) {
      const { done, value } = await reader.read(); if(done) break;
      buf += dec.decode(value, { stream:true });
      const lines = buf.split('\n'); buf = lines.pop();
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const data = JSON.parse(line.slice(6));
        if (data.type==='complete') { document.getElementById('verdict-box').style.display='block'; document.getElementById('gavel').classList.add('active'); btn.disabled=false; btn.textContent='▶ Begin Proceedings'; toast('⚖️ Verdict delivered'); break; }
        if (data.type==='start') { cur=data.role; setSpeaking(data.role,true); document.getElementById(`text-${data.role}`).innerHTML=''; }
        if (data.type==='token'&&cur===data.role) {
          const el=document.getElementById(`text-${data.role}`);
          el.querySelector('.cursor')?.remove();
          state.courtroom[data.role]+=data.text;
          el.textContent=state.courtroom[data.role];
          const c=document.createElement('span'); c.className='cursor'; el.appendChild(c);
        }
        if (data.type==='done') { const el=document.getElementById(`text-${data.role}`); el.querySelector('.cursor')?.remove(); setSpeaking(data.role,false); document.getElementById(`status-${data.role}`).textContent='✓ Complete'; }
      }
    }
  } catch(e) { toast('❌ '+e.message); btn.disabled=false; btn.textContent='▶ Begin Proceedings'; }
}

function setSpeaking(role, on) {
  const panel=document.getElementById(`panel-${role}`);
  const ring=document.getElementById(`ring-${role}`);
  const status=document.getElementById(`status-${role}`);
  if(on) { panel.classList.add('speaking'); ring.classList.add('speaking'); status.textContent='● Speaking...'; setStatus(`${role} speaking...`); }
  else { panel.classList.remove('speaking'); ring.classList.remove('speaking'); }
}

// ── Report ────────────────────────────────────
async function generateReport() {
  if (!state.trace||!state.analysis) return toast('⚠️ Run analysis first');
  navigateTo('report');
  document.getElementById('report-content').innerHTML='<div class="report-loading"><div class="spinner"></div><p>Generating incident report...</p></div>';
  try {
    setStatus('Generating...');
    const result = await api('/api/report', { trace:state.trace, analysis:state.analysis, counterfactuals:state.counterfactual, courtroom:state.courtroom });
    state.report=result.report;
    renderReport(result.report);
    document.getElementById('report-id-label').textContent=result.report.report_id;
    setStatus('Ready'); toast('📋 Report generated');
  } catch(e) { setStatus('Error'); toast('❌ '+e.message); document.getElementById('report-content').innerHTML=`<p style="color:var(--crimson)">Failed: ${e.message}</p>`; }
}

function renderReport(r) {
  const pct=Math.round((r.prevention_score||0)*100);
  document.getElementById('report-content').innerHTML=`
    <div class="report-hdr">
      <div class="report-top"><span class="report-id-val">${r.report_id}</span><span class="sev-badge sev-${r.severity}">${r.severity}</span></div>
      <h2 class="report-title">${r.title}</h2>
      <p class="report-summary">${r.executive_summary}</p>
    </div>
    <div class="report-section"><div class="report-sec-title">Incident Timeline</div>${r.timeline.map(t=>`<div class="tl-item"><span class="tl-time">${t.time}</span><span class="tl-event ${t.event.includes('CRITICAL')||t.event.includes('PIVOT')?'crit':''}">${t.event}</span></div>`).join('')}</div>
    <div class="report-section"><div class="report-sec-title">Root Causes</div>${r.root_causes.map(rc=>`<div class="rc-item"><div class="rc-rank">${rc.rank}</div><div><div class="rc-cause">${rc.cause}</div><div class="rc-conf">Confidence: ${Math.round(rc.confidence*100)}%</div></div></div>`).join('')}</div>
    ${r.counterfactual_evidence?.length?`<div class="report-section"><div class="report-sec-title">Counterfactual Evidence</div>${r.counterfactual_evidence.map(e=>`<div style="padding:9px 12px;border-radius:8px;border:1px solid var(--border);margin-bottom:7px;font-size:12px;color:var(--text-secondary);background:rgba(255,255,255,0.02)">→ ${e}</div>`).join('')}</div>`:''}
    <div class="report-section"><div class="report-sec-title">Recommended Fixes</div>${r.recommended_fixes.map(f=>`<div class="fix-item"><span class="fix-p fix-p-${f.priority}">${f.priority}</span><span class="fix-type">${f.type}</span><span class="fix-text">${f.fix}</span><span class="fix-eff">~${Math.round(f.estimated_prevention_rate*100)}%</span></div>`).join('')}</div>
    <div class="report-section"><div class="report-sec-title">Prevention Score</div><div class="prevention-box"><div class="prevention-label">If all fixes applied, estimated failure prevention rate</div><div class="prevention-num">${pct}%</div><div class="prevention-sub">of similar failures would be prevented</div></div></div>`;
}

// ── Export ────────────────────────────────────
document.getElementById('export-btn').addEventListener('click', () => {
  if (!state.report) return toast('⚠️ Generate report first');
  const blob=new Blob([JSON.stringify(state.report,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob); const a=document.createElement('a');
  a.href=url; a.download=`${state.report.report_id}.json`; a.click(); URL.revokeObjectURL(url);
  toast('⬇ Exported');
});

// ── Event Bindings ────────────────────────────
document.getElementById('run-replay-btn').addEventListener('click', () => navigateTo('replay'));
document.getElementById('open-courtroom-btn').addEventListener('click', () => navigateTo('courtroom'));
document.getElementById('cf-to-courtroom-btn').addEventListener('click', () => navigateTo('courtroom'));
document.getElementById('start-court-btn').addEventListener('click', startCourtroom);
document.getElementById('to-report-btn').addEventListener('click', generateReport);


const traceIdInput = document.getElementById('trace-id-input');
const loadTraceIdBtn = document.getElementById('load-trace-id-btn');

if (loadTraceIdBtn && traceIdInput) {
  loadTraceIdBtn.addEventListener('click', () => {
    loadTraceById(traceIdInput.value);
  });
  traceIdInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') loadTraceById(traceIdInput.value);
  });
}

// ══════════════════════════════════════════════
// NEONE Visual Effects
// ══════════════════════════════════════════════

// ── Floating Particles ───────────────────────
function initParticles() {
  const container = document.getElementById('particles-container');
  if (!container) return;
  const count = Math.min(30, Math.floor(window.innerWidth / 50));
  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    p.style.left = `${Math.random() * 100}%`;
    p.style.top = `${Math.random() * 100}%`;
    p.style.width = `${1.5 + Math.random() * 2}px`;
    p.style.height = p.style.width;
    p.style.animationDuration = `${12 + Math.random() * 20}s`;
    p.style.animationDelay = `${Math.random() * 15}s`;
    p.style.opacity = `${0.15 + Math.random() * 0.35}`;
    container.appendChild(p);
  }
}

// ── Glowing Arc (Canvas) ─────────────────────
function initArc() {
  const canvas = document.getElementById('hero-arc-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
  }

  resize();
  window.addEventListener('resize', resize);

  let t = 0;
  function draw() {
    t += 0.003;
    const w = canvas.getBoundingClientRect().width;
    const h = canvas.getBoundingClientRect().height;
    ctx.clearRect(0, 0, w, h);

    // Large glowing crescent arc
    const cx = w / 2;
    const cy = h + 80;
    const radius = Math.min(w * 0.55, 450);

    // Outer glow
    const glowGrad = ctx.createRadialGradient(cx, cy - radius * 0.3, radius * 0.6, cx, cy - radius * 0.3, radius * 1.3);
    glowGrad.addColorStop(0, 'rgba(108, 123, 247, 0.03)');
    glowGrad.addColorStop(0.5, 'rgba(108, 123, 247, 0.015)');
    glowGrad.addColorStop(1, 'rgba(108, 123, 247, 0)');
    ctx.fillStyle = glowGrad;
    ctx.fillRect(0, 0, w, h);

    // Arc stroke
    ctx.beginPath();
    ctx.arc(cx, cy, radius, Math.PI + 0.3, 2 * Math.PI - 0.3);
    const arcGrad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy - radius);
    arcGrad.addColorStop(0, 'rgba(108, 123, 247, 0)');
    arcGrad.addColorStop(0.2, `rgba(108, 123, 247, ${0.25 + Math.sin(t * 2) * 0.08})`);
    arcGrad.addColorStop(0.5, `rgba(165, 180, 252, ${0.5 + Math.sin(t * 2) * 0.12})`);
    arcGrad.addColorStop(0.8, `rgba(108, 123, 247, ${0.25 + Math.sin(t * 2) * 0.08})`);
    arcGrad.addColorStop(1, 'rgba(108, 123, 247, 0)');
    ctx.strokeStyle = arcGrad;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Inner glow line
    ctx.beginPath();
    ctx.arc(cx, cy, radius, Math.PI + 0.5, 2 * Math.PI - 0.5);
    const innerGrad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy - radius);
    innerGrad.addColorStop(0, 'rgba(139, 92, 246, 0)');
    innerGrad.addColorStop(0.3, `rgba(139, 92, 246, ${0.15 + Math.sin(t * 3) * 0.05})`);
    innerGrad.addColorStop(0.5, `rgba(34, 211, 238, ${0.2 + Math.sin(t * 3) * 0.07})`);
    innerGrad.addColorStop(0.7, `rgba(139, 92, 246, ${0.15 + Math.sin(t * 3) * 0.05})`);
    innerGrad.addColorStop(1, 'rgba(139, 92, 246, 0)');
    ctx.strokeStyle = innerGrad;
    ctx.lineWidth = 3;
    ctx.shadowColor = 'rgba(108, 123, 247, 0.3)';
    ctx.shadowBlur = 20;
    ctx.stroke();
    ctx.shadowBlur = 0;

    requestAnimationFrame(draw);
  }

  draw();
}

// ── Scroll Reveal Animations ─────────────────
function initScrollReveal() {
  const elements = document.querySelectorAll('.trace-card, .summary-card, .stat, .card, .court-panel');
  if (!('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.style.opacity = '1';
        entry.target.style.transform = 'translateY(0)';
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });

  elements.forEach(el => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(20px)';
    el.style.transition = 'opacity 0.5s cubic-bezier(0.16, 1, 0.3, 1), transform 0.5s cubic-bezier(0.16, 1, 0.3, 1)';
    observer.observe(el);
  });
}

// ── Init ──────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  loadDemoTraces();

  // NEONE visual effects
  initParticles();
  initArc();
  setTimeout(initScrollReveal, 300);

  // Check URL query params for ?trace_id=... or ?id=...
  const params = new URLSearchParams(window.location.search);
  const traceIdParam = params.get('trace_id') || params.get('id');
  if (traceIdParam) {
    loadTraceById(traceIdParam);
  }

  console.log(
    '%cAXIOM %c— Agent Forensics Platform',
    'color:#a5b4fc;font-size:18px;font-weight:900;font-family:Outfit,sans-serif;',
    'color:#475569;font-size:14px;font-weight:400;'
  );
});
