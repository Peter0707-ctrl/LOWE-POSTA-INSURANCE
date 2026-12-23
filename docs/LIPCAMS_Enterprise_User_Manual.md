# LIPCAMS — Enterprise User Manual & Executive Presentation Guide

**System Name:** LÖWE Parcel & Cargo Insurance Management System (**LIPCAMS**)  
**Partners:** LÖWE Insurance Agency (Direct Risk Carrier & Claims Payer) × Tanzania Posts Corporation (**POSTA**) · Regulated under **TIRA Guidelines & TIRAMIS**  
**Document Classification:** Enterprise Operations Manual & Executive Pitch Playbook  
**Version:** 2.0 (Production & Pitch-Ready Edition)  
**Supported Languages:** English (`EN`) & Kiswahili (`SW`)  
**Network Footprint:** All **31 Regions** & **187 POSTA Branches** across Tanzania Mainland (26 regions) & Zanzibar (5 regions — Unguja & Pemba)

---

> [!IMPORTANT]
> **How to Use This Manual**
> - **For Operations & Training:** Use Sections 2–5 to train every POSTA branch clerk, LÖWE underwriter, finance officer, claims assessor, auditor, and administrator on every screen and every button they own.
> - **For Executive Presentations & Pitches:** Use **Section 1 (Architecture)**, **Section 6 (Tariffs & Authority Controls)**, and **Section 8 (10-Minute Live Demo Script & Board Q&A)** to deliver a high-impact boardroom demo.

---

## 1. Executive Overview & End-to-End Architecture

**LIPCAMS** digitizes the complete lifecycle of parcel and cargo transit insurance at every Tanzania Posts Corporation (POSTA) counter — from initial risk capture and instant premium quotation to delegated underwriting, payment reconciliation, verifiable 2-page PDF/QR certificate issuance, bi-directional transit tracking, tamper-evident QR/OTP counter handover, and automated claims & revenue settlement.

### End-to-End Operational Flow

```mermaid
flowchart LR
    A["1. POSTA Counter\nBook Parcel + Dispatch Photo\n+ Contract of Cover"] --> B["2. Underwriting Engine\nAuto-Quote + Risk Class A-E\n+ Delegated Authority Gate"]
    B --> C["3. Finance & Settlement\nRecord & Reconcile Premium\n(POSTA / Mobile Money / Bank)"]
    C --> D["4. Certificate Issuance\n2-Page Bilingual PDF + QR\n+ Parcel Sticker Label"]
    D --> E["5. Transit & Tracking\nLive Milestones + Public Track\n+ SMS/WhatsApp Alerts"]
    E --> F["6. Destination Counter Handover\nCustomer QR Scan OR\n6-Digit OTP Assisted Release"]
    F -->|"Parcel OK"| G["DELIVERED_OK\nSigned Proof of Delivery"]
    F -->|"Damaged / Missing"| H["DELIVERY_DISPUTED\nPhoto Evidence + Auto-Claim\nto LÖWE Claims Register"]
```

### Key Enterprise Differentiators (Why LIPCAMS Wins)
1. **Zero Unauthorized Cover (Hard Server-Side Gating):** A policy certificate *cannot* be issued unless underwriting is `Approved` AND payment is `Reconciled` by Finance.
2. **Delegated Underwriting Authority (DUA) Enforcement:** Limits are enforced in backend code (not just UI) — a standard Underwriter cannot approve above TZS 5,000,000 or Risk Class D/E; the system automatically blocks and escalates to a Senior Underwriter.
3. **Dual-Control Maker-Checker Governance:** Tariff updates, DUA limit changes, policy cancellations, and premium refunds require a second independent approver (`Checker ≠ Maker`).
4. **Counter-Verified Chain of Custody (QR + 6-Digit OTP + Photos):** Prevents post-pickup fraudulent claims by requiring dispatch photos at origin and either smartphone QR self-inspection OR feature-phone 6-digit OTP assisted sign-off at the destination POSTA counter.
5. **Low-Bandwidth & Rural Tanzania Ready:** Route-level code splitting (`17.7 KB` core shell), automatic client-side photo compression (`4–8 MB` phone photos compressed to `~120 KB`), gzip compression, automatic network retries, and SMS OTP fallback for customers without smartphones or internet.

---

## 2. Public Self-Service Portal & Global Controls

Before signing in, customers, shippers, receivers, regulators, and insurers can use the public portal without an account.

### 2.1 Public Landing Page (`/`)

| Element / Button | Location | Detailed Function & Purpose |
| :--- | :--- | :--- |
| **LÖWE LIPCAMS Logo** | Top-left navbar | Brand anchor with official Lion Shield emblem. |
| **How It Works** | Top-center navbar | Smooth-scrolls to the 4-step end-to-end transit protection overview. |
| **Track Parcel** | Top-center navbar | Switches the floating hero search bar to **Track Parcel** mode and focuses the input. |
| **Verify Policy** | Top-center navbar | Switches the floating hero search bar to **Verify Policy** mode and focuses the input. |
| **`EN` / `SW` Toggle** | Top-right navbar | Instantly switches the entire interface (labels, notifications, contracts, errors) between English and Kiswahili. Persists in browser storage. |
| **`Staff Sign In`** | Top-right navbar | Navigates to the authorized staff Login screen. *(Public self-registration is disabled; accounts are provisioned exclusively by Admins.)* |
| **Interactive 31-Region POSTA Map Nodes** | Hero background | Displays bi-directional send/receive parcel flows across all 26 Mainland Tanzania regions and 5 Zanzibar regions. **Clicking any regional node** opens a clean popover listing all POSTA branches in that region. |
| **`Track Parcel` / `Verify Policy` Tabs** | Floating white search dock | Toggles whether the search input queries a POSTA Tracking Number / Insurance Ref (`TZP...` / `LOWE-POSTA-...`) or a Policy Certificate Number (`LIP-2026-...`). |
| **`Check Status` / `Verify Policy` Submit** | Floating white search dock | Executes instant public lookup and opens the dedicated **Public Track** or **Verify Policy** results page. |
| **Footer Policy Verification Input (`→`)** | Footer (top-left) | Quick certificate verification directly from the footer. |
| **Footer Navigation Links & Icons** | Footer | Shortcuts to Track Parcel, Verify Policy, How It Works, Staff Sign In, and contact info. |

### 2.2 Public Sub-Pages (No Login Required)

