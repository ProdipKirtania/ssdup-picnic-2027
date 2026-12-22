# SSDUP Picnic Management Platform
## MASTER PRODUCT REQUIREMENTS DOCUMENT (PRD)
### Version 3.0 — Consolidated Final Specification

**Project Name:** সার্বজনীন আনন্দ ভ্রমণ ২০২৭  
**Organizer:** সবুজবাগ সার্বজনীন দুর্গাপূজা উদযাপন পরিষদ  
**Event Date:** ৫ ফেব্রুয়ারি ২০২৭, শুক্রবার  
**Venue:** আপন ভুবন, খিলগাঁও, পুবাইল, গাজীপুর  
**Platform Type:** Mobile-First Web Application  
**Development Environment:** Google Antigravity  
**Version:** 3.0

---

# 1. PROJECT OVERVIEW

## 1.1 Project Vision

Develop a simple, user-friendly, mobile-first web application to manage SSDuP's annual picnic from registration to post-event reporting.

The platform will provide a centralized solution for:

- Online participant registration
- Committee-assisted registration
- Family registration
- Payment and collection management
- Digital and printed ticket management
- QR-based ticket verification
- Bus and transport management
- Food token management
- Event-day attendance
- Raffle draw
- Financial reporting
- Committee and volunteer operations

The platform should be reusable for future annual events.

## 1.2 Core Development Philosophy

**Simple for users. Reliable for the committee. Secure for the organization.**

The system must be feature-rich in the backend but simple in the frontend.

Avoid unnecessary complexity, excessive navigation, complicated forms and features that do not directly support event operations.

# 2. DEVELOPMENT INSTRUCTIONS FOR GOOGLE ANTIGRAVITY

## 2.1 Phase-by-Phase Execution

Development must follow the five phases defined in Section 20.

- Complete one phase at a time.
- Verify the completed phase before moving forward.
- Do not start the next phase without user confirmation.
- Do not claim a feature is completed without testing it.
- Maintain existing working features when implementing subsequent phases.
- Fix existing bugs before adding new features.

## 2.2 Browser Verification

After each phase:

1. Run the local development server.
2. Test at mobile viewport 375×812.
3. Verify zero horizontal overflow.
4. Ensure minimum 16px input font size.
5. Ensure touch targets are at least 44px.
6. Verify Bengali font rendering.
7. Check browser console errors.
8. Check unhandled promise rejections.
9. Test all implemented user interactions.
10. Run `npm run build` and resolve errors.

For Phase 3, verify the A4 print preview and physical print alignment.

## 2.3 UI Language

All user-facing interfaces must use Bengali.

This includes:

- Page titles
- Buttons
- Forms
- Labels
- Statuses
- Error messages
- Notifications
- Tickets
- Reports where practical

Code, database columns, API routes, technical comments and internal identifiers should use English.

## 2.4 Asset Management

Use the official organizer logo:

`/public/logo.png`

If unavailable during initial development, use a temporary SVG fallback. Replace it with the official logo before production.

## 2.5 Environment Security

- Never hardcode Supabase keys.
- Never hardcode admin passwords.
- Never expose Service Role Key in frontend code.
- Use `.env.local`.
- Maintain `.env.example`.
- Keep sensitive API credentials server-side.

# 3. EVENT INFORMATION & DESIGN SYSTEM

## 3.1 Event Constants

| Field | Value |
|---|---|
| Event Name | সার্বজনীন আনন্দ ভ্রমণ ২০২৭ |
| Organizer | সবুজবাগ সার্বজনীন দুর্গাপূজা উদযাপন পরিষদ |
| Date | ৫ ফেব্রুয়ারি ২০২৭, শুক্রবার |
| Venue | আপন ভুবন, খিলগাঁও, পুবাইল, গাজীপুর |
| Venue Facebook | https://www.facebook.com/aponbhubonpicnic |
| Expected Participants | 300–1,000 |

## 3.2 Visual Theme

Use the organizer logo as the primary visual identity reference.

| Element | Color |
|---|---|
| Royal Blue | `#1E3A8A` |
| Crimson | `#B91C1C` |
| Warm Gold | `#D97706` |
| Cream | `#FFFDF7` |
| White | `#FFFFFF` |

**Typography:**
- Bengali: Anek Bangla
- English / Numbers: Inter

