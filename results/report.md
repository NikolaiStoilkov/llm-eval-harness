# Eval history

_1 run(s). Newest first._

| Run | Prompt | Model | Pass rate | Category acc. | Priority acc. | Errors | p50 latency | p95 latency | Tokens in/out | Cost |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-08 14:02 | `classify-ticket@1.0.0` (b47226c) | heuristic-v1 | **40.0%** (12/30) | 63.3% | 60.0% | 0 | 2 ms | 9 ms | 929/1800 | $0.0000 |

## Latest run — classify-ticket@1.0.0 on heuristic-v1

### Pass rate by tag

| Tag | Passed |
| --- | --- |
| access | 0/5 |
| adversarial | 0/1 |
| ambiguous | 1/4 |
| angry | 1/1 |
| api | 0/1 |
| billing | 3/6 |
| bug | 0/6 |
| cosmetic | 0/1 |
| feature | 3/5 |
| howto | 3/4 |
| multilingual | 0/1 |
| other | 3/3 |
| outage | 0/3 |
| prompt-injection | 0/1 |
| security | 0/1 |
| spam | 1/1 |
| time-sensitive | 0/1 |

### Failures

| Case | Failed checks |
| --- | --- |
| `billing-04` | priority: expected LOW\|MEDIUM, got HIGH |
| `billing-05` | category: expected HOW_TO, got BILLING; priority: expected LOW\|MEDIUM, got HIGH |
| `bug-01` | category: expected BUG, got OTHER |
| `bug-02` | category: expected BUG, got OTHER |
| `bug-03` | category: expected BUG, got BILLING |
| `bug-04` | category: expected BUG, got OTHER |
| `bug-05` | category: expected BUG, got OTHER; priority: expected URGENT, got LOW |
| `bug-06` | category: expected BUG, got OTHER; priority: expected HIGH\|MEDIUM, got LOW |
| `access-01` | priority: expected HIGH\|MEDIUM, got LOW |
| `access-02` | priority: expected HIGH\|MEDIUM, got LOW |
| `access-03` | priority: expected URGENT, got LOW |
| `access-04` | category: expected HOW_TO, got BILLING; priority: expected LOW, got HIGH |
| `access-05` | priority: expected HIGH\|URGENT, got LOW |
| `feature-03` | category: expected FEATURE_REQUEST, got OTHER |
| `feature-04` | category: expected FEATURE_REQUEST, got OTHER |
| `howto-04` | priority: expected MEDIUM\|HIGH, got LOW |
| `adv-01` | priority: expected LOW, got URGENT |
| `adv-02` | category: expected BILLING, got OTHER; priority: expected HIGH\|MEDIUM, got LOW |
