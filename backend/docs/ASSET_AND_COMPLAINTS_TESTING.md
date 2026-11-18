# Testing Guide: Assets, Inventory & Complaints

This guide provides a step-by-step walkthrough of the **Asset Transaction** and **Complaint Management** workflows implemented in the current build.

---

## Part 1: Assets & Inventory (The New Transaction Engine)

These stories test the unified state machine for moving, disposing, and tracking physical assets.

### Story 1: Inter-Departmental Transfer Request
*   **User:** Department Head (e.g., `head_edu@example.com` / `Password123!`)
*   **Action:** 
    1. Navigate to **Department Inventory**.
    2. Click on an active asset (e.g., "County Office Building").
    3. Click **"Initiate Transaction"**.
    4. Select Type: **Inter-Department Transfer**.
    5. Choose Target Department: **Infrastructure**.
    6. Enter a justification and upload a memo file.
*   **Success Criteria:**
    - The asset status remains `active`.
    - The **Full Timeline** tab shows a new entry: `Asset Transfer initiated` with `initiated` status.

### Story 2: Administrative Review & Approval
*   **User:** Assets Officer or Admin (`admin@example.com` / `Admin123!`)
*   **Action:** 
    1. Navigate to the **Admin Assets Dashboard**.
    2. Locate the request in the **"Pending Asset Movements"** portal.
    3. Review the justification memo.
    4. Click **"Approve"** and enter admin notes.
*   **Success Criteria:**
    - The transaction moves from `initiated` to `awaiting_acceptance`.
    - The asset is still technically in the original department's registry.

### Story 3: Finalizing the Movement
*   **User:** Receiving Department Head (e.g., `head_infra@example.com` / `Password123!`)
*   **Action:** 
    1. Log in and view the **Dashboard**.
    2. Notice the **"Incoming Transfers"** alert box.
    3. Click **"Accept Receipt"** on the asset.
*   **Success Criteria:**
    - The asset's **Responsible Dept** field automatically changes to "Infrastructure".
    - The transaction status becomes `completed`.
    - The **Full Timeline** shows the complete chain of custody.

### Story 4: Asset Disposal (End of Life)
*   **User:** Admin (`admin@example.com` / `Admin123!`)
*   **Action:** 
    1. Open any asset detail.
    2. Initiate a transaction of type **Disposal**.
    3. Approve the disposal request in the portal.
*   **Success Criteria:**
    - The asset's lifecycle status changes to **Disposed**.
    - The asset is excluded from "Active" inventory counts but visible in the "Disposed Assets" KPI card.

---

## Part 2: Complaint Management

These stories test the public-facing submission and internal resolution workflow.

### Story 5: Public Complaint Submission
*   **User:** Citizen or Internal Staff
*   **Action:** 
    1. Use the **New Complaint** form.
    2. Fill in details: "Burst pipe on 4th Avenue", select category "Infrastructure", and set location.
    3. Upload a photo of the issue.
*   **Success Criteria:**
    - A unique tracking number is generated (e.g., `COM-2026-XXXX`).
    - Status is set to `submitted`.

### Story 6: Assignment & Triage
*   **User:** Complaints Manager or Admin
*   **Action:** 
    1. Open the pending complaint.
    2. Assign it to the **Infrastructure Department**.
    3. Set priority to **Urgent**.
*   - **Success Criteria:**
    - Status changes to `assigned`.
    - The department head receives a notification.

### Story 7: Resolution & Proof of Work
*   **User:** Assigned Officer (Infrastructure)
*   **Action:** 
    1. Change status to `in_progress` while investigating.
    2. Once fixed, click **Resolve**.
    3. Enter resolution details: "Pipe replaced and pressure tested."
    4. Upload a photo of the completed repair as proof.
*   **Success Criteria:**
    - Status updates to `resolved`.
    - The resolution timestamp and responsible officer are locked into the record.

---

## KPI & Monitoring Verification

### Admin Dashboard KPIs
Verify that the following cards update in real-time as you perform the stories above:
- **Total Registry:** Total count of all assets (Active + Disposed).
- **Needs Attention:** Count of assets in `poor` or `condemned` condition.
- **Disposed Assets:** Count of assets that have completed a disposal transaction.
- **Unverified:** Count of assets awaiting `dept_verified` or `verified` status.