## 3.3 UX Requirements

- Mobile-first responsive design.
- Simple navigation.
- Clear and readable forms.
- Lightweight pages.
- Fast loading.
- Minimal unnecessary animation.
- Clear success and error messages.
- Consistent buttons and input styles.
- Accessible touch targets.
- No unnecessary account creation for participants.

# 4. PUBLIC LANDING PAGE

**Route:** `/`

The landing page is the public entry point for participants.

## 4.1 Sections

1. Organizer logo and event title.
2. Event date and venue.
3. Countdown.
4. Registration CTA.
5. Ticket fee information.
6. Registration counter.
7. Event schedule.
8. Previous picnic photo gallery.
9. Food and activities.
10. Venue map and directions.
11. Notice board.
12. FAQ.
13. Contact and emergency helpline.
14. Sponsor section.
15. WhatsApp/Facebook sharing.
16. My Ticket link.

## 4.2 Admin Content Management

Authorized Admin should be able to update:

- Event title and details.
- Logo and hero image.
- Gallery.
- Venue and map link.
- Helpline.
- Registration opening/closing.
- Fee structure.
- Event schedule.
- Notices.
- Sponsor information.

Content updates should not require code changes.

## 4.3 Public Data Privacy

Only aggregated information should be publicly visible.

Never expose participant phone numbers, addresses, individual payment records, cash ledgers or private administrative notes.

# 5. REGISTRATION MANAGEMENT

## 5.1 Registration Channels

The system must support four registration channels:

| Channel | Code | Description |
|---|---|---|
| Online Self | `ONLINE_SELF` | Public self-registration |
| Digital Booth | `BOOTH_DIGITAL` | Committee-assisted digital registration |
| Walk-in | `WALK_IN` | Event-day registration |
| Paper Book | `OFFLINE_BOOK` | Preprinted physical ticket |

All registration channels must use the same centralized participant database.

## 5.2 Family Registration

Each family registration must contain:

- Unique Family Registration ID.
- Unique Tracking Code.
- One or more participant records.
- Individual Participant ID.
- Individual ticket serial.

A family may contain multiple participants.

## 5.3 Participant Information

Required information:

- Participant name.
- Age or age category.
- Food preference.
- Phone number.
- Address.

Additional information:

- T-shirt size.
- Special requirements.
- Remarks.

Food preference:

- আমিষ
- নিরামিষ

T-shirt sizes:

- S
- M
- L
- XL
- XXL

## 5.4 Family Member Addition

When adding another family member:

- Automatically copy the first member's address.
- Automatically copy the first member's phone number.
- Allow editing if necessary.
- Calculate the new member's fee automatically.
- Show the updated family total.

## 5.5 Registration Form UX

- Single-column mobile-first layout.
- Add family member button.
- Bengali and English digit normalization.
- Phone number validation.
- Live fee calculation.
- Submission preview.
- Duplicate registration warning.
- Duplicate TrxID protection.
- Draft recovery where practical.
- Unique Tracking Code after successful submission.
- Prevent duplicate submissions.

## 5.6 Registration Status

Support:

- DRAFT
- PENDING
- CONFIRMED
- REJECTED
- VOID

Registration and payment statuses must be tracked separately.

# 6. AGE CATEGORY & FEE MANAGEMENT

## 6.1 Initial Fee Structure

| Age Category | Fee |
|---|---:|
| অনূর্ধ্ব ৩ | ফ্রি |
| ৪–৮ বছর | ৳১,০০০ |
| ৮+ | ৳১,৫০০ |

## 6.2 Age Calculation Rule

**The participant's age at the time of registration will determine the ticket fee.**

- Save the age information at registration.
- Save the calculated fee as a snapshot.
- Future age changes must not automatically change an existing ticket fee.
- Admin fee configuration changes should apply only according to an explicitly approved policy.
- Record manual fee changes in the audit log.

**Boundary clarification required before production:** The current labels overlap at age 8 and do not define age 3. The system must support configurable, non-overlapping age boundaries. Do not silently assume the missing boundary rules.

# 7. PAYMENT MANAGEMENT

## 7.1 Payment Methods

- Cash
- bKash PRA
- Nagad
- Rocket
- Bank
- Other
- Sponsored

## 7.2 bKash Payment

