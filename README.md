# Foundry Agent Showcase — Reusable Multi-Agent & Voice AI Demo Platform

An interactive, reusable **Multi-Agent & Voice AI Showcase** powered by **Microsoft Foundry**, **Foundry IQ (Unified RAG)**, **Azure SQL Database**, **Azure Speech Service**, and **Foundry Voice Live**.

Designed as a general-purpose customer demonstration platform for **Microsoft Foundry Agent Service**, featuring real-time multi-agent collaboration, grounded document citations, deterministic business-rule eligibility checking, service/portal navigation, and multilingual voice interaction (**English, Bahasa Melayu, Manglish/Mixed, Chinese `中文`, and Tamil `தமிழ்`**).

> **Included Demo Use Case:** The showcase comes pre-loaded with a **Public Sector Technology Grant & Innovation Services** dataset (guidelines, SQL eligibility rules, and agency portals) and can be easily adapted for any future client or industry demo simply by swapping the Foundry IQ knowledge sources, SQL rules, or `.env.local` agent references.

---

## 📸 Screenshots & Visual Walkthrough

> **Note:** Replace the placeholder paths below (e.g., `docs/images/...`) with your actual screenshots.

### 1. System Architecture Diagram
![Architecture Diagram Placeholder](media/01-architecture-diagram.png)
*Placeholder: High-level 3-layer architecture (Channel/Application Layer → Microsoft Foundry AI Orchestration Layer → Knowledge & Data Layer).*

### 2. Landing Screen & Multilingual Switcher
![Landing Screen Placeholder](media/02-landing-screen.png)
*Placeholder: Centered start screen with quick-start sample prompts, language selector (`Mix / Auto`, `EN`, `BM`, `中文`, `தமிழ்`), dark/light mode toggle, and the Multi-Agent Live View drawer.*

### 3. Grounded RAG with Interactive Citations (`Knowledge Q&A Agent`)
![RAG Citations Placeholder](media/03-rag-citations.png)
*Placeholder: Assistant response showing clickable `[1]` citation pills expanded to reveal the exact document title and verified snippet from Foundry IQ.*

### 4. Multi-Agent Team Discussion (`Multi-Agent Live View`)
![Multi-Agent Collaboration Placeholder](media/04-multi-agent-collaboration.png)
*Placeholder: The right-side Multi-Agent Live View lighting up across rounds as the Orchestrator consults `Eligibility Checker`, `Knowledge Q&A`, and `Service Navigator` sequentially.*

### 5. Real-Time Two-Way Voice AI (`Foundry Voice Live`)
![Foundry Voice Live Placeholder](media/05-live-voice-dock.png)
*Placeholder: Bottom Aurora Live Voice dock streaming real-time speech transcripts, supporting mid-sentence barge-in interruption and live specialist agent tool calls.*

---

## ✨ Key Capabilities

1. **Iterative Multi-Agent Orchestration (Up to 3 Rounds per Query)**
   - A central **Foundry Orchestrator Agent** evaluates user intent, delegates targeted sub-questions to up to three specialist agents across multiple rounds, shares intermediate findings between agents, and synthesizes a unified response.
   - The **Multi-Agent Live View** panel visualizes active routing (`Working` → `✓ Active`) and displays the exact question asked to each specialist in real time.

2. **Unified RAG with Clickable Citations (`Foundry IQ`)**
   - Grounded in official 2026 grant guidelines, manuals, and bilingual FAQ handbooks indexed in **Foundry IQ**.
   - Inline citation badges (`[1]`, `[2]`) expand on click to show the source PDF/portal title and verified text excerpt.

3. **Deterministic Funding & Eligibility Checker (`Azure SQL + Foundry IQ`)**
   - Matches company profiles (SSM registration age, Malaysian equity %, annual revenue, employee headcount, TRL level, and university co-research partnership) against structured grant business rules (`TCF-2026`, `AIF-2026`, `START-2026`, `GREEN-2026`, `DEEP-2026`).

4. **Service & Agency Navigator**
   - Guides users to the right agency and online portal (`eDana / IFIS`, `MTDC`, `Cradle Fund / MYStartup`, `MRANTI`, `MIMOS Berhad`) along with live operational status.

5. **Multilingual & "Manglish" Code-Switching**
   - Seamless support for **Mix / Auto-Detect**, **English (`EN`)**, **Bahasa Melayu (`BM`)**, **Chinese (`中文`)**, and **Tamil (`தமிழ்`)**.

