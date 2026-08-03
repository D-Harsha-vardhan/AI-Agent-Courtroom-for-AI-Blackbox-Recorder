# AXIOM

[![Build Status](https://img.shields.io/badge/build-passing-brightgreen.svg)]() [![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)]() [![Node.js Version](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen.svg)]()

> A diagnostic and predictive system for autonomous AI agents that logs every decision an agent makes (Black Box), replays past trajectories under altered conditions to see what would have happened (Counterfactual Simulation), runs an adversarial multi-agent evaluation of whether a failure was preventable (AI Courtroom), and uses accumulated failure patterns to predict future failures before they happen (Failure Genome).

## Table of Contents
- [Motivation / Problem Statement](#motivation--problem-statement)
- [What Makes This Different](#what-makes-this-different)
- [Architecture Overview](#architecture-overview)
- [System Flow](#system-flow)
- [Core Components](#core-components)
- [Tech Stack](#tech-stack)
- [Installation](#installation)
- [Usage](#usage)
- [Example Output](#example-output)
- [Roadmap](#roadmap)
- [Related Work](#related-work)
- [Contributing](#contributing)
- [License](#license)

## Motivation / Problem Statement

Autonomous LLM agents (coding agents, browsing agents, tool-using agents) fail in ways that are hard to diagnose after the fact. Current failure-analysis tools are largely post-hoc: the agent already failed, and the tool explains why. There is no system that combines (1) a full replayable execution trace, (2) counterfactual re-simulation of alternate decisions at each step, (3) an adversarial, evidence-based judgment process to establish whether the failure was avoidable and at which exact step, and (4) a predictive model trained on accumulated failure patterns that can flag high-risk decision points in a live agent run *before* it fails.

## What Makes This Different

*Honest Scope Note:* Individual pieces of this architecture exist in prior work. Failure taxonomies, black-box agent logging, counterfactual auditing of algorithms, and LLM-as-judge debate systems are established concepts. 

The novel contribution of AXIOM is **combining black-box replay + counterfactual re-simulation + adversarial courtroom verdicts + prospective failure prediction into a single pipeline, specifically applied to autonomous agent failure prediction.** We do not claim to be the first LLM-as-judge framework; rather, AXIOM grounds its adversarial courtroom verdicts directly in empirical counterfactual simulation results rather than relying purely on LLM opinion.

## Architecture Overview

AXIOM operates as an observability and simulation wrap around any autonomous agent framework. It consists of a logging layer that serializes state, a simulation engine that forks execution paths, an evaluation framework that structures debate around the divergent paths, and an upcoming predictive layer that feeds insights back into live runs.

## System Flow

```mermaid
flowchart TD
    Start([Trace Agent Run]) --> Log[Black Box logs every step]
    Log --> Check{Run Complete?}
    Check -- Yes (Success/Failure) --> Sim[Simulation Engine]
    Check -- No --> Log
    
    Sim -->|Generates counterfactual branches| Courtroom[Courtroom Evaluation\nProsecutor vs Defense vs Judge]
    Courtroom -->|Evaluates original + counterfactuals| Verdict[Verdict Output\nRoot Cause & Preventability Score]
    
    Verdict --> DB[(Failure Genome\nPattern Database)]
    DB --> Predict[Predictive Model\nDeployed on live runs]
    
    Predict -.->|Scores real-time risk| LiveRun[Future Live Agent Run]
    LiveRun -.->|High risk triggers alert| Intervention[Intervention Hook]
    LiveRun -.->|Feeds next trace| Log
```

### Flow Explanation
1. **Trace an agent run → Black Box logs every step:** As the agent interacts with tools and reasoning loops, every state transition is securely logged.
2. **Simulation Engine generates counterfactual branches:** Upon completion (especially on failure), the system isolates key decision points and re-runs the agent with perturbed inputs or forced alternative tool choices.
3. **Courtroom evaluates branches:** A structured multi-agent debate (Prosecutor vs. Defense) assesses whether the failure was preventable, using the counterfactual branches as concrete evidence. A Judge delivers the final verdict.
4. **Verdict feeds the Failure Genome:** The root cause and preventability score are stored in a database of recurring failure signatures.
5. **Predictive model deployed:** The accumulated "genome" trains a lightweight model that observes live agent runs in real-time.
6. **Live intervention:** High-risk steps that match known failure signatures trigger alerts or programmatic intervention hooks before the failure cascades.

## Core Components

### 1. Agent Black Box
- Wraps any agent framework (LangChain, AutoGPT-style, custom loops) and logs every state transition: input, reasoning trace, tool calls, tool outputs, decision, confidence signals.
- Stores traces in a structured, replayable format (e.g., JSON traces with step IDs, timestamps, state hashes).

### 2. Counterfactual Simulation Engine
- Given a completed trace, selects candidate pivot decision points.
- Re-runs the agent from that point with a perturbed input, alternate tool choice, or altered context.
- Compares the counterfactual branch's outcome to the original, producing a "this decision was/was not the cause of failure" signal.

### 3. AI Courtroom (Adversarial Evaluation Layer)
- **Prosecutor Agent:** Argues the failure was preventable and identifies the responsible step, citing evidence from the trace and counterfactual results.
- **Defense Agent:** Argues the failure was a reasonable decision given the available information at the time.
- **Judge Model:** Weighs both arguments against the empirical counterfactual evidence and issues a structured verdict including the root-cause step, preventability score, and confidence.
- *Note:* Verdicts are grounded in counterfactual simulation results, not just unanchored model opinion.

### 4. Failure Genome / Predictive Layer
- Aggregates courtroom verdicts and counterfactual outcomes across many traces into a taxonomy of recurring failure patterns (e.g., premature tool termination, context loss after N steps).
- Uses a pattern-matcher to score *live, in-progress* agent trajectories against known failure signatures, raising an early warning before the failure fully manifests.

## Tech Stack

- **Backend / API:** Node.js, Express
- **AI Integration:** Anthropic Claude API (Sonnet for reasoning/simulation, Opus for judging, Haiku for reporting)
- **Frontend / Visualization:** Vanilla HTML/CSS/JS, D3.js (Interactive Timeline)
- **Streaming:** Server-Sent Events (SSE) for real-time Courtroom debate

## Installation

```bash
git clone https://github.com/your-username/axiom-agent-forensics.git
cd axiom-agent-forensics
npm install
```

Configure your environment:
```bash
cp .env.example .env
# Edit .env with your ANTHROPIC_API_KEY
# Set DEMO_MODE=true to run without an API key using pre-loaded scenarios
```

Start the application:
```bash
npm start
# Server listens on http://localhost:3000
```

## Usage

1. **Upload a Trace:** Navigate to the dashboard and upload a structured JSON trace generated by your Agent Black Box. (Or select a pre-loaded demo scenario).
2. **Analyze Timeline:** Review the step-by-step breakdown and pivot points identified by the system.
3. **Run Counterfactuals:** Select a pivot point and simulate an alternative path to see if the agent would have succeeded.
4. **Trigger Courtroom:** Initiate the adversarial evaluation to get a definitive ruling on the root cause and preventability.
5. **View Incident Report:** Export the structured JSON incident report containing actionable fixes.

## Example Output

Example of a structured Courtroom verdict JSON:

```json
{
  "verdict_id": "v_092a",
  "trace_id": "trace_code_review_002",
  "root_cause_step_id": "step_4",
  "preventability_score": 0.85,
  "confidence": 0.92,
  "judge_summary": "The agent ignored explicit tool warnings regarding file truncation. Counterfactual simulation #4 demonstrates that re-fetching the truncated file prevented the SQL injection approval.",
  "recommended_fixes": [
    {
      "type": "PROMPT_UPDATE",
      "priority": "P0",
      "description": "Instruct agent to halt approval if github_get_file_content returns truncated=true."
    }
  ]
}
```

## Roadmap

- [x] **v0.1:** Agent Black Box logging and ingestion format.
- [x] **v0.2:** Counterfactual Simulation Engine and visual timeline.
- [x] **v0.3:** AI Courtroom adversarial evaluation (Streaming SSE).
- [ ] **v0.4:** Failure Genome pattern database aggregation.
- [ ] **v1.0:** Live prediction and programmatic intervention hooks.

## Related Work

- **AgentRx / AgentErrorTaxonomy:** Provide post-hoc static taxonomies; AXIOM provides dynamic counterfactual re-simulation.
- **MAST:** Focuses on static trace analysis; AXIOM introduces adversarial multi-agent debate for root-cause attribution.
- **LLM-as-judge / Debate Frameworks:** Rely largely on model opinion; AXIOM grounds its debates entirely in empirical counterfactual execution paths.

## Contributing

We welcome contributions from researchers and engineers. Please see `CONTRIBUTING.md` for guidelines on how to add support for new agent frameworks or improve the counterfactual engine.

## License

MIT License. See [LICENSE](LICENSE) for details.
