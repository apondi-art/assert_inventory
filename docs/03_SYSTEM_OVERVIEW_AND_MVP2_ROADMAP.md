# KatIMS (Katito Information Management System) — System Overview & MVP 2 Roadmap
# What Is KatIMS and Where It Is Going

**Document Type:** Non-Technical System Description & Strategic Roadmap  
**Audience:** Decision Makers, Management, Non-Technical Stakeholders  
**Version:** 1.0 | April 2026

---

## Table of Contents

1. [What Is KatIMS?](#1-what-is-katims)
2. [The Problem KatIMS Solves](#2-the-problem-katims-solves)
3. [Who Uses KatIMS?](#3-who-uses-katims)
4. [What KatIMS Can Do Today (MVP 1)](#4-what-katims-can-do-today-mvp-1)
5. [How Information Flows in KatIMS](#5-how-information-flows-in-katims)
6. [Key Benefits for the Organisation](#6-key-benefits-for-the-organisation)
7. [Security & Data Privacy](#7-security--data-privacy)
8. [How KatIMS Is Accessed](#8-how-katims-is-accessed)
9. [MVP 2 — The Next Phase](#9-mvp-2--the-next-phase)
10. [On-Premises Installation (Offline Deployment)](#10-on-premises-installation-offline-deployment)
11. [Technology Summary (Plain Language)](#11-technology-summary-plain-language)
12. [Frequently Asked Questions (Non-Technical)](#12-frequently-asked-questions-non-technical)

---

## 1. What Is KatIMS?

**KatIMS** — short for **Katito Information Management System** — is a digital management platform designed to help municipalities and government bodies run their operations more efficiently, transparently, and accountably.

Think of KatIMS as a **single digital office** that brings together everything a municipality does — from requesting supplies to tracking projects, managing assets, and resolving citizen complaints — all in one place, accessible from a computer or tablet with internet access.

Instead of relying on physical paper files, spreadsheets, and multiple disconnected systems, KatIMS gives every officer and manager a structured, role-specific workspace where they can see exactly what they need to do, act on it, and track the result.

> **In simple terms:**  
> KatIMS replaces paper-based municipal processes with a secure, web-based system where every action is recorded, tracked, and visible to the right people.

---

## 2. The Problem KatIMS Solves

Many municipalities in Kenya and across Africa face similar challenges:

| Common Problem | How KatIMS Addresses It |
|----------------|------------------------|
| Paper requisitions get lost or delayed | Digital requisitions are tracked at every stage with timestamps |
| No one knows the status of a project | Real-time project progress, milestones, and team updates visible to managers |
| Citizen complaints are untracked | Every complaint has a number, assigned officer, and resolution timeline |
| Asset registers are outdated or on paper | Digital asset register with verification, condition tracking, and transfer history |
| Financial approvals happen informally | Structured payment workflow with confirmation, approval, and audit trail |
| Junior staff bypass procedures | Role-based access means each person can only do what they are authorised to do |
| No accountability for who did what | Every action is recorded: who did it, when, and why |
| Difficult to produce reports for management | Automated reports generated instantly from live data |
| Department heads have no visibility | Real-time dashboard showing all department activities |

---

## 3. Who Uses KatIMS?

KatIMS is built for three levels of users within an organisation:

### The System Administrator (Admin)

This is typically the head of ICT, operations manager, or a senior administrator. The Admin has full visibility of the entire system. They:
- Set up departments and invite staff
- Approve requisitions, payments, and asset verifications at the final stage
- Access organisation-wide reports and monitoring
- Manage who has access and at what level

### The Department Head

Each department in the organisation (e.g., Finance, Works, Health) has a Head. They manage their department's affairs within the system. They:
- Invite and manage staff in their department
- Review and approve requisitions from their team
- Monitor projects and complaints within their department
- View department-level reports

### The Officer (Staff Member)

Officers are regular staff members. Depending on their assigned responsibilities, they may:
- Create and submit requisitions
- Manage project milestones
- Record and follow up on payments
- Handle and resolve citizen complaints
- Manage and verify physical assets

---

## 4. What KatIMS Can Do Today (MVP 1)

The current version of KatIMS — **Version 1 (MVP 1)** — is a fully functional system covering six core areas of municipal management:

---

### 4.1 Staff & Department Management

The system holds a complete digital record of all staff — who they are, which department they belong to, what roles they hold, and whether they are active. Department Heads and the Admin can invite new staff, assign responsibilities, transfer staff between departments, and deactivate accounts when someone leaves.

**What this means for you:** No more manual staff registers. All staff information is secure, updated, and accessible by the right people at any time.

---

### 4.2 Requisition Management

When a department needs to procure goods or services — anything from stationery to construction materials — an officer creates a requisition in the system. The requisition goes through a formal review and approval chain before it can be acted upon.

**The Journey of a Requisition:**
1. Officer creates and submits the request
2. Department Head reviews and assigns it for checking
3. Reviewer checks it and returns their findings
4. Department Head approves or rejects
5. Finance Controller takes financial action
6. Admin gives final award
7. Implementation Officer carries it out and marks it complete

Every step is recorded, timestamped, and visible to the relevant people. No requisition can "jump the queue" or be approved out of order.

**What this means for you:** Procurement is transparent, auditable, and resistant to irregularities.

---

### 4.3 Project Management

Once a requisition is approved, a project is created to track the actual delivery. Projects have:
- A dedicated Project Manager
- A team of assigned officers
- Milestones (defined phases of work)
- Documents (plans, photos, reports)
- A progress tracker

Project milestones are assigned to specific officers who start and complete them with evidence. The system flags delayed projects automatically.

**What this means for you:** Management always knows the status of every project — how far along it is, who is responsible, and whether it is on time.

---

### 4.4 Payment Management

Project payments go through a structured approval process before money moves:
1. Project Manager records the payment with supporting documents (invoice, LPO)
2. Finance Controller confirms the payment details are correct
3. Admin gives final approval
4. Payment is marked as awaiting disbursement
5. Once paid, it is marked as complete with reference details

No payment can be approved in a single step — the chain of custody is always maintained.

**What this means for you:** Every payment is documented, justified, and double-checked before it is processed.

---

### 4.5 Complaint Management

Citizens can report issues to the organisation — broken roads, service failures, environmental concerns — and staff can log these in the system. Each complaint:
- Gets a unique complaint number
- Is categorised and prioritised (Low, Medium, High, Urgent)
- Is assigned to a specific Complaint Officer
- Is tracked from submission to resolution and closure

The system tracks how long each complaint takes to resolve, enabling the organisation to measure its responsiveness.

**What this means for you:** No citizen complaint falls through the cracks, and management can see patterns (e.g., which area has the most complaints, which are unresolved).

---

### 4.6 Asset Management

The organisation's physical assets — land, vehicles, buildings, equipment, furniture — are recorded in the system. Each asset:
- Has a unique asset number
- Is assigned to a department
- Has its condition tracked (Good, Fair, Poor, Condemned)
- Goes through a verification process (department, then admin)
- Can be transferred between departments with a proper approval trail
- Can be formally retired or disposed of with records

**What this means for you:** The organisation always knows what assets it owns, where they are, what condition they are in, and who is responsible for them.

---

### 4.7 Reports & Analytics

The system automatically generates reports based on real data:
- Active vs completed projects
- Complaint resolution rates and times
- Asset inventory by department and condition
- Requisition pipeline and timelines
- Payment summaries

These reports are available instantly at any time — no need to compile data manually.

**What this means for you:** Management decisions are based on real, current data — not estimates or outdated spreadsheets.

---

## 5. How Information Flows in KatIMS

### A Typical Day in KatIMS

**Morning:**
- Officers log in and check their notifications — tasks assigned, approvals received
- A Department Head sees three requisitions waiting for review
- The Admin sees two payments waiting for approval on the dashboard

**During the day:**
- An officer creates a new requisition and submits it to their department head
- A complaint officer receives a newly assigned citizen complaint and adds handling notes
- A project manager updates milestone completion with photos uploaded
- The finance controller confirms a payment and sends it for admin approval

**End of day:**
- The Admin approves a payment and generates a weekly project status report
- The system automatically sends email notifications to relevant staff about updates
- All actions taken are recorded in the audit trail

---

## 6. Key Benefits for the Organisation

| Benefit | Description |
|---------|-------------|
| **Transparency** | Every action is logged. No hidden approvals or undocumented decisions |
| **Accountability** | Every person can only act within their authorised role |
| **Speed** | Approvals happen digitally — no waiting for files to move between offices |
| **Accuracy** | Automated records are more reliable than manual data entry |
| **Compliance** | Built-in audit trails support compliance with procurement and finance regulations |
| **Real-time Visibility** | Management sees live data — not last month's report |
| **Reduced Paperwork** | Requisitions, approvals, reports, and documents are all digital |
| **Scalability** | The system grows with the organisation — add departments and users easily |

---

## 7. Security & Data Privacy

### How Your Data is Protected

- **Login Security:** Every user must log in with their email and password. Sessions expire automatically to prevent unauthorised access.
- **Role-Based Access:** Each user can only see and do what their role allows. An Officer cannot see another department's financials, for example.
- **Encrypted Connections:** All data transmitted between your device and the system is encrypted (HTTPS), like online banking.
- **Audit Trail:** Every action — who did it, what they changed, when — is permanently recorded and cannot be altered.
- **Password Reset:** Secure password reset links expire within one hour.
- **Invite-Only Registration:** No one can create their own account. All users are invited by an authorised administrator.

### Your Data

- All organisation data belongs to the organisation, not to a third party.
- Data is stored on the hosting server selected by the organisation.
- Sensitive fields (passwords) are encrypted and cannot be read even by the system administrator.

---

## 8. How KatIMS Is Accessed

KatIMS is a **web-based application**. This means:

- **No software installation needed** on any computer — staff open it in a web browser
- **Accessible from any device** with internet access: desktop, laptop, tablet
- **Works on any operating system**: Windows, macOS, Linux, Android (tablet browser), iOS (Safari)
- **Recommended browsers**: Google Chrome, Mozilla Firefox, Microsoft Edge, Safari

The system is accessed via a web address (URL) such as:
- `https://katims.yourmunicipal.go.ke`
- `https://ims.yourmunicipal.co.ke`

This address is provided by the system administrator after the system is deployed.

---

## 9. MVP 2 — The Next Phase

MVP 2 (the second major version of KatIMS) is the planned next evolution of the system. Based on current operational needs, user feedback, and broader municipal management requirements, MVP 2 is planned to introduce the following:

---

### 9.1 Mobile Application

**What:** A dedicated smartphone application for Android and iOS.  
**Why:** Many officers work in the field — at project sites, complaint locations, or asset sites — and need to update the system without going to an office computer.

**Planned features:**
- Submit and track requisitions from a phone
- Update milestone progress with photos taken on-site
- Log and update complaints from the field
- Scan asset barcodes/QR codes to verify or update records
- Receive push notifications for approvals and assignments
- Work offline and sync when internet is available (see Offline mode below)

---

### 9.2 Leave Management Module

**What:** A complete leave application and approval system integrated into KatIMS.  
**Why:** Currently, leave is managed separately (paper or email). Bringing it into KatIMS centralises HR records.

**Planned features:**
- Employees apply for leave through the system (annual, sick, maternity, emergency)
- Department Head reviews and approves or rejects
- HR/Admin sees full leave calendar across all departments
- Leave balances tracked automatically per employee per year
- Notifications sent to relevant parties at each stage
- Leave reports showing utilisation rates, pending applications, and leave balance summaries
- Leave calendar showing who is on leave on any given day (for planning purposes)

---

### 9.3 Human Resources (HR) Module

**What:** A fuller human resources management capability.  
**Why:** The current system manages staff at a system-access level (roles, departments). MVP 2 expands this to HR-level management.

**Planned features:**
- Full employee profile: employment date, ID number, designation, pay grade, contract type
- Contract management (fixed term, permanent, casual)
- Training and certification records
- Performance review records and targets
- Disciplinary records (restricted access)
- Staff headcount reports and staff structure visualisation
- Retirement and exit management

---

### 9.4 Finance & Budget Module

**What:** A budget planning and expenditure tracking module.  
**Why:** Currently, financial information in KatIMS is limited to payment workflows. MVP 2 adds budget management.

**Planned features:**
- Department budget allocations per financial year
- Budget vs. actual expenditure tracking
- Budget utilisation alerts (e.g., when a department reaches 80% of budget)
- Multi-year budget planning
- Integration with payment records so expenditure is automatically tracked against budgets
- Financial year reports

---

### 9.5 Citizen Self-Service Portal

**What:** A public-facing web portal where citizens can interact with the municipality.  
**Why:** Currently, complaints must be logged by a staff member. A self-service portal allows citizens to engage directly.

**Planned features:**
- Citizen registers with name, phone, and national ID (no email required)
- Citizen submits a complaint directly
- Citizen receives an SMS with their complaint reference number
- Citizen can check the status of their complaint using the reference number
- Municipality displays published project information (what is being built, where, budget)
- Frequently asked questions and service guides

---

### 9.6 SMS Notification Integration

**What:** System notifications sent via SMS in addition to email.  
**Why:** Not all staff have regular access to email, but mobile phone coverage is widespread.

**Planned features:**
- SMS alerts for requisition approvals/rejections
- SMS alerts for assigned tasks and milestones
- SMS alerts for complaint status changes
- Integration with Kenyan SMS gateways: Africa's Talking, Safaricom SMS API, or Infobip
- SMS for citizen complaint acknowledgement and resolution updates

---

### 9.7 Advanced Reporting & Data Visualisation

**What:** Enhanced analytics dashboard with interactive charts and graphs.  
**Why:** Current reports are functional but basic. MVP 2 will add visual analytics for faster decision-making.

**Planned features:**
- Interactive graphs: bar charts, pie charts, trend lines
- Drill-down capability (e.g., click a department in a chart to see its complaints)
- Exportable reports: PDF and Excel
- Scheduled reports sent automatically by email weekly or monthly
- KPI dashboards for senior management with traffic-light indicators (red/amber/green)

---

### 9.8 Document Management System (DMS)

**What:** A structured document library for storing and retrieving organisational documents.  
**Why:** Currently, documents are uploaded in context (e.g., attached to a project). MVP 2 adds a central document library.

**Planned features:**
- Upload, categorise, and tag documents
- Version control (track older versions of documents)
- Access permissions per document category
- Search documents by name, type, department, or date
- Document expiry alerts (e.g., for contracts nearing renewal)

---

## 10. On-Premises Installation (Offline Deployment)

### What Is On-Premises Deployment?

Instead of hosting KatIMS on the internet (cloud), **on-premises deployment** means the system is installed directly on a server located within the organisation's own building or data centre.

This is also called **"offline deployment"** or **"local installation"** — the system works within the organisation's internal network (LAN) without requiring internet access for daily operations.

---

### 10.1 When Is On-Premises Deployment Appropriate?

| Situation | On-Premises Recommended? |
|-----------|--------------------------|
| Organisation has unreliable internet | Yes — works offline on local network |
| Strict data sovereignty requirements (data must stay on-site) | Yes |
| Remote area with no broadband connectivity | Yes |
| High-security government department | Yes |
| Small office with good internet and no IT department | No — cloud is easier |
| Organisation wants lowest possible maintenance burden | No — cloud is better |

---

### 10.2 What On-Premises KatIMS Requires

For on-premises installation, the following hardware and infrastructure is needed **within the organisation's premises**:

#### Minimum Server Hardware Requirements

| Component | Minimum Specification | Recommended |
|-----------|----------------------|-------------|
| Processor | 4-core Intel/AMD | 8-core server-grade |
| RAM | 8 GB | 16 GB |
| Storage | 500 GB SSD | 1 TB SSD (RAID recommended) |
| Operating System | Ubuntu Server 22.04 LTS | Ubuntu Server 22.04 LTS |
| Network | 100 Mbps LAN | 1 Gbps LAN |
| UPS (Power backup) | Required | Yes — 2-hour minimum |

#### Software Requirements (Installed by Technician)

- Docker & Docker Compose (for running the application)
- Nginx (web server — for internal access)
- PostgreSQL (database — bundled in Docker)
- Node.js and Next.js (application runtime — bundled in Docker)
- Automated backup scripts

---

### 10.3 How On-Premises Works in Practice

**Access:**
- Staff access KatIMS by typing the local server's internal address (e.g., `http://192.168.1.100` or `http://katims.local`) in their browser
- This only works on devices connected to the same internal network (Wi-Fi or wired)
- No internet connection is needed for daily use

**Internet only needed for:**
- Sending email notifications (SMTP — requires internet)
- Downloading software updates
- Remote technical support access (optional, via VPN)

**SMS Notifications (On-Premises):**
- SMS requires internet to reach the SMS gateway (Africa's Talking, etc.)
- Can be implemented with a local GSM modem + SIM card if internet is not available

---

### 10.4 On-Premises Maintenance Requirements

On-premises deployment requires more active management than cloud hosting:

| Task | Frequency | Who Does It |
|------|-----------|------------|
| Database backups | Daily (automated) | System (auto-backup script) |
| Offsite backup copy | Weekly | IT officer (USB drive / external storage) |
| Security updates | Monthly | IT technician |
| Server health monitoring | Ongoing | IT officer (simple checklist) |
| Hardware cleaning and maintenance | Quarterly | Facilities/IT team |
| UPS battery testing | Every 6 months | Facilities team |
| Application updates | As released | IT technician with vendor |

---

### 10.5 On-Premises vs. Cloud — Side by Side

| Factor | On-Premises | Cloud Hosting |
|--------|-------------|---------------|
| **Internet needed** | Only for email/updates | Yes — for all access |
| **Who manages the server** | Your IT team | Hosting provider |
| **Data location** | Your building | Provider's data centre |
| **Upfront hardware cost** | High (KES 150,000–400,000 for server) | None |
| **Monthly running cost** | Low (electricity only) | KES 3,000–28,000/month |
| **Setup complexity** | Higher — needs IT technician | Lower — managed by provider |
| **Disaster risk** | Fire, theft, power loss at your site | Provider's infrastructure |
| **Scalability** | Limited by your hardware | Easy to scale up |
| **Remote access** | Requires VPN setup | Available from anywhere |
| **Maintenance burden** | High — your team | Low — shared with provider |

---

### 10.6 Recommended Hybrid Approach (MVP 2)

For organisations that need both security and flexibility, MVP 2 will support a **hybrid deployment model**:

- The **main server** is hosted in the cloud (for remote access and reliability)
- Certain **departments or field offices** can operate on a local on-premises node that syncs with the cloud server when internet is available
- This allows field operations in low-connectivity areas while keeping central management cloud-based

---

### 10.7 Installation Cost Estimate (On-Premises)

| Item | Estimated Cost (KES) |
|------|---------------------|
| Server hardware (rack or tower, 8-core, 16 GB RAM, 1 TB SSD) | 180,000–350,000 |
| UPS (2-hour backup) | 25,000–60,000 |
| Network switch (if needed) | 10,000–30,000 |
| Initial installation and configuration (labour) | 30,000–80,000 |
| Training for IT officer | 15,000–30,000 |
| Annual maintenance contract (optional) | 60,000–120,000 |
| **Total Setup Cost** | **KES 320,000–670,000** |

> **Note:** On-premises has higher upfront cost but lower ongoing monthly costs. Break-even vs. cloud (medium plan) is typically **18–24 months**.

---

## 11. Technology Summary (Plain Language)

You do not need to understand the technical details of how KatIMS is built. But here is a plain-language summary for those who are curious or need to explain it to others:

| Technical Component | What It Means in Plain Language |
|--------------------|---------------------------------|
| **Next.js (Frontend)** | The part of the system you see and click on — the screens, buttons, forms |
| **Node.js / Express (Backend)** | The engine that processes your actions behind the scenes |
| **PostgreSQL (Database)** | The digital filing cabinet where all data is securely stored |
| **Docker** | A packaging system that keeps all the parts of KatIMS together and makes it easy to install on any server |
| **Nginx** | A doorman that directs web traffic safely to the right part of the system |
| **JWT Authentication** | A secure digital pass that proves who you are every time you use the system |
| **REST API** | The communication language that lets the front-end and back-end talk to each other |
| **HTTPS / SSL** | The encryption that protects your data as it travels between your browser and the server — like a sealed envelope |

---

## 12. Frequently Asked Questions (Non-Technical)

**Q: Do all staff need their own laptop or computer?**  
A: No. Staff can share computers or use a tablet. As long as the device has a browser and internet connection, it works. The system is designed so that each person logs in with their own account.

**Q: What happens if the internet goes down?**  
A: In the cloud-hosted version, staff would need to wait for connectivity to resume. In the on-premises version, staff on the local network can continue working. MVP 2 includes offline mobile app capability that syncs when internet returns.

**Q: Can we use this system on a mobile phone?**  
A: The current system is designed for desktop and tablet use. A dedicated mobile app is planned for MVP 2.

**Q: How many users can the system handle at once?**  
A: On the recommended medium deployment (4 vCPU / 8 GB RAM), the system comfortably handles 50–100 active users simultaneously. For larger numbers, a bigger server plan is selected.

**Q: Is our data safe from hackers?**  
A: The system uses industry-standard security practices including encryption, role-based access, and audit logging. Hosted on reputable providers (Safaricom Cloud, Truehost), data is as secure as any modern banking or government system. Regular updates keep security patches applied.

**Q: Who owns the data?**  
A: The organisation owns all its data entirely. KatIMS is a tool — the data belongs to the municipality. If the system is ever discontinued, the data can be exported in standard formats.

**Q: Can we customise the system for our specific needs?**  
A: Yes. The system can be extended and customised. Custom features (additional modules, branding, language translation) are part of the ongoing development roadmap and can be commissioned separately.

**Q: What if we need help using the system?**  
A: Each user has this manual. System administrators and department heads receive additional training. An email/phone support channel is available for technical issues.

**Q: Can citizens use KatIMS?**  
A: In the current version (MVP 1), citizens cannot access the system directly. A citizen self-service portal is planned for MVP 2, allowing citizens to submit and track complaints without needing a staff account.

**Q: How often is the system updated?**  
A: Updates are released regularly. Cloud-hosted systems receive updates automatically with minimal or zero downtime. On-premises installations receive updates from the technical team on a scheduled basis.

---

*Document prepared for KatIMS Project Stakeholders*  
*KatIMS (Katito Information Management System) — Version 1.0 | MVP 1 Complete | MVP 2 In Planning*  
*For further information, contact the KatIMS project team*