Display the committee bKash PRA number with a copy button.

Collect:

- Sender mobile number.
- Transaction ID.
- Amount.

Rules:

- TrxID must be unique.
- Digital payment must remain pending until verification.
- Authorized committee members can verify transactions.
- Rejected transactions must retain history.

## 7.3 Cash Payment

- No TrxID required.
- Support full and partial payment.
- Record receiving committee member.
- Calculate due amount automatically.
- Maintain collector-wise collection ledger.

## 7.4 Payment Status

- UNPAID
- PARTIAL
- PAID
- PENDING_VERIFICATION
- REJECTED
- FREE
- REFUND_PENDING
- REFUNDED
- VOID

## 7.5 Financial Management

Provide:

- Multiple payment transactions.
- Payment verification.
- Payment adjustment.
- Refund and reversal.
- Collector-wise collection.
- Cash handover.
- Treasurer handover confirmation.
- Donations and sponsorship.
- Expense management.
- Collection reconciliation.
- Outstanding due report.
- Income and expense report.
- Surplus/deficit calculation.

Donations and sponsorship must remain separate from ticket revenue.

No permanent deletion of financial records.

Use VOID, reversal or adjustment with reason and audit history.

# 8. SERIAL NUMBER ALLOCATION

## 8.1 Confirmed Allocation

| Serial Range | Registration Channel | Quantity |
|---|---|---:|
| 001–400 | Online Self + Digital Booth | 400 |
| 401–500 | Event-day Walk-in | 100 |
| 501–1000 | Printed Paper Book | 500 |
| **Total** | | **1,000** |

## 8.2 Allocation Rules

### Online and Digital Booth

- Automatically allocate serials from 001–400.
- Allocation must be atomic.
- Prevent duplicate allocation.
- Do not reuse a voided serial.

### Walk-in

- Automatically allocate serials from 401–500.
- Validate available capacity.
- Prevent duplicate serials.

### Paper Book

- Reserve 501–1000 exclusively.
- Tickets are physically printed in advance.
- Each ticket has a preassigned serial.
- No QR code on preprinted Paper Book tickets.
- Committee digitizes sold tickets using the printed serial.
- Validate serial range and duplicate usage.
- Maintain sold, unused and void ticket records.
- Unused tickets must be reconciled after the event.

## 8.3 Technical Implementation

Use PostgreSQL transaction locking, unique constraints and atomic allocation functions.

Do not allocate serials using frontend-only logic.

# 9. TICKET MANAGEMENT

## 9.1 Digital Tickets

Every online, digital booth and walk-in participant must have an individual digital ticket.

The ticket should contain:

- Event title.
- Organizer logo.
- Event date.
- Venue.
- Participant name.
- Serial number.
- Age category.
- Food preference.
- QR verification code.
- Contact information.
- Committee signature area.

## 9.2 QR Code

Digital tickets must have unique QR codes.

Security requirements:

- Generate unpredictable server-side verification tokens.
- Do not embed personal or financial information directly.
- Support ticket revocation.
- Validate ticket status on the server.
- Show only permitted participant information after scanning.

## 9.3 Paper Book Tickets

Paper Book tickets cover serials 501–1000.

Rules:

- Preprinted before distribution.
- No QR Code.
- Unique printed serial number.
- Digitized by committee after sale.
- Attendance through manual serial lookup.
- Food token redemption through serial lookup.
- Raffle eligibility through digitized participant record.
- Track sold, unused and void tickets.

## 9.4 My Ticket

**Route:** `/my-ticket`

Lookup using:

- Mobile number.
- Tracking Code.

Show matching family participants.

For digital tickets:

- View ticket.
- Save PNG.
- Share WhatsApp.
- Print / PDF.

Paper Book tickets do not use digital QR ticket generation.

# 10. A4 TICKET PRINT ENGINE

**Confirmed requirement: Three tickets per A4 page.**

## 10.1 Page Layout

- A4 Portrait.
- Three vertically stacked tickets.
- Each ticket has three horizontal sections.
- Clear perforation/cutting guides.
- Consistent serial numbers across all ticket sections.

## 10.2 Ticket Sections

### Left: Office Copy

Include:

- অফিস কপি
- Serial number
- Name
- Address
- Phone
- Food preference
- Age category
- T-shirt size
- Payment status
- Due amount
- Special needs
- Remarks

