# Preliminary donor self-check review

**PENDING REVIEW.** Qualified donation-centre staff determine final donation suitability. The project has received no authorized medical approval for a questionnaire or decision rules.

| Area | Current implementation and evidence |
| --- | --- |
| Questions, answers and decision logic | The donor profile displays an unavailable notice and a medical disclaimer. There are no active questions, answer inputs, self-check model, scoring rules or results. No eligibility answers are collected. |
| Existing cooldown | The separate shared cooldown service calculates an administrative waiting period from a configured approved interval, a qualifying donation, and the Pakistan calendar date. It has no approved production default and is not medical clearance. The test interval is synthetic. Treatment of unconfirmed donations and confirmation authority are pending. |
| Technical checks completed | The Chromium rehearsal checks the unavailable notice. Backend donor-profile tests reject attempts to write answer fields and prevent unexpected stored medical fields from entering profile or search responses. Tests cover cooldown boundaries with fixture policy. |
| Medical and policy review | A qualified donation-centre reviewer must approve any future questions, wording and translations, acceptable responses, decision and referral rules, the interval and qualifying evidence, and any claims about suitability. The authorized pilot and privacy decision-makers must approve whether answers may be collected, who may access them, and retention and withdrawal handling. Named reviewers have not been provided. |
| Work after approval | Record a versioned approval. Implement only approved rules and minimal data, add authorization and privacy tests, and validate user wording and edge cases with the reviewer. Keep final suitability with qualified staff. |

Keep the existing unavailable state until approval and implementation. An authorized pilot decision must specify whether a pilot can proceed with the self-check disabled.