6. **Three Voice & Speech Modes**
   - **Mic Dictation (Speech-to-Text):** Browser Web Audio API records and resamples audio to 16kHz mono PCM WAV, transcribed via **Azure Speech Service REST API** (with Foundry Whisper fallback and silence-hallucination filtering).
   - **Read Aloud (Neural Text-to-Speech):** Auto-detects response language and synthesizes natural speech using Malaysian and multilingual neural voices (`ms-MY-YasminNeural`, `ta-MY-KaniNeural`, `zh-CN-XiaoxiaoNeural`, `en-US-AvaMultilingualNeural`).
   - **Foundry Voice Live (Real-Time WebSocket):** Full-duplex 24kHz PCM16 speech-to-speech conversation with real-time barge-in interruption and live function calling (`consult_specialist_agent`) to trigger specialist agents mid-call.

---

## 🏗️ Multi-Agent Topology

```mermaid
flowchart TD
    User(["👤 User (Text / Mic STT / Live Voice WebSocket)"])
    UI["Next.js 16 Frontend + API Routes\n(/api/chat · /api/live-session · /api/stt · /api/tts)"]
    Orch["🧠 Foundry Orchestrator Agent\n(foundry-orchestrator-agent:4 / :5 · gpt-5.4)"]

    Know["📘 Knowledge Base & Q&A Agent\n(knowledge-qna-agent:3 · Luna)"]
    Adv["🏅 Funding & Eligibility Checker Agent\n(eligibility-checker-agent:2 · gpt-5.4)"]
    Nav["🧭 Service & Agency Navigator Agent\n(service-navigator-agent:2 · Luna)"]

    IQ1[("Foundry IQ\n(Guideline & Manual PDFs)")]
    SQL[("Azure SQL + Foundry IQ\n(GrantProgrammes Business Rules)")]
    IQ2[("Foundry IQ\n(Agency Portals & Directory)")]

    User <--> UI
    UI <--> Orch
    Orch <-->|"Round 1..3 Delegation"| Know
    Orch <-->|"Round 1..3 Delegation"| Adv
    Orch <-->|"Round 1..3 Delegation"| Nav

    Know --> IQ1
    Adv --> SQL
    Nav --> IQ2
```

| Agent ID | Foundry Agent Reference | Model | Data Source | Core Responsibility |
| :--- | :--- | :--- | :--- | :--- |
| **`orchestrator`** | `foundry-orchestrator-agent:4` *(Chat)*<br>`foundry-orchestrator-agent:5` *(Live Voice)* | `gpt-5.4` | Foundry Agent Service | Intent analysis, multi-round specialist delegation, conversation memory, and final response synthesis. |
| **`knowledge`** | `knowledge-qna-agent:3` | `Luna` | Foundry IQ (Blob Storage PDFs) | Grant guidelines, mandatory checklists, eligible/non-eligible expenses, SLA timelines, appeal rules, and FAQs. |
| **`advisor`** | `eligibility-checker-agent:2` | `gpt-5.4` | Azure SQL + Foundry IQ | Evaluates company age, local equity %, annual revenue, staff count, TRL level, and university partner requirements. |
| **`navigator`** | `service-navigator-agent:2` | `Luna` | Foundry IQ (Multiple Websites) | Directs users to the right agency (`eDana / IFIS`, `MTDC`, `Cradle`, `MRANTI`, `MIMOS`) and official portal URL. |

---

## 🛠️ Tech Stack

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend** | Next.js 16.4.6 (App Router, Turbopack, Standalone Output), React 19, TypeScript 5, Tailwind CSS 4, Ant Design (`antd`), Bootstrap Icons, `react-markdown` + `remark-gfm`, Web Audio API |
| **Backend / API** | Next.js Route Handlers (`POST /api/chat` SSE streaming, `GET/POST /api/live-session`, `POST /api/stt`, `POST /api/tts`) |
| **AI & Agent Platform** | Microsoft Foundry Agent Service (`openai/v1/responses`), GPT-5.4, Luna, `gpt-realtime-mini` |
| **Knowledge & Data** | Microsoft Foundry IQ (Unified RAG over PDFs & Websites), Azure SQL Database (`GrantProgrammes` table) |
| **Speech & Voice AI** | Microsoft Foundry Voice Live WebSocket (`2025-05-01-preview` + `en-US-Ava:DragonHDLatestNeural`), Azure OpenAI Realtime API fallback, Azure Speech Service REST API v1 (STT & SSML Neural TTS) |
| **Auth & Deployment** | Microsoft Entra ID (Azure Web App System-Assigned Managed Identity in production; Azure CLI `az login` locally), GitHub Actions CI/CD to Azure App Service (Linux Node 24) |