### Center: Participant Copy

Include:

- Event title.
- Serial number.
- Event date and venue.
- Participant details.
- QR code for digital tickets.
- Organizer logo.
- Contact.
- Committee signature.
- Red note:

`বিঃদ্রঃ টিকিটের এই কপিটি সাথে রাখতে হবে।`

For Paper Book tickets, the QR area should be omitted or replaced by a clean serial display.

### Right: Token Grid

2×2 token arrangement:

| Token | Color |
|---|---|
| সকালের নাস্তা | Yellow |
| দুপুরের খাবার | Green |
| বিকেলের নাস্তা | Orange |
| কুপন (র‍্যাফেল ড্র) | Blue |

All tokens must carry the matching ticket serial.

Lunch token must identify আমিষ / নিরামিষ.

## 10.3 Print Functions

- Serial range selection.
- Payment status filter.
- Channel filter.
- Print preview.
- Bulk print.
- Blank ticket book printing.
- Print batch history.
- Reprint history.
- Reprint reason.
- A4 alignment validation.
- Bengali font rendering.
- Physical print testing.

Paper Book preprinted tickets must not include QR codes.

# 11. ADMIN DASHBOARD & USER ROLES

## 11.1 Dashboard

Show:

- Total registrations.
- Total families.
- Total participants.
- Age-wise breakdown.
- Food preference breakdown.
- T-shirt sizes.
- Registration channel.
- Payment summary.
- Due amount.
- Bus occupancy.
- Attendance.
- Food token status.
- Raffle status.

Financial information must be permission-restricted.

## 11.2 User Roles

### SUPER_ADMIN

Full access to all modules.

### COMMITTEE

Access according to assigned permissions.

Possible permissions:

- Registration.
- Payment entry.
- Payment verification.
- Ticket printing.
- Paper Book digitization.
- Transport.
- Reports.
- Communication.

Restricted actions require Super Admin permission.

### VOLUNTEER

Operational access only:

- QR scanner.
- Manual serial lookup.
- Attendance.
- Bus roll-call.
- Food token redemption.
- T-shirt delivery.
- Prize delivery.

Must not access financial data, settings or restricted editing functions.

## 11.3 Permission Enforcement

Enforce role-based access at API and database levels.

Hiding a frontend menu is not sufficient security.

# 12. TRANSPORT MANAGEMENT

Provide:

- Bus details.
- Bus capacity.
- Driver information.
- Bus captain.
- Pickup point.
- Reporting time.
- Family-wise bus allocation.
- Passenger list.
- Capacity validation.
- Special assistance marker.
- Going attendance.
- Return attendance.

Keep family members together where possible.

Generate bus-wise manifests and restricted emergency contact lists.

# 13. FOOD & TOKEN MANAGEMENT

Track:

- Breakfast.
- Lunch.
- Afternoon snacks.
- Food preference.
- Token redemption.
- Redemption time.
- Redemption operator.
- Remaining quantity.

Prevent duplicate token redemption.

Maintain redemption history.

# 14. EVENT-DAY ATTENDANCE

Support:

- QR scanning for digital tickets.
- Manual serial lookup for Paper Book tickets.
- Name search.
- Phone last-four-digit search.
- Family-wise check-in.
- Going bus attendance.
- Return bus attendance.
- Food redemption.

Show relevant participant information without exposing unnecessary financial or personal data.

# 15. OFFLINE-FIRST PWA

**Route:** `/admin/checkin`

Requirements:

- Installable PWA.
- HTTPS camera support.
- IndexedDB.
- Service Worker.
- Offline participant lookup.
- Offline check-in queue.
- Automatic sync.
- Visible sync status.
- Unique operation IDs.
- Duplicate operation protection.
- Conflict resolution.

Only authorized operational data should be cached.

Do not cache unnecessary financial data on volunteer devices.

If multiple devices perform the same action offline, the server must resolve duplicate operations safely.

# 16. RAFFLE DRAW

**Route:** `/admin/raffle`

## 16.1 Draw Modes

1. DIGITAL_SYNCED
2. PROPORTIONAL_HYBRID
3. BOX_VERIFY

## 16.2 Eligibility Controls

