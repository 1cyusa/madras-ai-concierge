# Madras AI Concierge — Functional local demo

A standalone React + Vite prototype for demonstrating the Madras Hotel & Apartments concierge operations dashboard. The app uses local browser storage and sample records so the interface can be demonstrated without connecting to hotel systems.

## Run on Windows
1. Install Node.js LTS (Node 20 or 22 recommended).
2. Extract this ZIP.
3. Open the `madras-ai-concierge` folder in VS Code.
4. Open Terminal in that folder and run:

   ```powershell
   npm install
   npm run dev
   ```

5. Open the local URL printed by Vite (usually `http://localhost:5173`).

To create a production build locally, run `npm run build`. To preview that build, run `npm run preview`.

## Included pages and working demo interactions

- **Overview:** KPI cards, activity chart, recent conversations, live counts from local demo enquiries, booking pipeline and navigation shortcuts.
- **Inbox:** conversation search and status filter, select a conversation, add a staff reply, assign a conversation to reception or the demo AI, and change handling status.
- **Bookings:** create, edit and delete enquiries; search; filter by status and check-in date range; update status inline; export the filtered enquiries to CSV.
- **Rooms:** add, edit, activate/deactivate and delete room categories; set sample capacity, description and optional indicative rate.
- **Knowledge Base:** add, edit, publish/unpublish, search, filter and delete articles.
- **Analytics:** sample trend chart, language distribution, AI handling breakdown and booking pipeline; reporting-window selector changes the displayed sample trend.
- **Staff:** add, edit, activate/deactivate and remove staff directory records.
- **Settings:** edit hotel profile, contact details, check-in/check-out times, timezone, currency, supported-language preferences, handover and notification preferences; save changes; export/import JSON; reset demo data.
- **Persistence:** demo records and settings are saved in this browser's `localStorage`. Existing booking records from the earlier demo format are migrated where their date text can be interpreted.
- **Responsive layout:** desktop and mobile navigation and layouts.

## Important production boundaries

This is a front-end demonstration, not a production hotel system. It does **not** connect to WhatsApp Business, an AI model, the hotel's PMS/channel manager, live room inventory, payments, email, staff authentication or a production database. Replies are stored locally and are not sent to guests. Enquiries are not reservations. Room categories, rates and analytics are sample data; do not use them to quote prices or confirm availability. Staff records do not create accounts or permissions.

Before deployment for Madras, connect the hotel's approved booking/PMS source for availability and rates; configure WhatsApp Business and the AI service; add authenticated staff roles; move data to a secured backend/database; add audit logs, backups, monitoring and privacy controls; and agree ownership, hosting and operating costs with the hotel.

## Branding

The temporary `M` monogram is a placeholder. Replace it with the hotel's approved logo asset when supplied. The background photograph is loaded from Unsplash and therefore requires internet access; the dashboard itself does not rely on that photo for functionality.
