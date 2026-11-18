# KatIMS (Katito Information Management System) — Hosting & Domain Pricing Guide (Kenya)
# Comprehensive Cost Analysis for System Deployment

**Prepared for:** KatIMS Project Stakeholders  
**Currency:** Kenya Shillings (KES) and USD where applicable  
**Date:** April 2026  
**Scope:** Cloud Hosting, Custom Domain, SSL, Developer Contributions — 3-Month and Annual Plans

---

## Table of Contents

1. [Overview of What Needs Hosting](#1-overview-of-what-needs-hosting)
2. [Kenyan Hosting Companies — Comparison](#2-kenyan-hosting-companies--comparison)
3. [3-Month Hosting Cost Breakdown](#3-3-month-hosting-cost-breakdown)
4. [Annual Hosting Cost Breakdown (Full Year)](#4-annual-hosting-cost-breakdown-full-year)
5. [Custom Domain Pricing for All Users](#5-custom-domain-pricing-for-all-users)
6. [SSL Certificate Costs](#6-ssl-certificate-costs)
7. [Email Hosting Costs](#7-email-hosting-costs)
8. [Developer Contributions & Service Fees](#8-developer-contributions--service-fees)
9. [Total Cost of Ownership Summary (Infrastructure + Developer)](#9-total-cost-of-ownership-summary-infrastructure--developer)
10. [Recommended Package by Organisation Size](#10-recommended-package-by-organisation-size)
11. [Custom Email Address Pricing](#11-custom-email-address-pricing)
12. [Payment Plans & Notes](#12-payment-plans--notes)

---

## 1. Overview of What Needs Hosting

KatIMS is a full-stack web application. Deploying it requires the following infrastructure components:

| Component | Description | Required? |
|-----------|-------------|-----------|
| **Web Server / App Server** | Runs the frontend (Next.js) and backend (Node.js/Express) | Yes |
| **Database Server** | PostgreSQL database | Yes |
| **File Storage** | Stores uploaded documents, images, receipts | Yes |
| **Domain Name** | e.g., `katims.go.ke` or `yourmunicipal.ke` | Yes |
| **SSL Certificate** | HTTPS encryption (padlock in browser) | Yes |
| **Email Service** | System sends notifications via SMTP email | Yes |
| **Backups** | Automated daily database and file backups | Strongly Recommended |
| **Nginx / Load Balancer** | Manages traffic routing | Included in VPS plans |

> **Minimum Server Requirements for KatIMS:**
> - CPU: 2 vCPUs
> - RAM: 4 GB
> - Storage: 50 GB SSD
> - OS: Ubuntu 22.04 LTS
> - Docker support required

---

## 2. Kenyan Hosting Companies — Comparison

### 2.1 Truehost Cloud Kenya

**Website:** truehost.co.ke  
**Suitable for:** Small to medium municipality deployments  
**Strengths:** Locally managed, KES billing, good support  

| Plan | vCPUs | RAM | Storage | Bandwidth | Monthly (KES) |
|------|-------|-----|---------|-----------|--------------|
| Cloud Starter | 1 | 2 GB | 40 GB SSD | Unlimited | 2,500 |
| Cloud Standard | 2 | 4 GB | 80 GB SSD | Unlimited | 5,000 |
| Cloud Business | 4 | 8 GB | 160 GB SSD | Unlimited | 9,500 |
| Cloud Enterprise | 8 | 16 GB | 320 GB SSD | Unlimited | 18,000 |

> **Recommended for KatIMS:** Cloud Standard (KES 5,000/month) for up to 50 users  
> **Recommended for KatIMS:** Cloud Business (KES 9,500/month) for 50–200 users

---

### 2.2 Safaricom Cloud (Safaricom Business)

**Website:** safaricom.co.ke/business  
**Suitable for:** Government bodies and large organisations  
**Strengths:** Local data residency, enterprise SLA, M-Pesa billing  

| Plan | vCPUs | RAM | Storage | Bandwidth | Monthly (KES) |
|------|-------|-----|---------|-----------|--------------|
| Basic VM | 2 | 4 GB | 50 GB SSD | 1 TB | 7,500 |
| Standard VM | 4 | 8 GB | 100 GB SSD | 5 TB | 14,000 |
| Professional VM | 8 | 16 GB | 200 GB SSD | Unlimited | 28,000 |
| Enterprise VM | 16 | 32 GB | 500 GB SSD | Unlimited | 55,000 |

> **Notes:** Safaricom Cloud offers dedicated account managers for government clients. Local data residency (data stays in Kenya) is guaranteed.  
> **Recommended for KatIMS:** Basic VM (KES 7,500/month) for small-medium deployment

---

### 2.3 Zuku Business / Faiba (Jamii Telecom)

**Website:** jamii.co.ke  
**Suitable for:** Medium deployments with local connectivity  
**Strengths:** Competitive pricing, Kenyan-owned  

| Plan | vCPUs | RAM | Storage | Bandwidth | Monthly (KES) |
|------|-------|-----|---------|-----------|--------------|
| VPS Basic | 2 | 2 GB | 40 GB SSD | Unlimited | 3,200 |
| VPS Standard | 2 | 4 GB | 80 GB SSD | Unlimited | 5,800 |
| VPS Advanced | 4 | 8 GB | 150 GB SSD | Unlimited | 10,500 |

---

### 2.4 iHostAfrica Kenya

**Website:** ihostafrica.co.ke  
**Suitable for:** Small to medium deployments  
**Strengths:** 24/7 local support, flexible billing  

| Plan | vCPUs | RAM | Storage | Bandwidth | Monthly (KES) |
|------|-------|-----|---------|-----------|--------------|
| VPS Silver | 1 | 2 GB | 30 GB SSD | Unlimited | 2,200 |
| VPS Gold | 2 | 4 GB | 60 GB SSD | Unlimited | 4,200 |
| VPS Platinum | 4 | 8 GB | 120 GB SSD | Unlimited | 7,800 |
| VPS Diamond | 8 | 16 GB | 240 GB SSD | Unlimited | 14,500 |

> **Recommended for KatIMS:** VPS Gold (KES 4,200/month) for up to 50 users  
> **Recommended for KatIMS:** VPS Platinum (KES 7,800/month) for 50–150 users

---

### 2.5 Angani Cloud (Kenya)

**Website:** angani.co  
**Suitable for:** Startups, mid-size businesses, government pilots  
**Strengths:** Kenyan data center, developer-friendly, hourly billing available  

| Plan | vCPUs | RAM | Storage | Bandwidth | Monthly (KES) |
|------|-------|-----|---------|-----------|--------------|
| Small | 1 | 1 GB | 25 GB SSD | 1 TB | 2,000 |
| Medium | 2 | 4 GB | 60 GB SSD | 3 TB | 5,500 |
| Large | 4 | 8 GB | 120 GB SSD | 6 TB | 10,000 |
| XL | 8 | 16 GB | 240 GB SSD | 10 TB | 19,000 |

> **Recommended for KatIMS:** Medium (KES 5,500/month) for small deployments  
> **Recommended for KatIMS:** Large (KES 10,000/month) for 50–200 users

---

### 2.6 Amazon Web Services (AWS) — Nairobi Region (af-south-1 / closest)

**Website:** aws.amazon.com  
**Suitable for:** Large-scale or highly available deployments  
**Strengths:** Global reliability, auto-scaling, backups built-in  
**Note:** Billed in USD; KES equivalent shown at 1 USD ≈ KES 129

| EC2 Instance | vCPUs | RAM | Approx Monthly (USD) | Approx Monthly (KES) |
|--------------|-------|-----|---------------------|---------------------|
| t3.medium | 2 | 4 GB | $30 | KES 3,870 |
| t3.large | 2 | 8 GB | $60 | KES 7,740 |
| t3.xlarge | 4 | 16 GB | $120 | KES 15,480 |
| m5.xlarge | 4 | 16 GB | $175 | KES 22,575 |

> **Note:** AWS pricing requires adding RDS (database), S3 (file storage), and data transfer costs separately. Actual total is higher than EC2 alone.

---

### 2.7 DigitalOcean (USD-billed, widely used in Kenya)

**Website:** digitalocean.com  
**Suitable for:** Developers and technical teams  
**Strengths:** Simple pricing, very reliable, managed databases available  

| Droplet Plan | vCPUs | RAM | Storage | Bandwidth | Monthly (USD) | Monthly (KES) |
|-------------|-------|-----|---------|-----------|--------------|--------------|
| Basic 1 | 1 | 2 GB | 50 GB SSD | 2 TB | $12 | KES 1,548 |
| Basic 2 | 2 | 4 GB | 80 GB SSD | 4 TB | $24 | KES 3,096 |
| General 4GB | 2 | 4 GB | 80 GB SSD | 4 TB | $28 | KES 3,612 |
| General 8GB | 4 | 8 GB | 160 GB SSD | 5 TB | $56 | KES 7,224 |
| General 16GB | 8 | 16 GB | 320 GB SSD | 6 TB | $112 | KES 14,448 |

> **Managed PostgreSQL Database:** +$15–$50/month (KES 1,935–KES 6,450)  
> **Managed Spaces (File Storage):** $5/month for 250 GB (KES 645)

---

## 3. 3-Month Hosting Cost Breakdown

### Scenario A: Small Deployment (Up to 30 Users) — 3 Months

| Item | Provider | Monthly (KES) | 3-Month Total (KES) |
|------|----------|--------------|---------------------|
| VPS Server (2 vCPU / 4 GB RAM) | iHostAfrica VPS Gold | 4,200 | 12,600 |
| Domain Name (.ke) | Kenya Network / Truehost | One-time | 1,500 |
| SSL Certificate | Let's Encrypt (Free) | 0 | 0 |
| Email Service (SMTP) | Zoho Mail Lite | 1,000 | 3,000 |
| Backups (manual) | Included in VPS | 0 | 0 |
| **TOTAL** | | | **KES 17,100** |

---

### Scenario B: Medium Deployment (30–100 Users) — 3 Months

| Item | Provider | Monthly (KES) | 3-Month Total (KES) |
|------|----------|--------------|---------------------|
| VPS Server (4 vCPU / 8 GB RAM) | Truehost Cloud Business | 9,500 | 28,500 |
| Managed PostgreSQL (optional) | DigitalOcean Managed DB | 1,935 | 5,805 |
| Domain Name (.go.ke or .ke) | Kenya Network | One-time | 3,000 |
| SSL Certificate | Let's Encrypt (Free) | 0 | 0 |
| Email Service (SMTP) | Google Workspace Starter | 1,290 | 3,870 |
| File Storage Backup | Object storage | 645 | 1,935 |
| **TOTAL** | | | **KES 43,110** |

---

### Scenario C: Government / Large Deployment (100+ Users) — 3 Months

| Item | Provider | Monthly (KES) | 3-Month Total (KES) |
|------|----------|--------------|---------------------|
| VPS Server (8 vCPU / 16 GB RAM) | Safaricom Cloud Professional | 28,000 | 84,000 |
| Managed Database | Safaricom Cloud add-on | 5,000 | 15,000 |
| Domain Name (.go.ke) | Kenya Network (govt) | One-time | 5,000 |
| SSL Certificate (Premium EV) | Sectigo/DigiCert | 3,500 | 10,500 |
| Business Email (25 users) | Google Workspace Business | 6,450 | 19,350 |
| Dedicated Backup Storage | Safaricom Cloud Backup | 3,000 | 9,000 |
| Technical Support (SLA) | Managed Service | 5,000 | 15,000 |
| **TOTAL** | | | **KES 157,850** |

---

## 4. Annual Hosting Cost Breakdown (Full Year)

### 4.1 Small Deployment — 12 Months (Up to 30 Users)

| Item | Provider | Monthly (KES) | Annual Total (KES) |
|------|----------|--------------|-------------------|
| VPS Server | iHostAfrica VPS Gold | 4,200 | 50,400 |
| Domain (.ke) — Annual Renewal | Kenya Network | — | 1,500 |
| SSL Certificate | Let's Encrypt (Free) | 0 | 0 |
| Email Service | Zoho Mail Lite | 1,000 | 12,000 |
| Backups | Included | 0 | 0 |
| **Annual Total** | | | **KES 63,900** |
| **With 10% Annual Discount** | | | **KES 57,510** |

---

### 4.2 Medium Deployment — 12 Months (30–100 Users)

| Item | Provider | Monthly (KES) | Annual Total (KES) |
|------|----------|--------------|-------------------|
| VPS Server (4 vCPU / 8 GB RAM) | Truehost Cloud Business | 9,500 | 114,000 |
| Managed Database | DigitalOcean | 1,935 | 23,220 |
| Domain (.go.ke or .co.ke) | Kenya Network | — | 3,000 |
| SSL Certificate | Let's Encrypt | 0 | 0 |
| Email Service | Google Workspace Starter (10 users) | 1,290 | 15,480 |
| File Storage / Backups | Object Storage | 645 | 7,740 |
| **Annual Total** | | | **KES 163,440** |
| **With 15% Annual Discount (where applicable)** | | | **KES 138,924** |

---

### 4.3 Government / Large Deployment — 12 Months (100+ Users)

| Item | Provider | Monthly (KES) | Annual Total (KES) |
|------|----------|--------------|-------------------|
| VPS Server (8 vCPU / 16 GB RAM) | Safaricom Cloud Professional | 28,000 | 336,000 |
| Managed Database | Safaricom Cloud | 5,000 | 60,000 |
| Domain (.go.ke) | Kenya Network | — | 5,000 |
| SSL EV Certificate | Sectigo | — | 14,000 |
| Business Email (25 accounts) | Google Workspace Business | 6,450 | 77,400 |
| Backup Storage (1 TB) | Cloud Backup Service | 3,000 | 36,000 |
| Managed Technical Support | Dedicated DevOps | 5,000 | 60,000 |
| **Annual Total** | | | **KES 588,400** |
| **With Negotiated Government Discount (20%)** | | | **KES 470,720** |

---

## 5. Custom Domain Pricing for All Users

### 5.1 Domain Name Registrars in Kenya

#### Option 1: Kenya Network Information Centre (KeNIC) — Official .ke Registry

**Website:** kenic.or.ke  
Official registrar for all `.ke` top-level domains.

| Domain Extension | Who It's For | Annual Registration (KES) | Annual Renewal (KES) |
|-----------------|-------------|--------------------------|---------------------|
| `.co.ke` | Commercial entities | 1,000 | 1,000 |
| `.or.ke` | Non-profit organisations | 1,000 | 1,000 |
| `.go.ke` | Government institutions | 2,500 | 2,500 |
| `.ac.ke` | Academic institutions | 1,000 | 1,000 |
| `.ne.ke` | Network service providers | 1,500 | 1,500 |
| `.sc.ke` | Schools | 1,000 | 1,000 |

> **Note:** `.go.ke` domains require a letter of authorization from a government ministry.

---

#### Option 2: Truehost Kenya

**Website:** truehost.co.ke  

| Domain Extension | Annual Registration (KES) | Annual Renewal (KES) |
|-----------------|--------------------------|---------------------|
| `.ke` | 1,000 | 1,000 |
| `.co.ke` | 800 | 800 |
| `.com` | 1,290 | 1,290 |
| `.org` | 1,200 | 1,200 |
| `.net` | 1,350 | 1,350 |
| `.africa` | 1,800 | 1,800 |

---

#### Option 3: iHostAfrica Kenya

**Website:** ihostafrica.co.ke  

| Domain Extension | Annual Registration (KES) | Annual Renewal (KES) |
|-----------------|--------------------------|---------------------|
| `.co.ke` | 900 | 900 |
| `.ke` | 1,100 | 1,100 |
| `.com` | 1,400 | 1,400 |
| `.org` | 1,300 | 1,300 |
| `.net` | 1,450 | 1,450 |

---

#### Option 4: Kenya Domains (Faradnet)

**Website:** kenyadomains.com  

| Domain Extension | Annual Registration (KES) | Annual Renewal (KES) |
|-----------------|--------------------------|---------------------|
| `.co.ke` | 700 | 700 |
| `.ke` | 950 | 950 |
| `.com` | 1,100 | 1,200 |
| `.africa` | 2,000 | 2,000 |

---

### 5.2 Recommended Domain Names for KatIMS Deployments

| Organisation Type | Suggested Domain | Registrar | Annual Cost (KES) |
|-------------------|-----------------|-----------|-------------------|
| Municipal Government | yourmunicipal.go.ke | KeNIC | 2,500 |
| County Government | countyname.go.ke | KeNIC | 2,500 |
| NGO / CBO | organisationname.or.ke | Truehost | 800 |
| Private Company | companyname.co.ke | iHostAfrica | 900 |
| School / Institution | schoolname.sc.ke | KeNIC | 1,000 |
| Custom .com | katims-yourtown.com | Truehost | 1,290 |

---

## 6. SSL Certificate Costs

HTTPS (SSL/TLS) is mandatory for secure operation of KatIMS.

| SSL Type | Best For | Provider | Annual Cost (KES) |
|----------|---------|----------|-------------------|
| **Free SSL (Let's Encrypt)** | All deployments — automatic renewal | Let's Encrypt via Certbot | **FREE** |
| **Domain Validated (DV)** | Basic commercial use | Truehost / iHostAfrica | 2,000–4,000 |
| **Organisation Validated (OV)** | Business / NGO credibility | DigiCert / Comodo | 8,000–15,000 |
| **Extended Validation (EV)** | Government, financial institutions | DigiCert | 20,000–40,000 |
| **Wildcard SSL** | Multiple subdomains (*.domain.co.ke) | Truehost | 10,000–18,000 |

> **Recommendation:** Use **Let's Encrypt (Free)** for all standard deployments. It is industry-standard, auto-renews every 90 days, and is trusted by all major browsers.

---

## 7. Email Hosting Costs

KatIMS requires SMTP email for sending notifications. Options:

### 7.1 Google Workspace (Recommended)

| Plan | Accounts | Storage | Monthly per User (KES) | 10 Users/Month (KES) |
|------|----------|---------|----------------------|---------------------|
| Starter | Up to 300 | 30 GB | 650 | 6,500 |
| Business Standard | Unlimited | 2 TB | 1,290 | 12,900 |
| Business Plus | Unlimited | 5 TB | 1,935 | 19,350 |

### 7.2 Zoho Mail

| Plan | Accounts | Storage | Monthly per User (KES) | 10 Users/Month (KES) |
|------|----------|---------|----------------------|---------------------|
| Free (Mail Lite) | 5 | 5 GB | 0 | 0 |
| **Mail Lite (purchased)** | Unlimited | 5 GB | **500** | **5,000** |
| Mail Premium | Unlimited | 50 GB | 645 | 6,450 |

> **Actual purchased price:** KES 500 per person per month (Zoho Mail Lite).

### 7.3 Truehost Business Email (Kenya)

| Plan | Accounts | Storage | Monthly (KES) | Annual (KES) |
|------|----------|---------|--------------|--------------|
| Starter Email | 5 | 5 GB | 500 | 6,000 |
| Business Email | 25 | 25 GB | 1,500 | 18,000 |
| Enterprise Email | Unlimited | 50 GB | 3,500 | 42,000 |

### 7.4 SendGrid / Mailgun (Transactional Only — For System Emails)

> If you only need the system to send automated emails (not user mailboxes):

| Provider | Free Tier | Paid (per 1,000 emails) | KES Equivalent |
|----------|-----------|------------------------|----------------|
| SendGrid | 100 emails/day | $0.10 | KES 13 |
| Mailgun | 1,000 emails/month | $0.80/1,000 | KES 103 |
| Amazon SES | 62,000 emails/month (if on AWS) | $0.10/1,000 | KES 13 |

---

## 8. Developer Contributions & Service Fees

Deploying and maintaining KatIMS requires ongoing developer involvement. These costs are a real and necessary part of the total budget and must be planned for alongside infrastructure costs.

Developer services fall into four categories: **initial setup**, **monthly retainer**, **annual support contract**, and **change request / new feature development**.

---

### 8.1 Initial Deployment & Setup Fee (One-Time)

This is the cost for the developer to install, configure, and hand over a working KatIMS instance. It is a one-time fee paid at the start of the engagement.

| Service | Description | Cost (KES) |
|---------|-------------|-----------|
| **Server provisioning** | Setting up the VPS, installing Docker, Nginx, PostgreSQL, firewall rules | 5,000–10,000 |
| **Application deployment** | Deploying the KatIMS application (frontend + backend + database) on the server | 8,000–15,000 |
| **Domain & DNS configuration** | Pointing the custom domain to the server, setting up DNS records | 2,000–4,000 |
| **SSL certificate setup** | Installing and configuring HTTPS (Let's Encrypt or paid cert) | 1,500–3,000 |
| **Email SMTP configuration** | Connecting Google Workspace / Zoho / SendGrid to the system | 2,000–4,000 |
| **Environment configuration** | Setting up `.env` variables, admin account, department structure | 3,000–6,000 |
| **Backup automation setup** | Configuring automatic daily database and file backups | 3,000–5,000 |
| **User acceptance testing (UAT)** | Testing all modules with the client before go-live | 5,000–10,000 |
| **Staff training (1 day)** | Training admins and department heads on system use | 10,000–20,000 |
| **Go-live support (1 week)** | On-call developer support during the first week of live operation | 5,000–10,000 |

| Deployment Size | Estimated Setup Fee (KES) |
|----------------|--------------------------|
| Small (≤30 users) | **35,000–60,000** |
| Medium (30–100 users) | **55,000–90,000** |
| Large / Government (100+ users) | **90,000–187,000** |

---

### 8.2 Monthly Developer Retainer

A monthly retainer keeps a developer available for routine system maintenance, monitoring, and minor fixes. This is highly recommended for all live deployments.

| Service Level | What Is Included | Monthly Retainer (KES) |
|--------------|-----------------|------------------------|
| **Basic** | Server health monitoring, security updates, minor bug fixes (up to 4 hours/month) | 8,000–12,000 |
| **Standard** | All Basic + database maintenance, backup verification, performance tuning, up to 8 hours/month | 15,000–25,000 |
| **Premium** | All Standard + priority response (within 4 hours), monthly report, up to 20 hours/month | 30,000–50,000 |
| **Dedicated (Full-time)** | Full-time developer assigned to the system — 160 hours/month | 80,000–150,000 |

> **Recommendation for most deployments:** Standard retainer (KES 15,000–25,000/month) covers all routine needs without overspending.

---

### 8.3 Annual Support & Maintenance Contract

An annual contract is a formalised version of the monthly retainer, often at a discounted rate when paid upfront. It typically covers:

- All software updates and patches
- Security vulnerability monitoring and fixes
- Database optimisation (quarterly)
- Backup integrity verification (monthly)
- System uptime monitoring with alerts
- Up to a defined number of support hours per month
- Annual system health report

| Contract Tier | Hours/Month | Annual Cost (KES) | Monthly Equivalent (KES) |
|--------------|-------------|-------------------|--------------------------|
| Basic Annual | 4 hours | 80,000–120,000 | 6,667–10,000 |
| Standard Annual | 8 hours | 150,000–250,000 | 12,500–20,833 |
| Premium Annual | 20 hours | 300,000–500,000 | 25,000–41,667 |

> **Annual contracts typically save 10–20% compared to paying month-by-month.**

---

### 8.4 Change Requests & New Feature Development

Any work beyond routine maintenance — new features, design changes, module additions, integrations — is billed separately as a change request (CR).

#### Hourly Rate Reference (Kenya, 2026)

| Developer Level | Hourly Rate (KES) | Notes |
|----------------|------------------|-------|
| Junior Developer | 1,500–2,500 | Good for UI changes, simple bug fixes |
| Mid-level Developer | 3,000–5,000 | Most feature development work |
| Senior Developer | 6,000–10,000 | Architecture decisions, complex integrations |
| DevOps / Systems Engineer | 5,000–9,000 | Server, CI/CD, infrastructure work |

#### Common Change Request Cost Estimates

| Change Request | Estimated Effort | Estimated Cost (KES) |
|----------------|-----------------|----------------------|
| Add a new form field to an existing module | 2–4 hours | 6,000–20,000 |
| Add a new report/export | 4–8 hours | 12,000–40,000 |
| Add a new user role with permissions | 8–16 hours | 24,000–80,000 |
| New module (e.g., Leave Management) | 80–160 hours | 240,000–800,000 |
| Mobile app (Android + iOS) | 400–800 hours | 1,200,000–4,000,000 |
| SMS integration (Africa's Talking) | 16–32 hours | 48,000–160,000 |
| Citizen self-service portal | 120–200 hours | 360,000–1,000,000 |
| Custom branding & white-labelling | 8–20 hours | 24,000–100,000 |
| Data migration from old system | 20–60 hours | 60,000–300,000 |
| Integration with external API (e.g., IFMIS, eCitizen) | 40–80 hours | 120,000–400,000 |

---

### 8.5 Developer Cost — 3-Month Breakdown

#### Small Deployment (≤30 Users) — Developer Costs Over 3 Months

| Item | Month 1 (KES) | Month 2 (KES) | Month 3 (KES) | 3-Month Total (KES) |
|------|--------------|--------------|--------------|---------------------|
| Setup & Deployment (one-time) | 45,000 | — | — | 45,000 |
| Monthly Retainer (Basic) | 10,000 | 10,000 | 10,000 | 30,000 |
| **Developer Total** | **55,000** | **10,000** | **10,000** | **75,000** |

#### Medium Deployment (30–100 Users) — Developer Costs Over 3 Months

| Item | Month 1 (KES) | Month 2 (KES) | Month 3 (KES) | 3-Month Total (KES) |
|------|--------------|--------------|--------------|---------------------|
| Setup & Deployment (one-time) | 75,000 | — | — | 75,000 |
| Monthly Retainer (Standard) | 20,000 | 20,000 | 20,000 | 60,000 |
| **Developer Total** | **95,000** | **20,000** | **20,000** | **135,000** |

#### Large / Government Deployment (100+ Users) — Developer Costs Over 3 Months

| Item | Month 1 (KES) | Month 2 (KES) | Month 3 (KES) | 3-Month Total (KES) |
|------|--------------|--------------|--------------|---------------------|
| Setup & Deployment (one-time) | 140,000 | — | — | 140,000 |
| Monthly Retainer (Premium) | 40,000 | 40,000 | 40,000 | 120,000 |
| **Developer Total** | **180,000** | **40,000** | **40,000** | **260,000** |

---

### 8.6 Developer Cost — Annual Breakdown

| Deployment Size | Setup Fee (KES) | Annual Retainer (KES) | **Total Developer Annual (KES)** |
|----------------|-----------------|-----------------------|----------------------------------|
| Small (≤30 users) | 45,000 | 96,000 (8,000 × 12) | **141,000** |
| Medium (30–100 users) | 75,000 | 240,000 (20,000 × 12) | **315,000** |
| Large / Govt (100+ users) | 140,000 | 480,000 (40,000 × 12) | **620,000** |

> **Note:** If paid as an annual contract upfront, the retainer cost reduces by approximately 15%.  
> Example: Standard retainer KES 240,000 × 85% = **KES 204,000** annually.

---

## 9. Total Cost of Ownership Summary (Infrastructure + Developer)

### 9.1 Combined Summary — 3 Months

| Deployment Size | Infrastructure (KES) | Developer (KES) | **Grand Total 3 Months (KES)** |
|----------------|---------------------|-----------------|-------------------------------|
| Small (≤30 users) | 17,100 | 75,000 | **92,100** |
| Medium (30–100 users) | 43,110 | 135,000 | **178,110** |
| Large/Govt (100+ users) | 157,850 | 260,000 | **417,850** |

---

### 9.2 Combined Summary — 12 Months (Annual)

| Deployment Size | Infrastructure (KES) | Developer (KES) | **Grand Total Annual (KES)** |
|----------------|---------------------|-----------------|------------------------------|
| Small (≤30 users, Zoho 5 accounts) | 81,300 | 141,000 | **222,300** |
| Medium (30–100 users) | 163,440 | 315,000 | **478,440** |
| Large/Govt (100+ users) | 588,400 | 620,000 | **1,208,400** |
| Large/Govt (with discounts) | 470,720 | 527,000 | **997,720** |

> **Infrastructure** covers: server, domain, SSL, custom email (Zoho @ KES 500/person), backups.  
> **Developer** covers: setup fee + monthly retainer × 12 months.  
> Change requests for new features are budgeted separately.

---

## 10. Recommended Package by Organisation Size

### Package A — Starter (Municipality Pilot / Small Office)

**Suitable for:** Up to 30 staff users, 1 department  
**Recommended Provider:** iHostAfrica or Truehost  

| Component | Choice | Annual Cost (KES) |
|-----------|--------|-------------------|
| Server | iHostAfrica VPS Gold (2 vCPU / 4 GB) | 50,400 |
| Domain | .co.ke via iHostAfrica | 900 |
| SSL | Let's Encrypt | FREE |
| Custom Email | Zoho Mail Lite — 5 accounts @ KES 500/person/month | 30,000 |
| **Infrastructure Subtotal** | | **KES 81,300** |
| Developer Setup (one-time) | Initial deployment & training | 45,000 |
| Developer Retainer (Basic × 12) | KES 8,000/month | 96,000 |
| **Developer Subtotal** | | **KES 141,000** |
| **TOTAL ANNUAL (All-In)** | | **KES 222,300** |

---

### Package B — Standard (Medium Municipality / County Department)

**Suitable for:** 30–100 users, multiple departments  
**Recommended Provider:** Truehost Cloud or Angani  

| Component | Choice | Annual Cost (KES) |
|-----------|--------|-------------------|
| Server | Truehost Cloud Business (4 vCPU / 8 GB) | 114,000 |
| Domain | .go.ke or .co.ke | 2,500 |
| SSL | Let's Encrypt | FREE |
| Email | Google Workspace Starter (10 accounts) | 78,000 |
| Backup Storage | Object Storage 500 GB | 9,000 |
| **Infrastructure Subtotal** | | **KES 203,500** |
| Developer Setup (one-time) | Initial deployment & training | 75,000 |
| Developer Retainer (Standard × 12) | KES 20,000/month | 240,000 |
| **Developer Subtotal** | | **KES 315,000** |
| **TOTAL ANNUAL (All-In)** | | **KES 518,500** |

---

### Package C — Enterprise (Full County Government)

**Suitable for:** 100+ users, full municipal operations  
**Recommended Provider:** Safaricom Cloud (local data residency)  

| Component | Choice | Annual Cost (KES) |
|-----------|--------|-------------------|
| Server | Safaricom Cloud Professional (8 vCPU / 16 GB) | 336,000 |
| Database | Safaricom Managed DB | 60,000 |
| Domain | .go.ke via KeNIC | 5,000 |
| SSL EV | Sectigo EV Certificate | 14,000 |
| Email | Google Workspace Business (25 accounts) | 387,000 |
| Backup | Dedicated 1 TB cloud backup | 36,000 |
| **Infrastructure Subtotal** | | **KES 838,000** |
| Developer Setup (one-time) | Deployment, UAT, full training programme | 140,000 |
| Developer Retainer (Premium × 12) | KES 40,000/month | 480,000 |
| **Developer Subtotal** | | **KES 620,000** |
| **TOTAL ANNUAL (All-In)** | | **KES 1,458,000** |
| **After Govt Discounts & Annual Contract (~20%)** | | **KES 1,166,400** |

---

## 11. Custom Email Address Pricing

A **custom email address** is a professional email tied to the organisation's own domain — for example `admin@katims.go.ke`, `officer@municipality.co.ke`, or `complaints@yourtown.go.ke`. This replaces generic Gmail or Outlook personal addresses and projects a professional, trustworthy identity for the organisation.

Custom email is separate from the email service used for system notifications (SMTP). It covers staff mailboxes that people use day-to-day for communication.

---

### 11.1 What Custom Email Gives You

| Feature | Personal Gmail | Custom Domain Email |
|---------|---------------|---------------------|
| Address format | `staff@gmail.com` | `staff@municipality.go.ke` |
| Professional appearance | No | Yes |
| Organisational branding | No | Yes |
| Central admin control | No | Yes — admin manages all accounts |
| Account recovery by admin | No | Yes |
| Works with KatIMS SMTP | Yes (limited) | Yes (full control) |
| Storage per user | 15 GB (free) | 5–2,000 GB (paid plan) |

---

### 11.2 Google Workspace (Custom Email on Your Domain)

Google Workspace gives every staff member a `name@yourdomain.co.ke` email, plus Google Drive, Calendar, Meet, and Docs.

**Setup requirement:** You must own a custom domain (e.g., `.co.ke` or `.go.ke`) — covered in Section 5.

| Plan | Monthly per User (KES) | Storage | Best For |
|------|----------------------|---------|---------|
| **Business Starter** | 650 | 30 GB / user | Small teams, pilot deployments |
| **Business Standard** | 1,290 | 2 TB / user | Medium departments |
| **Business Plus** | 1,935 | 5 TB / user | Large organisations |
| **Enterprise** | Custom quote | Unlimited | Full county government |

**Annual cost examples (Google Workspace Business Starter at KES 650/user/month):**

| Number of Staff Accounts | Monthly (KES) | Annual (KES) |
|-------------------------|--------------|-------------|
| 5 accounts | 3,250 | 39,000 |
| 10 accounts | 6,500 | 78,000 |
| 20 accounts | 13,000 | 156,000 |
| 50 accounts | 32,500 | 390,000 |
| 100 accounts | 65,000 | 780,000 |

> **Setup cost:** Developer configuration of Google Workspace with your domain — KES 3,000–6,000 one-time.

---

### 11.3 Zoho Mail (Custom Email — Budget Option)

Zoho Mail is a cost-effective alternative to Google Workspace, especially for organisations that only need email (without Google Drive, Meet, etc.).

| Plan | Monthly per User (KES) | Storage | Best For |
|------|----------------------|---------|---------|
| **Free** (up to 5 users) | 0 | 5 GB / user | Very small pilot |
| **Mail Lite (purchased)** | **500** | 5 GB / user | Small to medium teams |
| Mail Premium | 645 | 50 GB / user | Medium organisations |
| Workplace Standard | 780 | 10 GB / user + apps | Growing teams |

> **Confirmed purchased rate: KES 500 per person per month.**

**Annual cost examples (Zoho Mail Lite at KES 500/user/month):**

| Number of Staff Accounts | Monthly (KES) | Annual (KES) |
|-------------------------|--------------|-------------|
| 5 accounts | 2,500 | 30,000 |
| 10 accounts | 5,000 | 60,000 |
| 20 accounts | 10,000 | 120,000 |
| 50 accounts | 25,000 | 300,000 |
| 100 accounts | 50,000 | 600,000 |

---

### 11.4 Truehost Business Email (Kenya — Local Option)

Truehost offers business email hosting with Kenyan billing (M-Pesa accepted) and local support.

| Plan | Accounts | Storage | Monthly (KES) | Annual (KES) |
|------|----------|---------|--------------|-------------|
| Starter | 5 | 5 GB | 500 | 6,000 |
| Business | 25 | 25 GB | 1,500 | 18,000 |
| Professional | 50 | 50 GB | 3,000 | 36,000 |
| Enterprise | Unlimited | 100 GB | 5,000 | 60,000 |

> **Advantage:** Billed in KES, M-Pesa supported, local Kenyan data centre, easy integration with domain bought through Truehost.

---

### 11.5 Microsoft 365 (Custom Email — Alternative to Google)

Microsoft 365 provides `name@yourdomain.co.ke` email via Outlook, plus Word, Excel, Teams, and SharePoint.

| Plan | Monthly per User (USD) | Monthly per User (KES) | Annual per User (KES) |
|------|----------------------|----------------------|----------------------|
| Microsoft 365 Business Basic | $6 | 774 | 9,288 |
| Microsoft 365 Business Standard | $12.50 | 1,613 | 19,350 |
| Microsoft 365 Business Premium | $22 | 2,838 | 34,056 |

**Annual cost examples (M365 Business Basic at KES 774/user/month):**

| Number of Staff Accounts | Annual (KES) |
|-------------------------|-------------|
| 5 accounts | 46,440 |
| 10 accounts | 92,880 |
| 25 accounts | 232,200 |
| 50 accounts | 464,400 |

---

### 11.6 Custom Email — Side-by-Side Comparison (10 Users, Annual)

| Provider | Rate per User/Month (KES) | Annual Cost (10 Users) | Storage | Local Billing | Included Apps |
|----------|--------------------------|----------------------|---------|--------------|--------------|
| Zoho Mail Lite | **500** | **KES 60,000** | 5 GB/user | No | Email only |
| Truehost Business | (flat plan) | **KES 18,000** (up to 25 users) | 25 GB total | Yes (M-Pesa) | Email only |
| Google Workspace Starter | 650 | **KES 78,000** | 30 GB/user | No | Gmail, Drive, Meet, Docs |
| Microsoft 365 Basic | 774 | **KES 92,880** | 1 TB/user | No | Outlook, Teams, OneDrive |

> **Best value for most KatIMS deployments:** Truehost Business (flat plan covering up to 25 users) where local billing matters; Zoho Mail Lite (KES 500/person) for straightforward per-user billing; Google Workspace Starter for organisations that want the full productivity suite.

---

### 11.7 Custom Email — Added to Package Totals

> Zoho Mail Lite rate used: **KES 500 per person per month** (actual purchased price).

#### Package A — Starter (5 custom email accounts)

| Email Option | Calculation | Annual Cost (KES) | Package A Total (KES) |
|-------------|------------|------------------|----------------------|
| Zoho Mail Free (up to 5) | Free tier | 0 | 192,300 |
| **Zoho Mail Lite (5 accounts)** | 5 × KES 500 × 12 | **30,000** | **222,300** |
| Google Workspace Starter (5) | 5 × KES 650 × 12 | 39,000 | 231,300 |

#### Package B — Standard (10 custom email accounts)

| Email Option | Calculation | Annual Cost (KES) | Package B Total (KES) |
|-------------|------------|------------------|----------------------|
| Truehost Business (up to 25) | Flat plan | 18,000 | 536,500 |
| **Zoho Mail Lite (10 accounts)** | 10 × KES 500 × 12 | **60,000** | **578,500** |
| Google Workspace Starter (10) | 10 × KES 650 × 12 | 78,000 | 596,500 |

#### Package C — Enterprise (25 custom email accounts)

| Email Option | Calculation | Annual Cost (KES) | Package C Total (KES) |
|-------------|------------|------------------|----------------------|
| Truehost Business (up to 25) | Flat plan | 18,000 | 1,476,000 |
| **Zoho Mail Lite (25 accounts)** | 25 × KES 500 × 12 | **150,000** | **1,608,000** |
| Google Workspace Business Standard (25) | 25 × KES 1,290 × 12 | 387,000 | 1,845,000 |

---

## 12. Payment Plans & Notes

### 12.1 Kenyan Hosting Payment Methods

Most Kenyan providers accept:

- **M-Pesa Paybill / Till Number** — iHostAfrica, Truehost, Angani, Safaricom Cloud
- **Bank Transfer** — All providers
- **Credit/Debit Card** (Visa/Mastercard) — All providers
- **PayPal** — Truehost, DigitalOcean, AWS
- **Cheque** — Safaricom Cloud (for government accounts with LPO)

### 12.2 Government Procurement Notes

- Government entities must follow **Public Procurement and Asset Disposal Act (PPADA)** guidelines.
- Hosting purchases above KES 50,000 typically require an **LPO (Local Purchase Order)** and may need competitive quotations from at least three vendors.
- Safaricom Cloud and Truehost are both registered on the **Government eSourcing System (GeM)** and can issue ETRs (Electronic Tax Register receipts).
- Google Workspace for Government (`.go.ke` domains) may qualify for special government pricing — contact Google Kenya partner directly.

### 12.3 Cost-Saving Tips

1. **Pay Annually** — Most Kenyan providers offer 10–20% discount for annual upfront payment vs. monthly billing.
2. **Use Let's Encrypt SSL** — Free, auto-renewing, trusted by all browsers — no reason to pay for basic SSL.
3. **Use Zoho Mail Free** for up to 5 custom email accounts at zero cost.
4. **Bundle Domain + Hosting + Email** — Truehost offers bundles that reduce the combined cost.
5. **Start Small** — Begin with a Starter package and scale up as user numbers grow.
6. **Negotiate** — Safaricom and Truehost both accept negotiation for government/institutional contracts.
7. **Sign annual developer contract** — Saves 10–15% vs. monthly retainer billing.
8. **Consolidate providers** — Using the same provider for hosting, domain, and email reduces administration and often gets you better support.

### 12.4 Disclaimer

Prices shown are based on publicly available rates as of **April 2026** and are subject to change. Always confirm current pricing directly with the provider before procurement. USD-based costs depend on the prevailing KES/USD exchange rate.

---

*Document Prepared for KatIMS (Katito Information Management System) Deployment Planning*  
*All prices in Kenya Shillings (KES) unless stated*  
*Exchange rate used: 1 USD = KES 129*