---

## 📂 Repository Structure

```text
Foundry-Agent-Showcase/
├── .github/workflows/
│   └── main_foundry-agent-showcase.yml   # GitHub Actions CI/CD workflow for Azure Web App
├── application-code/                     # Next.js 16 Application
│   ├── app/
│   │   ├── api/
│   │   │   ├── chat/route.ts             # Multi-agent iterative orchestration loop + SSE stream
│   │   │   ├── live-session/route.ts     # Foundry Voice Live WebSocket config & tool execution
│   │   │   ├── stt/route.ts              # Azure Speech-to-Text + Whisper fallback
│   │   │   └── tts/route.ts              # Multilingual Azure Neural Text-to-Speech
│   │   ├── globals.css                   # Theme variables, animations & Aurora wave styles
│   │   ├── layout.tsx                    # Root layout & font configuration
│   │   └── page.tsx                      # Main chat & live voice interface
│   ├── components/
│   │   ├── AgentLiveDrawer.tsx           # Right-side real-time Multi-Agent Live View
│   │   ├── Composer.tsx                  # Input bar with Web Audio 16kHz WAV mic recorder
│   │   ├── LiveVoiceDock.tsx             # Full-duplex Voice Live WebSocket client with barge-in
│   │   └── MessageBubble.tsx             # Markdown renderer, citation previewer & TTS player
│   ├── lib/
│   │   ├── api.ts                        # Agent metadata, SSE client & speech helpers
│   │   └── types.ts                      # TypeScript interfaces
│   ├── .env.example                      # Sample environment variable template
│   ├── next.config.ts                    # Next.js standalone & Turbopack configuration
│   └── package.json
├── Files and Pics for Reference/
│   └── Foundry-IQ-Upload-Ready/          # Sample Knowledge Base PDFs & Azure SQL seed script
│       ├── 1_Technology_Commercialisation_Fund_TCF_Guidelines_2026.pdf
│       ├── 2_Applied_Innovation_and_RD_Grant_Manual_2026.pdf
│       ├── 3_Digital_Service_Delivery_and_FAQ_Handbook_2026.pdf
│       ├── 4_Grant_Catalogue_and_Eligibility_Business_Rules_2026.pdf
│       ├── 5_Agency_Service_Directory_and_Portal_Navigator_2026.pdf
│       └── azure_sql_seed.sql
├── test_questions.md                     # Full demo playbook & expected answers
└── README.md
```

---

## 🚀 Getting Started (Local Development)

### Prerequisites
- **Node.js** `20.x` / `22.x` / `24.x`
- **Azure CLI** (`az`) installed and authenticated (`az login`) with access to the Microsoft Foundry project
- Access to the Microsoft Foundry project and Azure Speech Service in `swedencentral`

### 1. Install Dependencies
Navigate into the `application-code` directory and install all dependencies (including optional native `@next/swc` binaries):

```powershell
cd application-code
npm ci --include=optional
```

### 2. Configure Environment Variables (`.env.local`)
Copy `.env.example` to `.env.local` inside `application-code/`:

```powershell
Copy-Item .env.example .env.local
```

Populate `application-code/.env.local` using the template below:

```dotenv
# Microsoft Foundry Project & OpenAI Endpoints (Sweden Central)
FOUNDRY_PROJECT_ENDPOINT=https://isddemos-shared-foundry-swedencentral.services.ai.azure.com/api/projects/foundry-agent-showcase
FOUNDRY_OPENAI_ENDPOINT=https://isddemos-shared-foundry-swedencentral.openai.azure.com

# Paste your Foundry API Key below (required for Voice Live WebSocket, STT, and TTS)
FOUNDRY_API_KEY=your_foundry_api_key_here

# Agents in <agent-name>:<agent-version> format
AGENT_ORCHESTRATOR=foundry-orchestrator-agent:4
AGENT_ORCHESTRATOR_LIVE=foundry-orchestrator-agent:5
AGENT_KNOWLEDGE=knowledge-qna-agent:3
AGENT_ELIGIBILITY=eligibility-checker-agent:2
AGENT_NAVIGATOR=service-navigator-agent:2

# Foundry Voice Live settings (uses existing gpt-5.4 / gpt-realtime-mini + Ava Dragon HD)
VOICE_LIVE_MODEL=gpt-5.4
VOICE_LIVE_REALTIME_FALLBACK=gpt-realtime-mini
VOICE_LIVE_VOICE=en-US-Ava:DragonHDLatestNeural

# Azure Speech Service (defaults to FOUNDRY_API_KEY & swedencentral if left blank)
AZURE_SPEECH_KEY=
AZURE_SPEECH_REGION=swedencentral
```

