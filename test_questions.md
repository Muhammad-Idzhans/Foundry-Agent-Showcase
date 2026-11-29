# Foundry Agent Showcase — Demo & Test Questions Playbook

Use these questions during testing and live customer presentations to demonstrate **Single-Agent RAG with Citations**, **Multi-Agent Team Discussion (2 & 3 Agents Collaborating)**, and **Multilingual / Mixed-Language (`EN`, `BM`, `Mix`, `中文`, `தமிழ்`)** capabilities.

---

## A. Single-Agent Questions (Testing Each Specialist Individually)

### 1. Testing `knowledge-qna-agent` (Foundry IQ PDFs + Citations)

#### Question 1 — Mandatory Documents & Grant Disbursement Tranches
```text
What are the 5 mandatory supporting documents required to apply for the Technology Commercialisation Fund (TCF), and how is the grant disbursed?
```
- **Agents Triggered:** `Orchestrator` → `Knowledge Q&A`
- **Expected Grounded Answer:**
  - Lists the **5 mandatory PDF attachments** from `1_Technology_Commercialisation_Fund_TCF_Guidelines_2026.pdf`:
    1. Certified SSM incorporation documents (Form 9 / Section 17, Section 14, Shareholder Register showing ≥ 51% local equity)
    2. Audited Financial Statements for the latest 2 consecutive financial years
    3. Technical Validation & TRL-6 Proof Report
    4. Five-Year Commercialisation & Market Roadmap
    5. Intellectual Property (IP) Ownership Declaration (MyIPO receipt / license agreement)
  - Lists the **3 disbursement tranches:** **40%** upon signing agreement, **40%** at Mid-Term Pilot Milestone (Month 12), and **20%** upon Final Commercialisation & Audit Report completion, with clickable `[1]` citation pills.

#### Question 2 — Appeal Rules & Quarterly Progress Reports
```text
If our grant application is rejected, what is the appeal deadline and procedure? Also, when are quarterly progress reports due?
```
- **Agents Triggered:** `Orchestrator` → `Knowledge Q&A`
- **Expected Grounded Answer:**
  - Rejected applicants may submit an official appeal within **30 calendar days** from notification by uploading a *Revised Technical Justification Form* in the eDana / IFIS portal (`2_Applied_Innovation_and_RD_Grant_Manual_2026.pdf`).
  - Active grant recipients must submit Quarterly Technical & Financial Progress Reports by the **10th day of the new quarter** (missing 2 consecutive reports triggers automatic disbursement suspension).

---

### 2. Testing `eligibility-checker-agent` (Structured Business Rules)

#### Question 3 — Startup Profile vs. Eligibility Rules
```text
We are a Malaysian AI startup incorporated 8 months ago with 3 full-time employees, 70% local equity, RM 400,000 annual revenue, and a TRL-3 proof-of-concept. Which grant are we eligible for, and why don't we qualify for TCF-2026?
```
- **Agents Triggered:** `Orchestrator` → `Eligibility Checker`
- **Expected Grounded Answer:**
  - **Eligible For:** **`START-2026` (Early-Stage Startup Catalyst Grant — up to RM 500,000, 100% grant with zero matching required)** because company age is between 0.5 and 3.0 years, local equity ≥ 51%, revenue ≤ RM 5M, employees ≥ 2, and TRL ≥ 3 (`4_Grant_Catalogue_and_Eligibility_Business_Rules_2026.pdf`).
  - **Not Eligible For `TCF-2026`:** Fails Company Age (requires ≥ 2.0 years), Minimum Employees (requires ≥ 10), Minimum Annual Revenue (requires ≥ RM 500,000), and TRL Level (requires ≥ TRL-6).

---

### 3. Testing `service-navigator-agent` (Agency Websites & Portals)

#### Question 4 — Finding the Right Agency & Website Portal
```text
Which agency and official website should we visit if we want to test an autonomous drone prototype in a regulatory sandbox versus applying for semiconductor R&D lab testing?
```
- **Agents Triggered:** `Orchestrator` → `Service Navigator`
- **Expected Grounded Answer:**
  - **Autonomous Drone / Regulatory Sandbox Testing:** **MRANTI (`https://www.mranti.my`)** — manages the National Technology & Innovation Sandbox (NTIS), drone testing zones, and living labs (`5_Agency_Service_Directory_and_Portal_Navigator_2026.pdf`).
  - **Semiconductor R&D Lab Testing & TRL Certification:** **MIMOS Berhad (`https://www.mimos.my`)** — National Applied R&D Centre providing semiconductor/microelectronics lab testing and `DEEP-2026` research partnerships.

---

## B. Multi-Agent Team Discussion Questions (2 & 3 Agents Collaborating)

These questions showcase the **Iterative Multi-Agent Orchestration Loop**, where the audience watches the **Orchestrator** consult multiple specialist agents across rounds in the right-side **Multi-Agent Live View**.

### 4. Two-Agent Collaboration (`Eligibility Checker` → `Knowledge Q&A`)