| Page | Key Buttons | Detailed Function |
| :--- | :--- | :--- |
| **Staff Sign In (`/login`)** | `← Back to Home` (topbar) / `← Home` (card), `Sign In`, `Verify Policy`, `Track Parcel`, **Demo Persona Cards** *(Pitch Mode only)* | Authenticates staff with Username + Password (+ optional 6-digit MFA TOTP code). Includes invisible anti-bot honeypot & 5-attempt lockout protection. In Pitch Mode, clicking any Demo Persona card performs 1-click role login to demonstrate separation of duties. |
| **Public Track Parcel (`/track`)** | `← Back to Home`, `Track Now` / `Check Status`, `Verify Policy Certificate` | Accepts either a **POSTA Tracking ID** (`TZP...`) or **Insurance Reference** (`LOWE-POSTA-...`). Shows a 5-stage visual progress bar (`Booked → In Transit → Arrived at Branch → Handover Pending → Delivered / Disputed`), masked receiver name, active coverage summary, and transit event log. |
| **Public Verify Policy (`/verify`)** | `← Back to Home`, `Verify Certificate` | Performs **data-minimized public authenticity verification** (designed for regulators, customs, or receivers). Displays validity badge (`ACTIVE / VALID`), insurer, cover dates, territory, product code, and **masked insured name** (protects PII). |
| **Customer Handover Inspection (`/handover/{token}`)** | `← Back to Home`, `Add Condition Photo (Camera/Gallery)`, `Parcel Received in Good Condition (Confirm OK)`, `Report Damage / Shortage (Dispute & Auto-Claim)` | Opened when a customer scans the counter QR code or parcel label sticker on their phone. Customer inspects the parcel at the POSTA counter, views origin dispatch photos for comparison, enters their name + optional ID + 6-digit OTP, optionally uploads condition photos (auto-compressed), and submits either **`DELIVERED_OK`** or **`DELIVERY_DISPUTED`** (which automatically opens a linked claim in LÖWE's Claims Register). |

### 2.3 Authenticated Global Topbar & Sidebar Controls (All Logged-In Roles)

| Control / Button | Location | Detailed Function |
| :--- | :--- | :--- |
| **Collapse Sidebar (`<` / `>`)** | Sidebar top-right (PC) | Collapses the sidebar into a compact icon rail to maximize workspace width for large tables. |
| **Mobile Menu (`☰`)** | Topbar left (Mobile/Tablet) | Opens the slide-over navigation drawer on smartphones and tablets. |
| **Role Switcher Dropdown** *(Pitch Mode)* | Topbar right | Allows presenters to switch instantly between any of the 9 seeded personas without typing passwords during a live demo. Automatically hidden in production when `ENABLE_DEMO_QUICK_LOGIN=false`. |
| **`EN` / `SW` Toggle** | Topbar right | Live bilingual switcher across all portals and notifications. |
| **Profile Avatar Chip** | Topbar right | Displays staff photo/initials, name, and role; clicking opens **Account Settings**. |
| **`Sign Out`** | Topbar right | Immediately revokes the active server session token, logs an audit entry, and returns to the Landing Page. |
| **Idle Timeout Modal** *(Automatic at 14:00)* | Center overlay | After 14 minutes of inactivity, warns the user with a 60-second countdown. Buttons: **`Stay Signed In`** (pings server to extend session 15 more mins) or **`Sign Out`**. Auto-logs out strictly at 15 minutes. |
| **Network Status Banner** *(Automatic)* | Top edge | Appears automatically only if internet drops (`No internet connection — waiting to reconnect...`) and clears when connection returns. |

---

## 3. Enterprise Role Matrix & Demo Credentials

LIPCAMS enforces strict **Role-Based Access Control (RBAC)** on both the frontend navigation and every backend API endpoint.

### 3.1 Seeded Demo Personas (All Passwords: `Password123!`)

| # | Role Code | Portal | Demo Username | Persona Name | Core Mandate |
| :---: | :--- | :---: | :--- | :--- | :--- |
| 1 | `posta_branch` | POSTA | `posta_officer` | Amina Juma (POSTA Dar Central) | Front-counter parcel intake, quotes, dispatch photos, QR/OTP handover, initial claim notices. |
| 2 | `posta_admin` | POSTA | `posta_admin` | Juma Bakari (POSTA Operations Admin) | Oversees all POSTA operations, creates/manages POSTA staff, monitors branch analytics, settlement, webhooks & SMS. |
| 3 | `lowe_ops` | LÖWE | *(Provisioned by Admin)* | LÖWE Operations Officer | Front-office LÖWE operations: shipment intake support, handover desk, payment recording, certificate issuance, claims intake. |
| 4 | `underwriter` | LÖWE | `lowe_underwriter` | Neema Mwakalinga (LÖWE Underwriter) | Evaluates quotes & risk classes; approves standard risks up to **TZS 5,000,000** (Classes A–C); escalates D/E. |
| 5 | `senior_underwriter` | LÖWE | `lowe_senior_uw` | David Kessy (LÖWE Senior Underwriter) | High-value underwriting up to **TZS 100,000,000** (Classes A–E), Checker for Maker-Checker approvals, evidence & claims oversight. |
| 6 | `finance` | LÖWE | `lowe_finance` | Grace Massawe (LÖWE Finance) | Records & reconciles premium payments, issues certificates, manages LÖWE Claims Reserve / Operations & POSTA partner settlement, proposes/approves refunds. |
| 7 | `claims_officer` | LÖWE | `lowe_claims` | Hassan Mfinanga (LÖWE Claims) | Investigates disputed deliveries & claims, reviews dispatch vs. handover photo evidence, sets reserves & approves/settles claims. |
| 8 | `auditor` | LÖWE | `lowe_auditor` | Beatrice Shirima (Compliance Auditor) | Independent read-only oversight of immutable audit trails, portfolio analytics, active policies, and settlement statements. |
| 9 | `lowe_admin` | LÖWE | `lowe_admin` | Emmanuel Nyerere (LÖWE / LIPCAMS Admin) | Full LÖWE agency administration: underwriting, finance, claims, tariffs, Maker-Checker, integrations, and managing LÖWE staff. |
| 10 | `super_admin` | Both | `super_admin` | System Super Admin | Unrestricted platform governance across BOTH POSTA and LÖWE portals, all user accounts, system reset, and full audit visibility. |

### 3.2 Complete 10-Role × 18-Module Access Matrix

| Sidebar Module | `posta_branch` | `posta_admin` | `lowe_ops` | `underwriter` | `senior_uw` | `finance` | `claims_officer` | `auditor` | `lowe_admin` | `super_admin` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **1. Overview (Dashboard)** | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| **2. POSTA Shipments** | ✓ | ✓ | ✓ | — | — | — | — | — | — | ✓ |
| **3. Pickup & Handover Desk** | ✓ | ✓ | ✓ | — | — | — | — | — | — | ✓ |
| **4. Quote Calculator** | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — | ✓ | ✓ |
| **5. Underwriting Queue** | — | — | — | ✓ | ✓ | — | — | — | ✓ | ✓ |
| **6. Payments & Certificates** | — | — | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | ✓ |
| **7. Policies & Certificates** | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| **8. Commission & Settlement** | — | ✓ | — | — | — | ✓ | — | ✓ | ✓ | ✓ |
| **9. Claims Register** | ✓ | ✓ | ✓ | — | ✓ | — | ✓ | — | ✓ | ✓ |
| **10. Disputed & Photo Evidence** | — | ✓ | — | — | ✓ | — | ✓ | — | ✓ | ✓ |
| **11. Branch Analytics** | — | ✓ | — | — | ✓ | ✓ | — | ✓ | ✓ | ✓ |
| **12. Customer SMS Log** | ✓ | ✓ | ✓ | — | — | — | ✓ | — | ✓ | ✓ |
| **13. Tariffs & Governance** | — | — | — | ✓ | ✓ | ✓ | — | — | ✓ | ✓ |
| **14. Staff & Role Management** | — | POSTA Only | — | — | — | — | — | — | LÖWE Only | ALL Portals |
| **15. Integrations & SMS** | — | ✓ | — | — | — | — | — | — | ✓ | ✓ |
| **16. Audit Log & Reports** | — | ✓ | — | — | ✓ | ✓ | — | ✓ | ✓ | ✓ |
| **17. Verify Policy** | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| **18. Account Settings** | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

---

## 4. Detailed Module-by-Module & Button-by-Button Reference

This section explains **every single screen and button** in LIPCAMS, what it triggers, and the business rule behind it.

---

### Module 1: Overview (Dashboard)
*Accessible by: All 10 roles (content, KPIs, and shortcut buttons adapt automatically to the active role — with dedicated first-screen layouts for **Claims Officer** and **Compliance Auditor**).*

- **Formless Dynamic Salutation:** Time-aware typewriter greeting (`Good Morning / Afternoon / Evening`) with active role, branch context, and role identity badge (`Claims Assessment Desk · Write Authority` for Claims Officer; `READ-ONLY AUDIT MODE · Zero Write Access` for Compliance Auditor).
- **Role-Adaptive KPI Cards:**
  - *Standard Operational Roles (POSTA, Underwriting, Finance, Admins):* Total Shipments, Awaiting Underwriting, Active Policies, Reconciled Premium TZS + Quoted Premium by Product & Delivery Funnel charts.
  - *Claims Officer (`claims_officer`):* **Open Claims**, **Disputed Deliveries**, **Claims Reserves (TZS)**, **Approved / Settled (TZS)** + **Active Claims Assessment Queue** & **Disputed Handover Watchlist**.
  - *Compliance Auditor (`auditor`):* **Immutable Audit Events**, **Active Policies**, **Reconciled Premium (TZS)**, **High-Risk Branches (Loss Ratio)** + **Recent Immutable Audit Trail** & **Compliance Oversight Card**.

| Button | Visible To | Exact Function |
| :--- | :--- | :--- |
| **`Manage Shipments`** | `posta_branch`, `posta_admin`, `lowe_ops`, `super_admin` | Jumps directly to the POSTA Shipments intake & dispatch register. |
| **`Review Queue`** | `underwriter`, `senior_underwriter`, `lowe_admin`, `super_admin` | Jumps to the Underwriting Queue to process Pending/Referred risks. |
| **`Payments & Certificates`** | `finance`, `lowe_ops`, `lowe_admin`, `super_admin` | Opens the Payment Ledger & Certificate Issuance workbench. |
| **`Claims Register`** | `claims_officer`, `lowe_admin`, `super_admin` | Opens active loss notices and claims assessment queue. |
| **`Audit & Reports`** | `auditor`, `lowe_admin`, `super_admin` | Opens immutable audit trail and CSV/PDF export reports. |
| **`Check Status` (Quick Track)** | All roles | Searches any POSTA Tracking ID or Insurance Ref inline and shows status, quoted premium, and active policy link. |
| **`Verify` (Quick Track)** | All roles | Navigates to the Policy Verification screen. |
| **`View Certificate (LIP-...)`** | All roles (when policy exists) | Opens the live interactive Certificate Preview modal with Download PDF option. |

---

### Module 2: POSTA Shipments
*Accessible by: `posta_branch`, `posta_admin`, `lowe_ops`, `super_admin`.*

The primary front-counter booking and dispatch ledger for insured parcels and cargo. Includes pagination (15 records per page) and instant search/status filtering.

| Button | Exact Function & Backend Behavior |
| :--- | :--- |
| **`Tariff Guide`** | Opens the active LÖWE Tariff Schedule modal (TIRA-aligned) displaying base rates (`LPA`, `IPA`, `LCG`, `ICG`, `FCG`), fragile loading (`+1.00%`), electronics loading (`+0.50%`), minimum premium (`TZS 5,000`), and daily sender accumulation limit (`TZS 15,000,000`). |
| **`+ Register Insured Shipment`** | Opens the New Shipment Booking Modal with **live auto-quoting**, searchable dropdown of all **187 POSTA branches**, optional blank Tracking ID (auto-generates atomic `TZPYYYYMMDD-XXXX` if left empty), Coverage Plan selector (`STANDARD`, `COMPREHENSIVE`, `FRAGILE_SHIELD`), and mandatory **Contract of Cover** checkbox. |
| **`Attach Dispatch Photo`** *(inside booking modal)* | Lets the clerk capture/select a pre-dispatch parcel photo (automatically compressed client-side to ~120 KB for low-internet upload). Required/strongly recommended for Fragile & High-Value Shield. |
| **`Read & Sign Contract of Cover`** *(inside booking modal)* | Opens the full bilingual (`EN`/`SW`) Contract of Cover modal detailing covered perils, excess/deductible terms, and exclusions. Clicking **`Accept & Sign Contract`** stamps `contract_accepted = true` + timestamp + contract version (`LIPCAMS-CONTRACT-v1.0`). |
| **`Calculate & Submit`** *(inside booking modal)* | Validates all fields, checks for duplicate tracking ID, computes the locked Quote & Risk Class (`A`–`E`), runs anti-fraud accumulation checks, uploads the dispatch photo (if attached), logs an audit event, and queues a customer SMS confirmation. |
| **`LIP-2026-XXXXXX`** *(row certificate button)* | Opens the Certificate Preview modal for an issued policy (view details, QR code, or download 2-page PDF). |
| **`Label`** *(row action)* | Downloads a printable **Insured Parcel Sticker Label PDF** (`LABEL-TZP....pdf`) containing the Tracking ID, Insurance Ref, Route, Coverage Plan, and a **scannable QR Code** that customers can scan upon arrival at the destination POSTA branch. |
| **`Photo`** *(row action)* | Uploads additional timestamped condition photos to the shipment's tamper-evident evidence gallery (auto-compressed before upload). |
| **`Dispatch`** *(row action, shown when `BOOKED`)* | Advances parcel custody status from `BOOKED` to `IN_TRANSIT`, records a shipment transit event, and triggers an in-transit SMS alert. |
| **`Handover / QR`** *(row action)* | Generates a time-limited (**30-minute expiring**) Handover Token, QR Code, and **6-Digit SMS OTP**, and opens the **Handover QR & Assisted Counter Release Modal** (supports both Customer Smartphone QR Scan AND Officer-Assisted 6-Digit OTP release for non-smartphone customers). |

---

### Module 3: Pickup & Handover Desk
*Accessible by: `posta_branch`, `posta_admin`, `lowe_ops`, `super_admin`.*

A dedicated destination-branch counter workspace built specifically for parcel arrivals and customer release without clutter.

| Button | Exact Function & Backend Behavior |
| :--- | :--- |
| **`Label`** | Downloads the printable QR Parcel Sticker PDF (`LABEL-...pdf`). |
| **`Mark Arrived at Branch`** *(shown when `BOOKED` or `IN_TRANSIT`)* | Marks the shipment as `ARRIVED_BRANCH`, logs the arrival timestamp/location, and triggers a pickup-ready SMS notification to the receiver. |
| **`Generate QR / OTP Handover`** *(or `Open Handover Modal`)* | Generates/opens the expiring 30-minute QR code and 6-digit OTP modal. Inside the modal: **`Open Customer Page`** (opens mobile inspection view), **`Copy Link`**, **`Upload Counter Photo`**, and **`Complete Assisted Counter Handover`** (verifies the receiver's 6-digit OTP + ID number + condition OK/Disputed directly at the counter; locks after 5 failed OTP attempts). |

---

### Module 4: Quote Calculator
*Accessible by: `posta_branch`, `posta_admin`, `lowe_ops`, `underwriter`, `senior_underwriter`, `lowe_admin`, `super_admin`.*

A fast, zero-commitment counter estimator so clerks and underwriters can answer *"How much is insurance for this parcel?"* in 3 seconds before registering a shipment.

| Button | Exact Function |
| :--- | :--- |
| **Live Form Inputs (Type, Territory, Commodity, Plan, Declared Value)** | Calls `/api/v1/quotes/estimate` dynamically and displays real-time Net Premium, Loadings, VAT/Levy/Stamp Duty, Total Premium (TZS), Risk Class (`A`–`E`), Referral Flags, and Excess Terms. |
| **Coverage Plan Cards (`STANDARD` / `COMPREHENSIVE` / `FRAGILE_SHIELD`)** | Clickable side-by-side bilingual comparison cards showing exact perils covered, rate adjustments (`+0.00%`, `+0.35%`, `+0.50%`), and deductibles. |
| **`Proceed to Book Shipment`** *(for roles with booking permission)* | Navigates directly to **POSTA Shipments** to convert the customer's inquiry into an insured booking. |

---

### Module 5: Underwriting Queue
*Accessible by: `underwriter`, `senior_underwriter`, `lowe_admin`, `super_admin`.*

The core risk assessment & Delegated Underwriting Authority (DUA) enforcement desk.

| Button | Exact Function & Backend Behavior |
| :--- | :--- |
| **Status Filter (`All / Pending / Referred / Approved / Issued / Declined`)** | Filters the live underwriting work queue. |
| **`Review`** *(row button)* | Loads the shipment into the right-hand **Underwriting Review Panel**, displaying full route, declared value, commodity, quote breakdown, referral flags, sender/receiver details, dispatch photos, and the logged-in user's **Active Authority Limit** (e.g., `Max TZS 5,000,000` for Underwriter vs `Max TZS 100,000,000` for Senior Underwriter). |
| **`Approve`** | Records an `Approved` underwriting decision with selected Reason Code & Notes. **Server-side DUA check:** If the shipment exceeds the user's max value limit or is Risk Class `D`/`E` without authority, the server **rejects the approval** with a clean Option 4 warning and requires escalation to a Senior Underwriter. |
| **`Refer / Escalate`** | Moves the shipment to `Referred` status and escalates it to `senior_underwriter` with documented underwriting notes. |
| **`Decline`** | Permanently declines coverage (`Declined`) with mandatory reason code and notes, preventing payment or certificate issuance. |
| **`View Certificate`** *(shown once Issued)* | Opens the Certificate Preview modal. |

---

### Module 6: Payments & Certificates
*Accessible by: `finance`, `lowe_ops`, `underwriter`, `senior_underwriter`, `lowe_admin`, `super_admin`.*

Controls the strict financial gate between underwriting approval and legal policy issuance.

| Button | Who Can Click | Exact Function & Backend Behavior |
| :--- | :--- | :--- |
| **`+ Record Premium Payment`** | `finance`, `lowe_ops`, `lowe_admin`, `super_admin` | Opens the Payment Recording modal to log premium receipt via **POSTA Counter Settlement**, **M-Pesa / Tigo Pesa / Airtel Money**, **Bank Transfer / NMB / CRDB**, or **GePG** adapter with Receipt/Transaction ID. |
| **`Reconcile`** *(Payment Ledger row)* | `finance`, `lowe_admin`, `super_admin` | Confirms funds received and flips payment status from `Pending` to **`Reconciled`**, unlocking certificate issuance. Logged immutably with reconciler ID & timestamp. |
| **`Refund (MC)`** *(Payment Ledger row)* | `finance`, `lowe_admin`, `super_admin` | Opens an **Option 4 prompt modal** asking for a refund justification (min 5 chars) and submits a **Maker-Checker** refund request (`MC #...`) to Tariffs & Governance. |
| **`Issue Certificate`** *(Ready-to-Issue queue)* | `finance`, `underwriter`, `senior_underwriter`, `lowe_ops`, `lowe_admin`, `super_admin` | **Hard Gate Check:** Only succeeds when `Shipment.status == Approved` AND `Payment.reconciliation_status == Reconciled`. Generates atomic `LIP-YYYY-XXXXXX` policy number, cryptographic verification token, cover dates, and queues SMS/WhatsApp confirmation. |
| **`View`** *(Active Policy row)* | All viewers of this screen | Opens the interactive Certificate Preview modal with verification QR code. |
| **`PDF`** *(Active Policy row)* | All viewers of this screen | Downloads the official **2-Page Bilingual PDF Certificate** (Page 1: Cover Schedule, Premium Breakdown, QR Verification Seal; Page 2: Full Signed Contract of Cover, Perils, Excess & Exclusions). |
| **`Cancel`** *(Active Policy row)* | `finance`, `underwriter`, `senior_underwriter`, `lowe_admin`, `super_admin` | Opens an **Option 4 prompt modal** for cancellation reason and submits a **Maker-Checker** policy cancellation request (cannot be unilaterally cancelled without a second Checker). |

---

### Module 7: Policies & Certificates
*Accessible by: All 10 roles.*

Dedicated searchable directory of all issued insurance certificates (`Active` and `Cancelled`).

| Button | Exact Function |
| :--- | :--- |
| **Search & Status Filter (`All / Active / Cancelled`)** | Instantly filters by Policy Number (`LIP-...`), Tracking ID, Insured Name, or Product Code. |
| **`Public Verify Tool`** | Jumps to the Verify Policy screen to test external certificate verification. |
| **`View`** | Opens the interactive Certificate Preview modal. |
| **`PDF`** | Downloads the official 2-Page Verifiable PDF Policy Certificate. |
| **`Cancel`** *(authorized roles only)* | Opens the **Option 4** Maker-Checker cancellation request prompt. |

---

### Module 8: Commission & Settlement
*Accessible by: `finance`, `posta_admin`, `auditor`, `lowe_admin`, `super_admin`.*

Automates transparent premium allocation and partner settlement across **LÖWE Claims Reserve Pool** (dedicated direct claims payout fund, default **70%**), **LÖWE Operations Revenue** (default **20%** — total **90% retained by LÖWE** as direct risk carrier & claims payer), and **POSTA Partner Share** (default **10%**).

| Button | Who Can Click | Exact Function |
| :--- | :--- | :--- |
| **Date Range Inputs (`From` / `To`) + `Filter`** | All viewers | Recalculates the settlement statement and itemized reconciled ledger for any accounting period (e.g. monthly POSTA remittance). |
| **`Settlement CSV`** | All viewers | Exports an Excel-ready CSV settlement statement with exact LÖWE Claims Reserve, LÖWE Operations, and POSTA shares per policy. |
| **`Statement PDF`** | All viewers | Generates and downloads an executive **Formatted LÖWE × POSTA Settlement Statement PDF** ready for finance sign-off. |
| **`Print`** | All viewers | Opens browser print layout for physical filing. |
| **`Save Allocation`** | `finance`, `lowe_admin`, `super_admin` | Updates the LÖWE Claims Reserve / LÖWE Operations / POSTA allocation percentages (strictly validated server-side to total **exactly 100.0%**). |

---

### Module 9: Claims Register
*Accessible by: `posta_branch`, `posta_admin`, `lowe_ops`, `senior_underwriter`, `claims_officer`, `lowe_admin`, `super_admin`.*

End-to-end First Notice of Loss (FNOL), evidence management, reserve setting, and claims settlement.

| Button | Who Can Click | Exact Function |
| :--- | :--- | :--- |
| **`+ Submit Claim Notice`** | All roles with Claims access | Opens the FNOL modal to lodge a loss/damage/shortage/delay notice linked to an insured shipment, with incident date, loss type, cause, and description. |
| **`Assess`** *(row button)* | `claims_officer`, `senior_underwriter`, `lowe_admin`, `super_admin` | Opens the **Claim Assessment Modal** to transition status (`Notice Received → Under Assessment → Approved / Rejected → Settled`), set **Financial Reserve (TZS)**, set **Approved Settlement Amount (TZS)**, and record assessor findings. |
| **`Upload`** *(row button)* | All roles with Claims access | Attaches supporting claim documents or photos (police abstract, invoice, damage photos; images auto-compressed before upload). |

---

### Module 10: Disputed & Photo Evidence
*Accessible by: `claims_officer`, `senior_underwriter`, `posta_admin`, `lowe_admin`, `super_admin`.*

A visual forensic audit room comparing **Pre-Dispatch Photos** (taken at origin POSTA counter) side-by-side against **Handover / Arrival Photos** (taken at destination pickup), highlighting any `DELIVERY_DISPUTED` shipments and linked auto-claims.

| Button | Exact Function |
| :--- | :--- |
| **Filter Tabs (`All With Media` / `Disputed Only`)** | Quickly isolates contested deliveries that need urgent claims investigation. |
| **`Open Claims Register`** | Jumps directly to the Claims Register to assess reserves or settle the linked claim. |
| **Photo Thumbnails** | Clicking any dispatch or handover photo opens the full-resolution verified image in a new tab with uploader name, stage badge (`DISPATCH` / `HANDOVER`), and timestamp. |

---

### Module 11: Branch Analytics
*Accessible by: `posta_admin`, `senior_underwriter`, `finance`, `auditor`, `lowe_admin`, `super_admin`.*

Executive performance and underwriting profitability monitor across Tanzania's POSTA branches.

- **Key Views:** Portfolio KPI strip, Quoted Premium by Product chart, Delivery Funnel breakdown, and **POSTA Branch Performance & Loss Ratio Table**.
- **Automated Risk Flagging:** Any POSTA branch whose claims-to-premium loss ratio crosses high-risk thresholds is automatically highlighted with a **`High-Risk Alert`** pill (vs **`Healthy`**) so POSTA Admin & Senior Underwriters can intervene early.

---

### Module 12: Customer SMS Log
*Accessible by: `posta_branch`, `posta_admin`, `lowe_ops`, `claims_officer`, `lowe_admin`, `super_admin`.*

Transparent communication ledger showing every automated SMS / WhatsApp notification sent to senders and receivers (booking confirmation, policy issued, parcel arrived, 6-digit handover OTP, delivery confirmed, claim lodged).

| Button | Exact Function |
| :--- | :--- |
| **Search & Channel Filter (`All / SMS / WhatsApp`)** | Filters messages by recipient phone, name, or message body. |
| **`Refresh`** | Reloads the latest live outbox entries from the server. |

---

### Module 13: Tariffs & Governance (Maker-Checker)
*Accessible by: `underwriter`, `senior_underwriter`, `finance`, `lowe_admin`, `super_admin`.*

Controls insurance pricing rules, delegated authority ceilings, and dual-control governance approvals.

| Button | Who Can Click | Exact Function & Security Rule |
| :--- | :--- | :--- |
| **`+ Propose Authority Limit`** | `senior_underwriter`, `finance`, `lowe_admin`, `super_admin` | Opens modal to propose a new Delegated Underwriting Authority limit (role, version, max declared value TZS, Risk Class D permission, signed DUA justification). Queues as `Pending` in Maker-Checker. |
| **`+ Propose Tariff Update`** | `underwriter`, `senior_underwriter`, `lowe_admin`, `super_admin` | Opens modal to propose a new Tariff Version (`LPA/IPA/LCG/ICG` rates, minimum premium, VAT, regulatory levy, stamp duty, TIRA guideline reference). Queues as `Pending` in Maker-Checker. |
| **`Approve`** *(Maker-Checker Queue)* | `senior_underwriter`, `finance`, `lowe_admin`, `super_admin` | Activates the pending tariff, authority rule, policy cancellation, or payment refund. **Hard Separation of Duties:** The server blocks any user from approving their own proposal (`Checker ≠ Maker`). |
| **`Reject`** *(Maker-Checker Queue)* | `senior_underwriter`, `finance`, `lowe_admin`, `super_admin` | Rejects the governance request and preserves the prior active state with full audit logging. |

---

### Module 14: Staff & Role Management (`POSTA Staff` / `LÖWE Staff` / `All System Users`)
*Accessible by: `posta_admin` (POSTA staff only), `lowe_admin` (LÖWE staff only), `super_admin` (ALL staff across both organizations).*

Enforces **Admin-Only Provisioning** (no public self-signup) and strict **Organizational Isolation**.

| Button | Exact Function & Scope Enforcement |
| :--- | :--- |
| **`+ Register POSTA / LÖWE / System User`** | Opens the Staff Creation Modal with searchable dropdown of **187 POSTA branches** + HQ locations. `posta_admin` can only assign POSTA roles (`posta_branch`, `posta_admin`); `lowe_admin` can only assign LÖWE roles (`lowe_ops`, `underwriter`, `senior_underwriter`, `finance`, `claims_officer`, `auditor`, `lowe_admin`); `super_admin` can assign all 10 roles. |
| **`Edit`** *(row button)* | Updates a staff member's full name, email, role (within admin's scope), and assigned POSTA branch. |
| **`Reset Password`** *(row button)* | Opens an **Option 4 prompt modal** to set a new password (min 8 chars) for a locked-out staff member, unlocks any brute-force lockout, and logs an audit event. |
| **`Deactivate` / `Activate`** *(row button)* | Immediately suspends or restores a staff member's access (revoking login ability without deleting historical audit attribution). |

---

### Module 15: Integrations & SMS
*Accessible by: `posta_admin`, `lowe_admin`, `super_admin`.*

Demonstrates and monitors external system readiness for **POSTA ICT**, **Payment Gateways**, **SMS/WhatsApp Gateways**, and **TIRA / TIRAMIS** regulatory reporting.

| Button | Exact Function |
| :--- | :--- |
| **`Send Preview SMS / WhatsApp`** | Opens a modal to dispatch a live test notification to any phone number and verify formatting in the outbox (supports feature-phone SMS and WhatsApp adapters). |
| **`Simulate Signed POSTA Webhook`** | Generates a valid **HMAC-SHA256 signed** POSTA tracking webhook (`IN_TRANSIT`, `ARRIVED_BRANCH`, `DELIVERED_OK`, etc.) and fires it into `/api/v1/integrations/simulate-webhook` to prove real-time POSTA ICT interoperability. |
| **`Load TIRAMIS JSON Preview`** | Select any active policy number (`LIP-...`) to generate and inspect the live **TIRA / TIRAMIS Cover-Note JSON payload** showing regulatory readiness. |

---

### Module 16: Audit Log & Reports
*Accessible by: `posta_admin`, `senior_underwriter`, `finance`, `auditor`, `lowe_admin`, `super_admin`.*

Immutable compliance reporting and portfolio export center (paginated at 20 audit rows per page).

| Button | Who Can Click | Exact Function |
| :--- | :--- | :--- |
| **`Export CSV`** | All viewers | Downloads the complete **Shipment & Insurance Register CSV** (`lipcams-shipment-register.csv`) for reconciliation in Excel/ERP. |
| **`Print View`** | All viewers | Prints a clean compliance report directly from the browser. |
| **`Reset Demo Data`** | `super_admin` ONLY | Opens an **Option 4 confirmation modal** and restores the database to the 3 clean presentation sample shipments so you can re-run a spotless pitch anytime! |
| **Settlement & Branch Cards** | Authorized viewers | Mirrors quick settlement filtering (`Filter`, `Settlement CSV`, `Statement PDF`), branch loss-ratio monitoring, and the immutable **Audit Trail** table (`Timestamp UTC`, `Actor & Role`, `Action`, `Object`, `Correlation ID`). |

---

### Module 17: Verify Policy
*Accessible by: All 10 roles + Public.*

- **`Verify Certificate`:** Checks any `LIP-YYYY-XXXXXX` number and confirms authenticity, validity period, insurer, territory, and masked insured details.

---

### Module 18: Account Settings
*Accessible by: All 10 roles.*

Personal security, identity, and session management for every staff member.

| Button | Exact Function |
| :--- | :--- |
| **`Upload Photo`** | Uploads a personal profile picture (automatically resized & compressed client-side to `512px` JPEG, verified server-side via magic-bytes inspection). |
| **`Remove Photo`** | Deletes the profile picture and reverts to clean brand initials. |
| **`Save Profile`** | Updates full name, email, and assigned branch. |
| **`Update Password`** | Changes the user's password after verifying their current password (enforces min 8 characters). |
| **`Setup MFA (TOTP)`** & **`Verify & Enable MFA`** | Generates a TOTP secret & `otpauth://` URI compatible with Google Authenticator / Microsoft Authenticator and activates 6-digit MFA on login. |
| **`Sign Out All Devices`** | Opens an **Option 4 confirmation modal** and immediately revokes every active session token across all browsers/phones for that account. |

---

## 5. Role-by-Role Quick Playbooks (Summary Cards for Training)

### 1. POSTA Branch Officer (`posta_branch` · `posta_officer`)
- **Daily Mission:** Capture insured parcels at the POSTA counter, collect customer Contract of Cover acceptance, take dispatch photos, print QR parcel labels, and release arriving parcels via QR or 6-digit OTP.
- **Buttons Owned:** `Register Insured Shipment`, `Tariff Guide`, `Read & Sign Contract`, `Label`, `Photo`, `Dispatch`, `Handover / QR`, `Mark Arrived at Branch`, `Complete Assisted Counter Handover`, `Submit Claim Notice`, `Upload (Claim Doc)`.
- **Cannot Do (Separation of Duties):** Cannot approve underwriting decisions, cannot reconcile payments, cannot alter tariffs, cannot manage users.

### 2. POSTA Operations Admin (`posta_admin` · `posta_admin`)
- **Daily Mission:** Manage nationwide POSTA branch staff across all 187 branches, monitor branch loss ratios, track POSTA's 10% commission settlement, and oversee POSTA ICT webhook integration.
- **Buttons Owned:** All `posta_branch` actions PLUS `Register POSTA User`, `Edit / Reset Password / Deactivate` (POSTA staff only), `Simulate Signed Webhook`, `Settlement CSV / PDF`, `Export CSV`, Disputed Photo Evidence viewer, Branch Analytics.
- **Cannot Do:** Cannot view/edit LÖWE staff, cannot approve LÖWE underwriting/Maker-Checker decisions, cannot modify LÖWE tariffs.

### 3. LÖWE Operations Officer (`lowe_ops`)
- **Daily Mission:** Back-office agency support bridging POSTA counters and LÖWE departments — assists with shipment intake, records customer payments, issues certificates once approved & reconciled, and logs customer claims.
- **Buttons Owned:** `Register Insured Shipment`, `Handover / QR`, `Record Premium Payment`, `Issue Certificate`, `Submit Claim Notice`, `View / PDF Certificate`.
- **Cannot Do:** Cannot approve underwriting, cannot reconcile bank funds (Finance only), cannot manage staff or Maker-Checker.

### 4. LÖWE Underwriter (`underwriter` · `lowe_underwriter`)
- **Daily Mission:** Review incoming parcel/cargo risk submissions and approve standard exposures within Delegated Underwriting Authority (**≤ TZS 5,000,000**, Risk Classes **A–C**, products `LPA`, `IPA`, `LCG`, `ICG`, `FCG`).
- **Buttons Owned:** `Review`, `Approve` (within limit), `Refer / Escalate`, `Decline`, `Issue Certificate`, `Cancel` (Maker request), `Propose Tariff Update` (Maker request).
- **Cannot Do:** System automatically blocks approving > TZS 5M, Risk Class D/E, or approving own Maker-Checker proposals.

### 5. LÖWE Senior Underwriter (`senior_underwriter` · `lowe_senior_uw`)
- **Daily Mission:** Handle escalated high-value & special cargo risks (**≤ TZS 100,000,000**, Risk Classes **A–E**, all 7 products including `HVC` & `SPC`), act as **Checker** for Maker-Checker governance, and supervise complex claims & branch loss ratios.
- **Buttons Owned:** All Underwriter buttons at high authority PLUS `Propose Authority Limit`, `Approve / Reject` (Maker-Checker Queue), `Assess` (Claims), Disputed Photo Evidence, Branch Analytics, Audit Trail.

### 6. LÖWE Finance Officer (`finance` · `lowe_finance`)
- **Daily Mission:** Safeguard premium collection, reconcile payments, unlock certificate issuance, manage monthly **LÖWE Claims Reserve (70%) + LÖWE Operations (20%) + POSTA Partner Share (10%)** settlements, and oversee refunds.
- **Buttons Owned:** `Record Premium Payment`, `Reconcile`, `Refund (MC)`, `Issue Certificate`, `Cancel` (MC), `Save Allocation`, `Settlement CSV / PDF`, `Approve / Reject` (Maker-Checker Queue), `Export CSV`.

### 7. LÖWE Claims Officer (`claims_officer` · `lowe_claims`)
- **Daily Mission:** Investigate reported losses and QR/OTP-disputed deliveries using dispatch vs. handover photo evidence, set financial reserves, and approve/settle valid claims directly from LÖWE's Claims Reserve Pool (opens directly into `Claims Assessment Desk` Overview).
- **Buttons Owned:** `Submit Claim Notice`, `Assess` (Reserve, Approved Amount, Status, Notes), `Upload` (Documents), Disputed & Photo Evidence gallery, `View / PDF Certificate`, Customer SMS Log.

### 8. Compliance Auditor (`auditor` · `lowe_auditor`)
- **Daily Mission:** Independent, tamper-proof oversight for **TIRA regulatory compliance**, POSTA, and LÖWE internal audit committees (opens directly into `READ-ONLY AUDIT MODE` Overview).
- **Buttons Owned:** Strictly **read-only & export** (`Export CSV`, `Print View`, `Settlement CSV / PDF`, `View / PDF Certificate`, `Verify Certificate`, Branch Analytics, Immutable Audit Trail). Zero write/mutation buttons.

### 9. LÖWE / LIPCAMS Admin (`lowe_admin` · `lowe_admin`)
- **Daily Mission:** Full agency-side operational and staff governance for LÖWE Insurance Agency.
- **Buttons Owned:** Full access to Underwriting, Payments & Certificates, Settlement, Claims, Evidence, Analytics, Tariffs & Maker-Checker, Integrations/TIRAMIS, Audit, AND **User Management for LÖWE staff only** (`Register LÖWE Staff`, `Edit`, `Reset Password`, `Deactivate`).
- **Cannot Do:** Cannot manage POSTA branch user accounts (isolated to `posta_admin` / `super_admin`) and cannot trigger `Reset Demo Data`.

### 10. System Super Admin (`super_admin` · `super_admin`)
- **Daily Mission:** Master platform governance spanning BOTH POSTA and LÖWE organizations.
- **Buttons Owned:** Every module and action across the entire platform, including **All System Users** (both POSTA & LÖWE), full Maker-Checker controls, Integrations, and **`Reset Demo Data`**.

---

## 6. Tariff Rates, Coverage Plans & Delegated Authority Reference

### 6.1 Base Product Tariff (`TARIFF-2026-V1-DEMO` — Fully Configurable via Maker-Checker)

| Code | Product Name | Base Rate | Risk Loadings & Controls |
| :---: | :--- | :---: | :--- |
| **LPA** | Local Parcel | `1.00%` | Min Premium: **TZS 5,000** |
| **IPA** | International Parcel | `1.50%` | Cross-border customs/territory validation |
| **LCG** | Local Cargo | `0.80%` | Bulk/commercial domestic transit |
| **ICG** | International Cargo | `1.20%` | Cross-border commercial cargo |
| **FCG** | Fragile Cargo Base | `1.80%` | Fragile goods loading: **`+1.00%`** (total `2.80%`) |
| **HVC** | High-Value Cargo | `1.50%` | Auto-triggered at **≥ TZS 10,000,000** (Risk Class D referral) |
| **SPC** | Special / Restricted Cargo | `2.50%` | Mandatory Senior Underwriter referral (Risk Class E) |
| *Add-on* | Electronics Loading | `+0.50%` | Applied automatically when Commodity = `Electronics` |
| *Rule* | Daily Sender Accumulation | `TZS 15,000,000` | Flags split-parcel fraud if same sender exceeds limit in 24 hrs |

### 6.2 Three Customer Coverage Plans (Printed on Page 2 of Certificate)

| Plan Code | Rate Adjustment | Deductible / Excess | Coverage Scope |
| :--- | :---: | :--- | :--- |
| **`STANDARD`** | `+0.00%` (Base) | 5% of claim (min TZS 25,000) | Total loss, theft/hijacking, fire, flood, vehicle accident in POSTA custody. |
| **`COMPREHENSIVE`** | `+0.35%` | 5% of claim (min TZS 25,000) | All Standard perils + partial accidental damage, handling breakage, short delivery, pilferage, verified transit delay loss. |
| **`FRAGILE_SHIELD`** | `+0.50%` | 10% of claim (min TZS 50,000) | Enhanced All-Risks for glassware, electronics, medical & high-value goods + tamper-evident dispatch photo condition guarantee + priority dispute claims assessment. |

### 6.3 Delegated Underwriting Authority (`DUA-2026-V1`)

| Role | Max Declared Value | Allowed Products | Risk Class D / E |
| :--- | :---: | :--- | :---: |
| **`underwriter`** | **TZS 5,000,000** | `LPA`, `IPA`, `LCG`, `ICG`, `FCG` | Blocked (Auto-Escalates) |
| **`senior_underwriter`** | **TZS 100,000,000** | All 7 (`LPA`–`SPC`) | Permitted |

---

## 7. Security, Compliance & Low-Internet Engineering

| Control Area | Implemented Specification |
| :--- | :--- |
| **Session & Idle Security** | Server-tracked sessions with strict **15-minute idle timeout** (60-sec countdown warning at minute 14) + `Sign Out All Devices`. |
| **Authentication & Anti-Bot** | Bcrypt password hashing, optional **TOTP MFA**, invisible honeypot field, brute-force account lockout (5 failed attempts), per-IP rate limiting, and security headers (`CSP`, `X-Frame-Options`, `X-Content-Type-Options`). |
| **Admin-Only Provisioning** | Public self-registration disabled; strict tenant scoping (`posta_admin` vs `lowe_admin` vs `super_admin`). |
| **File Upload Integrity** | Server-side magic-bytes verification + size caps; client-side auto-compression shrinks 5 MB smartphone photos to ~120 KB JPEG. |
| **Immutable Audit Trail** | Every login, booking, underwriting decision, payment, reconciliation, certificate, handover, claim, and governance action records UTC timestamp, actor, role, object ID, and Correlation ID. |
| **Low-Internet Optimization** | Route-based code splitting (`17.7 KB` core JS), cached server `gzip` + `immutable` asset caching, non-blocking fonts, automatic `GET` retry on transient drops, request timeout guards, pagination, and SMS 6-digit OTP fallback. |

---

## 8. 10-Minute Executive Pitch & Live Demo Playbook

Use this structured script when presenting LIPCAMS to **LÖWE Insurance Agency**, **Tanzania Posts Corporation (POSTA)**, or **TIRA** executives.

> [!TIP]
> **Pre-Demo Prep (30 Seconds Before You Present):**
> 1. Sign in as `super_admin` → go to **Audit Log & Reports** → click **`Reset Demo Data`** so the workspace starts spotless with 3 clean sample shipments.
> 2. Sign out so you begin on the **Landing Page** with the animated 31-region Tanzania & Zanzibar POSTA map.

### Minute-by-Minute Live Demo Script

| Time | Screen / Role | Exact Clicks to Perform | What to Say to Executives (Key Talking Points) |
| :---: | :--- | :--- | :--- |
| **0:00 – 1:30** | **Public Landing Page** | Click **Dar es Salaam** and **Zanzibar** nodes on the live map → switch `EN` / `SW` → search sample tracking ID in the white dock. | *"LIPCAMS connects all **31 regions and 187 POSTA branches** across Mainland Tanzania and Zanzibar. Any customer can track their insured parcel or verify a certificate publicly in Swahili or English — with zero data leakage."* |
| **1:30 – 3:30** | **`posta_officer`** *(POSTA Branch)* | Click `Staff Sign In` → click **Amina Juma (POSTA)** → open **POSTA Shipments** → click **`+ Register Insured Shipment`** → leave Tracking ID blank (show auto-generation) → enter Value `TZS 12,000,000` + `Fragile goods` + `FRAGILE_SHIELD` → click **`Read & Sign Contract`** → submit → click **`Label`**. | *"Notice three things: (1) Tracking ID auto-generates cleanly if POSTA doesn't supply one; (2) our live tariff automatically applies realistic Fragile loading and flags `TZS 12M` as High-Value Class D; (3) the customer signs a bilingual Contract of Cover and receives a printable **QR Parcel Sticker**."* |
| **3:30 – 5:00** | **`lowe_underwriter` → `lowe_senior_uw`** *(DUA Proof)* | Use topbar Role Switcher → switch to **`underwriter`** → open **Underwriting Queue** → select the `TZS 12M` shipment → click **`Approve`** *(show the system BLOCKING it cleanly!)* → switch to **`senior_underwriter`** → click **`Approve`**. | *"This is hard **Delegated Underwriting Authority (DUA)** enforcement. Neema's ceiling is TZS 5M, so even if she clicks Approve, the backend rejects it. David, our Senior Underwriter (TZS 100M authority), steps in and approves with full audit trail."* |
| **5:00 – 6:30** | **`lowe_finance`** *(Payment Gate & Settlement)* | Switch to **`finance`** → open **Payments & Certificates** → **`+ Record Premium Payment`** → click **`Reconcile`** → click **`Issue Certificate`** → click **`PDF`** (show 2-page certificate) → open **Commission & Settlement** (show 70% LÖWE Claims Reserve / 20% LÖWE Operations / 10% POSTA Partner Share). | *"No certificate can ever be issued without **both** underwriting approval AND Finance reconciliation. Instantly, we generate a verifiable **2-page bilingual PDF certificate** under TIRA guidelines, fund LÖWE's **Direct Claims Reserve Pool** so we pay valid claims directly, and calculate POSTA's partner share automatically."* |
| **6:30 – 8:00** | **`posta_officer` → Customer Phone** *(QR + OTP Handover)* | Switch to **`posta_officer`** → open **Pickup & Handover Desk** → click **`Mark Arrived at Branch`** → click **`Generate QR / OTP Handover`** → show the QR code & 6-digit OTP → either scan with a phone OR demo **`Complete Assisted Counter Handover`** (or submit a **Dispute** to trigger an auto-claim!). | *"This eliminates post-delivery fraud. At pickup, the receiver either scans the QR on their smartphone or gives the **6-digit SMS OTP** to the POSTA clerk if they have a feature phone. If the parcel is damaged, photos are captured right at the counter and a claim opens automatically in LÖWE's Claims Register."* |
| **8:00 – 9:30** | **`lowe_claims` → `lowe_admin` → `posta_admin`** *(Governance & Scope)* | Switch to **`claims_officer`** → open **Disputed & Photo Evidence** & **Claims Register** → switch to **`lowe_admin`** → open **Integrations & SMS** (show TIRAMIS JSON preview + Signed Webhook) & **LÖWE Staff** → switch to **`posta_admin`** → open **POSTA Staff** & **Branch Analytics**. | *"LÖWE Claims sees dispatch vs. handover photos side by side. Notice strict **organizational isolation**: POSTA Admin manages POSTA branches only; LÖWE Admin manages LÖWE staff only; and our **TIRAMIS JSON preview** proves we are ready for TIRA integration."* |
| **9:30 – 10:00** | **`lowe_auditor`** *(Audit & Closing)* | Switch to **`auditor`** → open **Audit Log & Reports** → show immutable correlation-ID trail + **`Export CSV`**. | *"Every single click we just made — from counter booking to DUA block, payment reconciliation, handover OTP, and claim creation — is permanently recorded in an immutable audit trail. LIPCAMS is ready to pilot across POSTA branches immediately."* |

### Anticipated Executive Board Q&A

- **Q1: What if a POSTA customer in a rural district does not have a smartphone or internet?**  
  **A:** They do not need either. LIPCAMS sends a **6-digit SMS OTP** to their basic phone. At the POSTA counter, the clerk uses **Assisted Counter Handover**, verifies the customer's ID and OTP, captures condition photos on the branch device (compressed to ~120 KB for 2G/3G), and completes sign-off.
- **Q2: Can a rogue branch clerk or underwriter issue a fake certificate without payment?**  
  **A:** No. Certificate issuance is gated server-side by two independent records from different roles: an `Approved` decision within DUA limits AND a `Reconciled` payment confirmed by Finance. Furthermore, anyone can scan the certificate QR code on the public **Verify Policy** page to confirm authenticity in real time.
- **Q3: Can one administrator secretly change tariffs or refund a payment to themselves?**  
  **A:** No. All sensitive governance actions (Tariffs, Authority Limits, Policy Cancellations, Payment Refunds) enforce **Maker-Checker dual control** — the backend rejects any approval where `Checker ID == Maker ID`.
- **Q4: How do we connect LIPCAMS to POSTA's existing ICT system, Mobile Money, and TIRA TIRAMIS?**  
  **A:** LIPCAMS uses an adapter-based architecture already built and testable in **Integrations & SMS**: HMAC-SHA256 signed POSTA webhooks, pluggable payment adapters (POSTA Settlement, Mobile Money, Bank/GePG), SMS/WhatsApp adapters, and structured TIRA/TIRAMIS cover-note JSON export.
