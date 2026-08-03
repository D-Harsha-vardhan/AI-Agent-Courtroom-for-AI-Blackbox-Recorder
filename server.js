const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Demo traces endpoints
app.get('/api/demo-traces', (req, res) => {
  const dir = path.join(__dirname, 'data', 'demo-traces');
  if (!fs.existsSync(dir)) return res.json([]);
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
  const list = files.map(f => {
    try {
      const data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      return {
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
  const file = path.join(__dirname, 'data', 'demo-traces', req.params.filename);
  if (!fs.existsSync(file)) return res.status(404).json({ error: 'Trace not found' });
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    res.json(data);
  } catch(e) { res.status(500).json({ error: 'Failed to read trace file' }); }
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