- Paid-only.
- Include/exclude U3.
- Include/exclude committee.
- No double win.
- Lock raffle pool.
- Configure prize tiers.
- Set draw order.

## 16.3 Randomization

Use:

- `crypto.getRandomValues`
- Rejection sampling.
- Fisher–Yates shuffle.

## 16.4 Auditability

Before draw:

- Freeze eligible list.
- Save eligible pool count.
- Save SHA-256 hash.
- Save draw configuration.
- Record operator and timestamp.

After draw:

- Save winners.
- Record absent/redraw.
- Record prize delivery.
- Preserve draw history.
- Require authorization for manual override.

The draw must be independently auditable.

Paper Book tickets become eligible only after their participant information has been digitized and the applicable eligibility conditions are satisfied.

# 17. COMMUNICATION

## 17.1 WhatsApp

Use manually initiated `wa.me` links.

Provide templates for:

- Registration confirmation.
- Ticket sharing.
- Payment reminder.
- Event announcement.
- Raffle winner announcement.

## 17.2 SMS

Optional integration with a Bangladesh SMS provider.

- Server-side API credentials.
- Sending history.
- Delivery status where supported.
- Error handling.
- Recipient validation.

Do not assume automated SMS is free.

# 18. REPORTS & ANALYTICS

Provide:

- Family registration report.
- Participant list.
- Age-wise report.
- Food-wise report.
- T-shirt report.
- Payment report.
- Due report.
- Collector-wise ledger.
- Cash handover report.
- Donations report.
- Expense report.
- Bus passenger list.
- Attendance report.
- Food distribution report.
- Raffle winner report.
- Paper Book reconciliation.

Support CSV/Excel export with Bengali-compatible encoding.

# 19. DATABASE & TECHNICAL ARCHITECTURE

## 19.1 Technology Stack

- Next.js App Router.
- TypeScript.
- Tailwind CSS.
- Supabase PostgreSQL.
- Supabase Auth.
- Supabase Storage.
- Supabase Row Level Security.
- IndexedDB.
- Service Worker / PWA.
- QR generation library.
- HTML/CSS print engine.
- Excel/CSV export.

## 19.2 Database Entities

At minimum:

- events
- event_settings
- fee_structures
- users
- roles
- permissions
- families
- registrations
- participants
- payments
- payment_verifications
- cash_ledger
- cash_handovers
- donations
- expenses
- ticket_serials
- ticket_books
- tickets
- qr_tokens
- print_batches
- ticket_reprints
- buses
- pickup_points
- bus_allocations
- attendance
- token_redemptions
- raffle_prizes
- raffle_sessions
- raffle_pools
- raffle_draws
- audit_logs

Use foreign keys, indexes, unique constraints and appropriate timestamps.

Use event_id to separate annual event data.

## 19.3 API Structure

Base path:

`/api/v1`

Examples:

- `GET /events/current`
- `POST /registrations`
- `GET /registrations/lookup`
- `POST /participants`
- `PATCH /participants/:id`
- `POST /payments`
- `POST /payments/:id/verify`
- `POST /tickets/allocate`
- `POST /tickets/:id/reprint`
- `POST /qr/verify`
- `POST /attendance/check-in`
- `POST /food-tokens/redeem`
- `POST /raffle/draw`
- `GET /reports/summary`

All sensitive operations require server-side authorization.

## 19.4 Security

- RLS enabled on sensitive tables.
- No public direct access to participant/payment tables.
- Secure public registration RPC.
- Secure ticket lookup RPC.
- Rate-limited lookup.
- Duplicate TrxID prevention.
- Server-side validation.
- Secure authentication cookies.
- Audit logs.
- No permanent deletion of important records.
- Backup and restore procedures.

# 20. DEVELOPMENT PHASES

## PHASE 1 — Foundation & Public Registration

Build:

- Next.js project.
- Design system.
- Bengali font.
- Logo integration.
- Public landing page.
- Event information.
- Registration form.
- Family member addition.
- Fee calculation.
- Payment selection.
- Tracking Code.
- Database foundation.
- RLS.
- Registration RPC.
- Local mock mode.

Verification:

- Family registration.
- Mobile layout.
- Fee calculation.
- Duplicate protection.
- Registration confirmation.
- Clean production build.

## PHASE 2 — Admin, Registration & Finance

Build:

