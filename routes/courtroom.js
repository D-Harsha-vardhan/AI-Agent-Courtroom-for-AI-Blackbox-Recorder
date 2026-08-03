const router = require('express').Router();
const { streamCourtroomDebate } = require('../services/claude');
router.post('/', async (req, res) => {
  const { trace, analysis } = req.body;
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders();
  try {
    for await (const event of streamCourtroomDebate(trace, analysis)) {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    }
    res.write('data: {"type":"complete"}\n\n');
    res.end();
  } catch (e) {
    res.write(`data: ${JSON.stringify({ type: 'error', message: e.message })}\n\n`);
    res.end();
  }
});
module.exports = router;