### 3. Sign in with Azure CLI (for Foundry IQ / MCP Agent Auth)
Foundry Agents connected to Foundry IQ Knowledge Bases authenticate via Microsoft Entra ID:

```powershell
az login
```

### 4. Start the Development Server

```powershell
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## ☁️ Deploying to Azure Web App (App Service)

This repository includes a pre-configured GitHub Actions workflow (`.github/workflows/main_foundry-agent-showcase.yml`) that builds Next.js in **standalone mode** from `./application-code` and deploys `release.zip` to Azure Web App.

1. **Environment Variables:** In Azure Portal → your Web App → **Settings → Environment variables**, add all variables from the `.env.local` template above, plus:
   - `SCM_DO_BUILD_DURING_DEPLOYMENT` = `false`
2. **Managed Identity (Required for Foundry IQ):**
   - In your Web App → **Settings → Identity → System assigned**, turn **Status** to **On** and Save.
   - In your Microsoft Foundry resource (`isddemos-shared-foundry-swedencentral`) → **Access control (IAM) → Add role assignment**, assign the **`Azure AI User`** role to your Web App's Managed Identity.
3. **Trigger Deployment:** Push commits to the `main` branch (or trigger the workflow manually from the GitHub **Actions** tab).

---

## 💬 Sample Questions for Testing & Live Demos

### A. Single-Agent Questions (Testing Each Specialist Individually)

#### 1. Knowledge Base & Citations (`Orchestrator` → `Knowledge Q&A`)
> **Prompt:**
> ```text
> What are the 5 mandatory supporting documents required to apply for the Technology Commercialisation Fund (TCF), and how is the grant disbursed?
> ```
> - **Expected Highlights:** Lists the 5 mandatory attachments from `1_Technology_Commercialisation_Fund_TCF_Guidelines_2026.pdf` (SSM docs with ≥51% local equity, 2-year audited financials, TRL-6 proof report, 5-year commercialisation roadmap, MyIPO IP declaration) and the 3 disbursement tranches (**40%** on signing, **40%** at Month 12 Mid-Term Pilot Milestone, **20%** on Final Commercialisation & Audit Report) with clickable `[1]` citations.

> **Prompt:**
> ```text
> If our grant application is rejected, what is the appeal deadline and procedure? Also, when are quarterly progress reports due?
> ```
> - **Expected Highlights:** 30 calendar days from notification by uploading a *Revised Technical Justification Form* in eDana/IFIS; quarterly reports due by the 10th day of the new quarter (missing 2 consecutive reports suspends disbursement).

#### 2. Funding & Eligibility Checker (`Orchestrator` → `Eligibility Checker`)
> **Prompt:**
> ```text
> We are a Malaysian AI startup incorporated 8 months ago with 3 full-time employees, 70% local equity, RM 400,000 annual revenue, and a TRL-3 proof-of-concept. Which grant are we eligible for, and why don't we qualify for TCF-2026?
> ```
> - **Expected Highlights:** Matches **`START-2026` (Early-Stage Startup Catalyst Grant / CIP Spark — up to RM 500,000, 100% grant with zero matching required)** and explains that `TCF-2026` fails on company age (needs ≥2 yrs), employees (needs ≥10), revenue (needs ≥RM 500k), and TRL (needs ≥TRL-6).

#### 3. Service & Agency Navigator (`Orchestrator` → `Service Navigator`)
> **Prompt:**
> ```text
> Which agency and official website should we visit if we want to test an autonomous drone prototype in a regulatory sandbox versus applying for semiconductor R&D lab testing?
> ```
> - **Expected Highlights:** Directs autonomous drone sandbox testing to **MRANTI (`https://www.mranti.my`)** (National Technology & Innovation Sandbox / NTIS) and semiconductor R&D lab testing to **MIMOS Berhad (`https://www.mimos.my`)**.

---

### B. Multi-Agent Team Discussion Questions (2 & 3 Agents Collaborating)

