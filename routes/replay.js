const router = require('express').Router();
const { generateCounterfactual } = require('../services/claude');
router.post('/', async (req, res) => {
  try {
    const { trace, pivot_step_id, alternative_decision } = req.body;
    const counterfactual = await generateCounterfactual(trace, pivot_step_id, alternative_decision);
    res.json({ success: true, counterfactual });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
module.exports = router;
