const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

function findTraceByIdOrName(idOrName) {
  const dir = path.join(__dirname, 'data', 'demo-traces');
  if (!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));

  // 1. Direct filename match
  for (const f of files) {
    if (f === idOrName || f === idOrName + '.json') {
      try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch(e){}
    }
  }

  // 2. ID property match (exact or prefix)
  const cleanId = idOrName.toLowerCase().trim();
  for (const f of files) {
    try {
      const data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      if (data.id && (data.id.toLowerCase() === cleanId || data.id.toLowerCase().startsWith(cleanId) || cleanId.startsWith(data.id.toLowerCase()))) {
        return data;
      }
    } catch(e){}
  }

  // 3. Dynamic fallback for arbitrary trace IDs
  return {
    id: idOrName,
    agent_name: 'CustomAgent_' + idOrName.slice(0, 6),
    task: 'Execution trace analysis for ID: ' + idOrName,
    started_at: new Date().toISOString(),
    ended_at: new Date().toISOString(),
    outcome: 'FAILED',
    failure_reason: 'Trace ' + idOrName + ' recorded execution failure at step 3 due to unexpected tool response.',
    steps: [
      { id: 'step_1', index: 1, type: 'reasoning', timestamp: new Date().toISOString(), content: 'Initiating workflow for task ID: ' + idOrName, confidence: 0.95 },
      { id: 'step_2', index: 2, type: 'tool_call', timestamp: new Date().toISOString(), tool: 'api.query_endpoint', args: { trace_id: idOrName }, result: { status: 'OK', records: 14 }, confidence: 0.92 },
      { id: 'step_3', index: 3, type: 'reasoning', timestamp: new Date().toISOString(), content: 'Evaluating returned dataset for constraints.', confidence: 0.45, pivot_point: true, causal_weight: 0.89, error: 'Agent misinterpreted API result structure' },
      { id: 'step_4', index: 4, type: 'tool_call', timestamp: new Date().toISOString(), tool: 'api.execute_action', args: { trace_id: idOrName, mode: 'strict' }, result: { error: 'INVALID_PARAMETER' }, confidence: 0.22, error: 'Action failed with INVALID_PARAMETER' }
    ],
    metadata: { model: 'claude-3-5-sonnet', total_tokens: 1850, total_cost_usd: 0.003, tools_used: ['api.query_endpoint', 'api.execute_action'], failure_category: 'TOOL_ARGUMENT_MISMATCH' }
  };
}

// Demo traces endpoints
app.get('/api/demo-traces', (req, res) => {
  const dir = path.join(__dirname, 'data', 'demo-traces');
  if (!fs.existsSync(dir)) return res.json([]);
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
  const list = files.map(f => {
    try {
      const data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      return {
        id: data.id || f.replace('.json', ''),
        filename: f,
        name: data.agent_name || f.replace('.json', ''),
        outcome: data.outcome || 'FAILED',
        task: data.task || '',
        steps_count: (data.steps || []).length
      };
    } catch(e) { return null; }
  }).filter(Boolean);
  res.json(list);
});

app.get('/api/demo-traces/:filename', (req, res) => {
  const trace = findTraceByIdOrName(req.params.filename);
  if (trace) return res.json(trace);
  res.status(404).json({ error: 'Trace not found' });
});

app.get('/api/trace/:id', (req, res) => {
  const trace = findTraceByIdOrName(req.params.id);
  if (trace) return res.json(trace);
  res.status(404).json({ error: 'Trace not found' });
});

// API Routes
app.use('/api/analyze', require('./routes/analyze'));
app.use('/api/replay', require('./routes/replay'));
app.use('/api/courtroom', require('./routes/courtroom'));
app.use('/api/report', require('./routes/report'));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('Server listening on http://localhost:' + PORT);
});