#### Question 5 — Eligibility Check + Non-Eligible Budget Rules
```text
Our robotics SME has been operating for 3 years with 14 employees, 65% Malaysian equity, RM 4.2M revenue, and a TRL-6 prototype. First check which grants we qualify for and their maximum funding amounts, and then list the exact non-eligible expenses we must avoid in our budget proposal.
```
- **What Happens in Multi-Agent Live View:**
  1. **Round 1 (`Orchestrator` → `Eligibility Checker`):** Evaluates the 3-year robotics SME profile → confirms eligibility for **`TCF-2026` (up to RM 3.5M)** and **`AIF-2026` (up to RM 1.5M)**.
  2. **Round 2 (`Orchestrator` → `Knowledge Q&A`):** Asks `knowledge-qna-agent` for the non-eligible expense rules → retrieves Section 3 of `1_Technology_Commercialisation_Fund_TCF_Guidelines_2026.pdf` (land/buildings/office renovations, routine administrative overheads/utilities/vehicles, loan repayments, and directors' bonuses).
  3. **Final Synthesis (`Orchestrator`):** Combines both specialist outputs into one complete answer with citations.

---

### 5. All Three Specialist Agents Collaborating (`Eligibility Checker` → `Knowledge Q&A` → `Service Navigator`)

#### Question 6 — Full End-to-End Assessment (Eligibility + Documents/SLA + Agency Portal)
```text
We are a 4-year-old Malaysian semiconductor company (60% local equity, 25 staff, TRL-5) partnering with Universiti Malaya. Check which RM 5 million grant we qualify for, tell us the mandatory documents and evaluation SLA timeline, and provide the exact agency and online portal URL where we submit the application.
```
- **What Happens in Multi-Agent Live View:**
  1. **Round 1 (`Eligibility Checker`):** Matches **`DEEP-2026` (National Deep-Tech Consortium Grant — up to RM 5,000,000, up to 36 months)** since company age ≥ 3 years, local equity ≥ 60%, and includes a local university co-research partner.
  2. **Round 2 (`Knowledge Q&A`):** Retrieves the mandatory supporting documents and the **14 working days screening + 21 working days Technical Pitch Panel SLA**.
  3. **Round 3 (`Service Navigator`):** Identifies **MIMOS & Strategic R&D Division** and the central online portal **eDana / IFIS (`https://edana.mosti.gov.my`, Status: OPERATIONAL)**.

---

## C. Multilingual & Mixed-Language ("Manglish") Questions

### 6. Mixed Bahasa Melayu + English (Code-Switching)

#### Question 7 — Mixed BM/EN Multi-Agent Query
```text
Hi, syarikat startup AI saya baru daftar SSM 1.5 tahun lepas, ada 6 pekerja tempatan dan prototype tahap TRL-4. Boleh check geran apa yang kami layak, berapa percent matching grant, and which online portal we need to login to apply?
```
- **Agents Triggered:** `Orchestrator` → `Eligibility Checker` → `Service Navigator`
- **Expected Grounded Answer:** Confirms eligibility for **`AIF-2026` (Applied Innovation Fund — up to RM 1.5M, 90% grant coverage for startups < 3 years old)** and **`START-2026` (up to RM 500k, 100% grant)**, and directs them to **`https://edana.mosti.gov.my`** and **`https://www.cradle.com.my`**.

---

### 7. Pure Bahasa Melayu (Great for Mic Speech-to-Text or Live Voice)

#### Question 8 — Bahasa Melayu FAQ & Multiple Grant Rule
```text
Apakah syarat kelayakan utama untuk memohon dana pengkomersialan teknologi, dan bolehkah syarikat kami memohon dua geran berbeza pada masa yang sama?
```
- **Agents Triggered:** `Orchestrator` → `Knowledge Q&A`
- **Expected Grounded Answer:** Explains the SSM registration, ≥ 51% local equity, and ≤ RM 50M annual revenue rules, and confirms from `3_Digital_Service_Delivery_and_FAQ_Handbook_2026.pdf` (Soalan S4) that a company **can apply for up to two (2) different grant programmes simultaneously** provided there is no overlapping project scope or double funding.

---

### 8. Chinese (`中文`) & Tamil (`தமிழ்`) Questions

#### Question 9 — Chinese (`中文`)
```text
我们是一家成立3年的马来西亚本地科技公司，拥有12名员工和TRL-6原型。请问我们可以申请最高多少金额的商业化基金（TCF）？需要提交哪些文件？
```
- **Agents Triggered:** `Orchestrator` → `Eligibility Checker` → `Knowledge Q&A`

#### Question 10 — Tamil (`தமிழ்`)
```text
எங்கள் தொழில்நுட்ப நிறுவனத்திற்கு TCF நிதிக்கு விண்ணப்பிக்க என்னென்ன ஆவணங்கள் தேவை மற்றும் எந்த இணையதளத்தில் விண்ணப்பிக்க வேண்டும்?
```
- **Agents Triggered:** `Orchestrator` → `Knowledge Q&A` → `Service Navigator`
