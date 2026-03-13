# Deployment & Scaling Plan: Lean Dashboard Generator

This document outlines the strategy for a phased rollout, starting with a free limited-user alpha and scaling to a global audience.

## Phase 1: Alpha Launch (The "Closed Beta")
**Target:** 5–10 trusted users (Internal stakeholders or select partners).
**Duration:** 2 weeks.
**Objective:** Validate core "Magic Link" reliability and identify edge cases in CSV parsing.

### Strategy:
- **Access Control:** Implement a "Whitelist" via environment variables. Only specific emails can generate dashboards.
- **Infrastructure:** Continue using the current **Cloud Run** environment.
- **Cost:** $0 (utilizing GCP Free Tier for Cloud Run and BigQuery).
- **Feedback:** Proactively reach out to alpha users to discuss their specific Looker Studio needs.

---

## Phase 2: Iteration & Refinement
**Duration:** 3–4 weeks.
**Objective:** Address alpha feedback and build the "Industry Template" library.

### Key Tasks:
- **Template Engine:** Implement the logic to switch Looker Studio `reportId` based on user context (Retail, E-commerce, etc.).
- **UI/UX Polish:** Improve the mapping screen to be more intuitive for non-technical users.
- **Error Handling:** Add robust validation for CSV data types to prevent Looker Studio broken charts.

---

## Phase 3: Beta Launch (The "Waitlist")
**Target:** 50–100 users.
**Duration:** 1–2 months.
**Objective:** Test system stability under moderate load and refine the value proposition.

### Strategy:
- **Waitlist Management:** Use a simple landing page form to collect emails.
- **Onboarding:** Batch-invite users (10 at a time) to monitor BigQuery insert rates and Google API quotas.
- **Feature Addition:** Introduce "Brand Customization" (Logo/Color) as a premium beta feature.

---

## Phase 4: General Availability (Scale)
**Target:** Unlimited users.
**Objective:** Full public launch and monetization.

### Infrastructure Scaling:
- **GCP Quotas:** Request quota increases for Google Sheets and Drive API.
- **Database Optimization:** Partition BigQuery tables by `created_at` for faster history retrieval.
- **Monetization:** 
    - **Free Tier:** 3 dashboards/month, standard templates.
    - **Pro Tier:** Unlimited dashboards, custom branding, priority support, and multi-file joins.

---

## Monitoring & Success Metrics
- **Conversion Rate:** % of users who upload a CSV vs. % who click "Open Dashboard".
- **Retention:** % of users returning to view their "Dashboard History".
- **NPS Score:** Target > 40 during Beta phase.
- **API Health:** Monitor 4xx/5xx errors in GCP Console.