#### 4. Two-Agent Collaboration (`Eligibility Checker` → `Knowledge Q&A`)
> **Prompt:**
> ```text
> Our robotics SME has been operating for 3 years with 14 employees, 65% Malaysian equity, RM 4.2M revenue, and a TRL-6 prototype. First check which grants we qualify for and their maximum funding amounts, and then list the exact non-eligible expenses we must avoid in our budget proposal.
> ```
> - **What Happens in Multi-Agent Live View:**
>   1. **Round 1 (`Eligibility Checker`):** Confirms eligibility for **`TCF-2026` (up to RM 3.5M)** and **`AIF-2026` (up to RM 1.5M)**.
>   2. **Round 2 (`Knowledge Q&A`):** Retrieves non-eligible expenses (land/buildings/office renovations, routine admin overheads/utilities/vehicles, loan repayments, directors' bonuses).
>   3. **Final Synthesis (`Orchestrator`):** Combines both specialist outputs with citations.

#### 5. All Three Specialist Agents Collaborating (`Eligibility Checker` → `Knowledge Q&A` → `Service Navigator`)
> **Prompt:**
> ```text
> We are a 4-year-old Malaysian semiconductor company (60% local equity, 25 staff, TRL-5) partnering with Universiti Malaya. Check which RM 5 million grant we qualify for, tell us the mandatory documents and evaluation SLA timeline, and provide the exact agency and online portal URL where we submit the application.
> ```
> - **What Happens in Multi-Agent Live View:**
>   1. **Round 1 (`Eligibility Checker`):** Matches **`DEEP-2026` (National Deep-Tech Consortium Grant — up to RM 5,000,000, up to 36 months)**.
>   2. **Round 2 (`Knowledge Q&A`):** Retrieves the mandatory supporting documents and **14 working days screening + 21 working days Technical Pitch Panel SLA**.
>   3. **Round 3 (`Service Navigator`):** Identifies **MIMOS & Strategic R&D Division** and the central online portal **eDana / IFIS (`https://edana.mosti.gov.my`, Status: OPERATIONAL)**.

---

### C. Multilingual, Mixed-Language ("Manglish") & Live Voice Prompts

#### 6. Mixed Bahasa Melayu + English ("Manglish")
> **Prompt:**
> ```text
> Hi, syarikat startup AI saya baru daftar SSM 1.5 tahun lepas, ada 6 pekerja tempatan dan prototype tahap TRL-4. Boleh check geran apa yang kami layak, berapa percent matching grant, and which online portal we need to login to apply?
> ```

#### 7. Pure Bahasa Melayu
> **Prompt:**
> ```text
> Apakah syarat kelayakan utama untuk memohon dana pengkomersialan teknologi, dan bolehkah syarikat kami memohon dua geran berbeza pada masa yang sama?
> ```

#### 8. Chinese (`中文`)
> **Prompt:**
> ```text
> 我们是一家成立3年的马来西亚本地科技公司，拥有12名员工和TRL-6原型。请问我们可以申请最高多少金额的商业化基金（TCF）？需要提交哪些文件？
> ```

#### 9. Tamil (`தமிழ்`)
> **Prompt:**
> ```text
> எங்கள் தொழில்நுட்ப நிறுவனத்திற்கு TCF நிதிக்கு விண்ணப்பிக்க என்னென்ன ஆவணங்கள் தேவை மற்றும் எந்த இணையதளத்தில் விண்ணப்பிக்க வேண்டும்?
> ```

#### 10. Quick Prompts for Live Voice Mode (`Foundry Voice Live`)
- *"Hi, can you hear me? What can you help me with today?"*
- *"How is the TCF grant disbursed?"*
- *"We are a startup registered one year ago with three staff and TRL-3. Which grant can we apply for?"*
- *"Which agency and website should I visit to test a drone in a regulatory sandbox?"*
- *"Boleh syarikat saya mohon dua geran teknologi pada masa yang sama?"*

---

## 🔄 Adapting This Showcase for Future Client Demos

Because the frontend and orchestration engine are completely domain-agnostic, you can repurpose this showcase for other industries (e.g., **Banking & Loan Eligibility**, **Enterprise HR & IT Service Desk**, **Healthcare Triage & Policy Q&A**, or **Higher Education Scholarship & Admissions**) without changing the core UI or orchestration logic:

1. **Swap Knowledge Base Documents (`Foundry IQ`):** Upload the new client's PDFs/handbooks to Foundry IQ and connect them to `AGENT_KNOWLEDGE` and `AGENT_NAVIGATOR`.
2. **Swap Structured Rules (`Azure SQL`):** Replace the `GrantProgrammes` table in Azure SQL (or the structured rules document) for `AGENT_ELIGIBILITY`.
3. **Point `.env.local` to New Agent Versions:** Update `AGENT_ORCHESTRATOR`, `AGENT_KNOWLEDGE`, `AGENT_ELIGIBILITY`, and `AGENT_NAVIGATOR` in `.env.local` (and optionally customize the 4 starter prompt cards in `application-code/lib/api.ts`).
