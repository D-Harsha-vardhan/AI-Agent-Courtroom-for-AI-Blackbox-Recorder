const router = require('express').Router();
const { generateReport } = require('../services/claude');
router.post('/', async (req, res) => {
  try {
    const { trace, analysis, counterfactuals, courtroom } = req.body;
    const report = await generateReport(trace, analysis, counterfactuals, courtroom);
    res.json({ success: true, report });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
module.exports = router;