- Admin login.
- RBAC.
- Dashboard.
- Registration management.
- Assisted registration.
- Paper Book management.
- Payment verification.
- Cash ledger.
- Cash handover.
- Donation.
- Expense.
- Audit logs.

Verification:

- Role isolation.
- Payment verification.
- Duplicate TrxID rejection.
- Serial allocation.
- Financial reconciliation.

## PHASE 3 — Ticket, QR & A4 Printing

Build:

- My Ticket.
- Digital QR.
- PNG ticket.
- WhatsApp share.
- Print/PDF.
- A4 three-ticket print engine.
- Blank Paper Book print.
- Print history.
- Reprint history.

Verification:

- Digital QR verification.
- Paper Book no-QR validation.
- Three tickets per A4 page.
- Print alignment.
- Bengali font rendering.

## PHASE 4 — Transport, Reports & Offline Check-in

Build:

- Bus management.
- Family-wise allocation.
- Passenger manifest.
- Food token.
- Attendance.
- Dashboard reports.
- CSV/Excel.
- Offline PWA.
- Sync queue.

Verification:

- Offline check-in.
- Reconnection sync.
- Duplicate prevention.
- Bus attendance.
- Food token redemption.
- Export accuracy.

## PHASE 5 — Raffle & Production Deployment

Build:

- Raffle setup.
- Eligibility pool.
- Pool lock.
- Random draw.
- Hybrid modes.
- Stage view.
- Redraw.
- Winner delivery.
- Audit report.
- Final deployment.

Verification:

- Simulated draw.
- No double wins where configured.
- Audit integrity.
- Production build.
- Backup and restore.

# 21. DEPLOYMENT & BACKUP

Free-tier services may be used for initial development and demonstration.

Production deployment must verify:

- Hosting plan suitability for organizational use.
- Database capacity.
- Database inactivity policy.
- Backup availability.
- External backup.
- Restore procedure.
- HTTPS.
- Camera scanning.
- PWA compatibility.
- Environment variables.
- Production build.

Do not assume a periodic health ping guarantees that a free database will never pause.

Provide README with:

1. Local setup.
2. Supabase setup.
3. Database migration.
4. Environment configuration.
5. GitHub setup.
6. Vercel deployment.
7. Backup and restore.

# 22. OUT OF SCOPE

Do not build:

- Participant account/password registration.
- Participant OTP login.
- SSLCommerz integration.
- Paid bKash Merchant API.
- Paid WhatsApp Business API.
- AI chatbot.
- Native Android/iOS application.
- Participant-facing interactive bus seat map.

# 23. FINAL ACCEPTANCE CRITERIA

The system is ready for production only when:

1. Public registration works on mobile.
2. Family registration works correctly.
3. Fee calculation follows approved age boundaries.
4. Registration-time fee is retained.
5. Serial allocation follows approved ranges.
6. No duplicate serial exists.
7. Payment records are traceable.
8. Roles are enforced.
9. Digital QR tickets work.
10. Paper Book tickets work without QR.
11. Three tickets print on one A4 page.
12. Paper Book digitization works.
13. Transport reports are accurate.
14. Food token redemption works.
15. Offline attendance sync works.
16. Raffle results are auditable.
17. Backup and restore are tested.
18. No critical build or browser errors remain.

---

# FINAL CONFIRMED BUSINESS DECISIONS

| Item | Confirmed Decision |
|---|---|
| System Approach | Simple, Easy & Mobile-Friendly |
| Interface | Bengali |
| Development | Phase-by-Phase |
| Digital Ticket | QR Code |
| Paper Book Ticket | No QR Code |
| A4 Printing | 3 tickets per A4 page |
| Online + Digital Booth | 001–400 |
| Walk-in | 401–500 |
| Paper Book | 501–1000 |
| Paper Book Quantity | 500 |
| Age-based Fee | Under 3 Free; 4–8 ৳1,000; 8+ ৳1,500 |
| Fee Calculation | Registration-time age |
| Registration Access | Public, no participant login |
| Committee Access | Authenticated, role-based |
| Future Reuse | Event-based architecture |

**Important pending business-rule clarification:** Exact age boundaries must be approved for age 3 and age 8 before production fee calculations are enabled. The labels and fees above must not be silently reinterpreted.

**END OF MASTER PRD v3.0**