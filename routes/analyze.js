const router = require('express').Router();
const { analyzeTrace } = require('../services/claude');
router.post('/', async (req, res) => {
  try {
    const analysis = await analyzeTrace(req.body);
    res.json({ success: true, trace_id: req.body.id, analysis });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
module.exports = router;
