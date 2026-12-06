TIRUR RMS MAIL MANAGER 2.7.1 — WINDOWS OFFLINE

NEW IN 2.7.1
- New default colour theme "Clay" (from the Clay DESIGN.md on getdesign.md, see
  DESIGN.md): cream canvas, near-black buttons, rounded 12/16/24px shapes, pink /
  teal / lavender / peach / ochre count cards. Settings > Appearance keeps
  Classic teal, Green & Gold, Dark Green and Postal Red. Screen only; PDFs unchanged.
  A theme chosen earlier on the computer is kept.

TIRUR RMS MAIL MANAGER 2.7.0 — WINDOWS OFFLINE

NEW IN 2.7.0
- Section/RTN ML: destination offices that are not in Master data can be typed in
  Scan Bags, the Quantity Table (+ Add office row), Upload List (+ Add offices not
  in Master data), Default Bag Entry and ML entries. They are kept with the Set
  (extras.customOffices) for Section/RTN pages only; Master data and MMS do not change.
- New format ML PDF: rows grow with long OFFICE OF DESPATCH / DESTINATION names
  (no overlapping lines). Layout handover-columns-v5: regenerate New format PDFs.
- Sign up: no Temporary ID and no admin approval; a new account is an active User
  at once. Signups still waiting from 2.5/2.6 become Users on first start.
- Quantity table: the row being entered and the filled cells have their own colours.
- Admin: Settings > Arrange office order (per MMS, master data confirmation).

TIRUR RMS MAIL MANAGER 2.6.1 — WINDOWS OFFLINE

NEW IN 2.6.1
- Same app as 2.6.0 on Windows. Adds "python3 server.py --demo --port 8080" for a
  test link through GitHub Codespaces (test data folder only; requests accepted
  only from the same site). Not used by Start_Mail_Manager.cmd.

TIRUR RMS MAIL MANAGER 2.6.0 — WINDOWS OFFLINE

NEW IN 2.6.0
- Sidebar > DR Preparation: Daily Report of Mail Agent for each Set (A4 PDF like
  the supplied DAILY_REPORT_OF_MAIL_AGENT.pdf): reports one by one, heading
  first (suggested "OFFICIAL REPORT DATED <Set Date>"), paragraphs with bold /
  italic / underline / alignment / bullets / Normal-Large size, tables, Orders by
  SRM, suggestions from earlier reports, admin default reports added to every
  new Set (date updated; tables keep header row + first column).
- Create ER on a report -> Error Reports tab (editable copy) with the bold
  underlined line "ER n of DR of <office> Dated <Set Date>"; Print ER gives
  signature + office seal space after each ER, one ER per page where possible.
- Samples/Sample_DR_MA_TIRUR_RMS_2B_2026-12-02.pdf and Sample_ER_...pdf.

TIRUR RMS MAIL MANAGER 2.5.3 — WINDOWS OFFLINE

NEW IN 2.5.3
- New format PDF: the top-right box shows Due Mails including the number of
  MLs (TB). Under the table only "Total Bags in this ML" is printed (due bags
  without the ML count + unusual + bags in MLs); no breakdown line.
  MAIL_LIST.xlsx example: box 4 / 6 / 10; Total Bags in this ML : 15.

TIRUR RMS MAIL MANAGER 2.5.2 — WINDOWS OFFLINE

NEW IN 2.5.2
- Section/RTN ML New format PDF: Due Mails no longer includes the number of
  MLs in TB (bags only). This applies to the top-right box and to "Total Bags
  in this ML" (= Due Mails + Unusual Mails + bags in MLs). The TB column's
  TOTAL cell still shows what is printed in that column.
  MAIL_LIST.xlsx example: box Due 2 / Unusual 6 / Total 8; Total Bags 15.

TIRUR RMS MAIL MANAGER 2.5.1 — WINDOWS OFFLINE

NEW IN 2.5.1
- Section/RTN ML New format PDF: "Total Bags in this ML" under the table
  (Due Mails + Unusual Mails + bags entered in MLs). Details printed on their
  own line under the counts (e.g. PL / SPL bag numbers) are right-aligned.
- MMS Bag Sorter "For Despatching in APT" fixed: the four offices were already
  in VENGARA / VELIMUKKU in the office master, so ON and OFF looked the same.
  Now OFF uses the MMS chosen in Admin > APT offices (blank = office master).
See RELEASE_2_5_1.txt and TEST_REPORT_2_5_1.txt.

TIRUR RMS MAIL MANAGER 2.5.0 — WINDOWS OFFLINE

NEW IN 2.5.0
- Old versions blocked: data moves to mail-manager-v3.sqlite (recovery copy
  first). Every version up to 2.4.0 now stops at startup with "This old
  version is blocked..." and cannot read or change the data.
- Admin > Allowed versions: tick / untick versions from 2.5.0 on. An
  unticked version shows "Update required" and names the version to use.
- Sign up (v2.7.0): anyone can sign up and log in at once with their own
  Employee ID as a normal User (no admin approval, no Temporary ID). Only an
  admin can give Admin power (Admin > Users > Make Admin).
- Section/RTN ML: Existing format / New format PDF. New format follows
  MAIL_LIST.xlsx (DUE MAILS / UNUSUAL MAILS, 8 fixed columns). Admin > New
  format columns sets each bag type's column. Sample:
  Samples/Sample_New_Format_Mail_List_v2_5_0.pdf
See RELEASE_2_5_0.txt and TEST_REPORT_2_5_0.txt.

UPGRADE: Exit the old app > extract this ZIP to a NEW folder > run
Start_Mail_Manager.cmd. Your logins, Sets and PDFs carry over. After this,
older folders will not open any more (expected). Update desktop shortcuts
with Create_Desktop_Shortcut.cmd in the new folder.

TIRUR RMS MAIL MANAGER 2.4.0 — WINDOWS OFFLINE

NEW IN 2.4.0
- Default ML / Bag Entries: admins can change their order (▲ ▼ or drag the
  ⠿ handle). The order is kept for new Sets and followed in the Mail List PDF
  (default entries first, in this order; then the other entries).
- Abstract PDFs: the From office / MMS / Destination column keeps a fixed
  width however many bag types there are; landscape, then Part 1 / Part 2 ...
  when the bag types do not fit. Text size is not reduced.
- (Signup and remote approval from the plan are not included in this release.)
See RELEASE_2_4_0.txt and TEST_REPORT_2_4_0.txt.

TIRUR RMS MAIL MANAGER 2.3.1 — WINDOWS OFFLINE

NEW IN 2.3.1
- Sidebar "Handover" is now "Section/RTN ML".
- Default ML / Bag Entries: only an admin can add or remove them.
- Section/RTN ML pages: From office suggestions list the most used From
  offices of that destination first.
- Mail List (handover) PDF: Loose Bags columns Closed By | To Office |
  No. of Bags | Bag Type | Bag Numbers; signatures Prepared By / Received By.
- Sets saved before logins existed have no owner (shared): any user can work
  in them, only an admin can delete them. Installs already on v2.3.0 are
  corrected once automatically.
- MMS Bag Sorter: "For Despatching in APT" toggle, ON by default: Tirurangadi
  SO, TanurMBR SO, Parpanangadi SO -> VENGARA; Abdurahiman Nagar SO ->
  VELIMUKKU (counts, Copy, CSV, PDFs). CSV columns: Office, Bag Number.
See RELEASE_2_3_1.txt and TEST_REPORT_2_3_1.txt.

TIRUR RMS MAIL MANAGER 2.3.0 — WINDOWS OFFLINE

NEW IN 2.3.0
- Login with Employee ID + password. First start: "First Admin Setup" creates
  the first admin; earlier Sets keep a blank owner (shared).
- Admin tab: add users, rename, reset password, disable/enable, make admin;
  all Sets with owners; activity log (who changed what, when).
- One Set per Set Date. Users change/delete only their own Sets; other Sets
  are read only (view and print). Reopening locked Sets, restoring deleted
  Sets and importing backups/recovery copies need an admin.
- Master data (offices, bag types, MMS routes, RMS/ICH/Section) changes show
  a severe warning and need Employee ID + password + "I understand".
- PDFs in the bold Handover style: Handover list titled "Mail List" with
  totals only at the end; MMS Mail List; Sorter Mail List; two-column Sorter
  Bag Count Report. Abstract page: MMS Receipt, Section/RTN Receipt, MMS
  Despatch, Handover ML Despatch, each with Print (PDF).
See RELEASE_2_3_0.txt and TEST_REPORT_2_3_0.txt.

UPGRADE: Backup in the old app > Exit application > extract this whole ZIP
to a NEW folder > run Start_Mail_Manager.cmd > create the first admin >
check "Offline • v2.3.0". Data stays at %LOCALAPPDATA%\TirurMailManager2.
A recovery copy "before-v2-3-0" is made automatically before the upgrade.

---------------------------------------------------------------------------
TIRUR RMS MAIL MANAGER 2.2.0 — WINDOWS OFFLINE

NEW IN 2.2.0: MAIL LIST HANDOVER (sidebar > Handover)
Section / RTN / Office groups with one button per destination and + Add.
Each destination opens a Mail List Creation page:
 - Default ML Entries (From, To, No. of MLs, No. of Bags in ML, Notes)
 - Default Bag Entries (From, To, Bag Type, Bag Number, No. of Bags, Notes)
 - Defaults carry to new sets; counts, bag numbers and notes start blank.
 - Save replaces values (never adds twice). Generate PDF saves first.
 - Other MLs, Scan Bags / Upload List / Quantity Table remain available.
Handover PDF: bold black text, Loose Bags first (Closed By | To Office |
No. of Bags | Bag Numbers | Bag Type), notes, subtotals, grand total,
Handed Over By / Received By. Sample: Samples/Sample_Handover_Mail_List_v2_2_0.pdf
MMS Bag Sorter import fixes: see RELEASE_2_2_0.txt. Checks: TEST_REPORT_2_2_0.txt.

UPGRADE: Backup in the old app > Exit application > extract this whole ZIP
to a NEW folder > run Start_Mail_Manager.cmd > check "Offline • v2.2.0".
Data stays at %LOCALAPPDATA%\TirurMailManager2 — do not import the backup
again if your sets already appear. Then run Create_Desktop_Shortcut.cmd.

---------------------------------------------------------------------------
PREVIOUS RELEASE NOTES
TIRUR RMS MAIL MANAGER 2.1.0 — WINDOWS OFFLINE

NEW IN 2.1.0: MMS BAG SORTER — one page in the existing app.
Uses the current set's existing MMS / office master. No new MMS Settings.
Upload several Excel / original text PDF mail lists, copy one MMS's bag
numbers, download its CSV, create a count report or a complete Mail List PDF,
and scan a bag to see its source details. Saved batches are independent of
normal Bag Entry and are included in the app's backups.

Read MMS_SORTER_GUIDE.txt or open START_HERE.html for instructions.
RELEASE_2_1_0.txt and TEST_REPORT_2_1_0.txt describe this update and its checks.
Sample PDF layouts are in Samples/MMS_Sorter_*_Model.pdf (sample data only).

Previous features retained:

NEW: Approved aesthetic themes: refined sidebar, typography, summary strip,
scan form, tables and dialogs. Settings > Appearance switches themes instantly.
Current theme remains available. Sidebar version now comes from the running app.

FIX: Opening a new folder no longer silently reopens an older running app.
Save current work and take a backup, then run Start_Mail_Manager.cmd from
this new folder. If "Mail Manager update" appears, click Yes when ready.
The old server exits normally; a validated recovery copy is created before
the new app opens. Pending/failed scans block switching until reviewed.
Check Offline v2.1.0 in the NEW window. Close any remaining old window.
Run Create_Desktop_Shortcut.cmd in this folder to update the desktop link.
For manual exit: bottom of app > Help & application options > Exit application.
Do not delete the database or import the backup if existing sets already appear.


NEW: Scan bag numbers must be 3 English letters followed by 10 digits,
e.g. ABC1234567890. Lowercase is uppercased. Invalid scans are not saved.
Click Office, Bag type, From office, Bag number or Quantity in Records
to sort ascending; click again for descending. Arrows show the direction.
All filtered records are sorted before pagination; blank numbers stay last.
Office totals also supports sorting Office, each type count and Total.
Existing records, imports and backups retain their previous validation rules.


NEW: Settings > Appearance > Colour theme. Choose Current theme, Green & Gold,
Dark Green or Postal Red. Changes apply immediately. Offline remembers the
choice on this computer across app restarts; online remembers it per browser.
Themes affect the screen only. Bag data and PDF formats stay unchanged.
See RELEASE_2_0_22.txt for the current update.

NEW: Mail Lists > Existing format / New format switch > Generate PDF > Open PDF / Print.
New format applies to MMS office lists; covering and handovers keep their layout.
Missing bag numbers: NUMBER NOT ENTERED. Manual counts expand to one row per bag.
The choice is remembered in this browser, and PDF history retains both formats.
See RELEASE_2_0_18.txt for details and validation limits.

1. Export a full ZIP backup in the old app, then choose Exit application.
2. Extract the entire new ZIP to a new folder. Do not run from inside the ZIP.
3. Run Start_Mail_Manager.cmd using the same Windows user account.
4. Check Version 2.2.0. Update the shortcut with Create_Desktop_Shortcut.cmd.
5. Existing data opens automatically; do not import your backup again.
6. Saved PDFs from older layouts remain available as Older version.
   Generate updated PDFs when needed; the new layout and Add Time choice are tracked separately.

Data location is unchanged: %LOCALAPPDATA%\TirurMailManager2\mail-manager.sqlite
Online JSON and old v1/v2 backups remain supported. Restore adds Sets.
No database reset, schema change, cloud service, or login was introduced.
All runtime dependencies remain bundled. See help.html via the app for usage,
README_HISTORY.txt for historical details, and RELEASE_2_0_22.txt for current checks.

Add Time: OFF by default for covering, handover and Existing format.
New format always includes generation/despatch date/time in IST.
Old saved PDFs are retained; regenerate for the new layout. Stored bag numbers
are unchanged; new scans and PDF output use uppercase.

UI v2.0.16: five sidebar items, Scan Bags / Upload List / Quantity Table,
selected office/type counter, compact office totals, PDF status table.
Handover MLs: Mail Lists > Handover MLs, or top-right More actions.
Import tools, Undo, new set and set details: top-right More actions.
Manual entry: Entry mode below the scan controls.
Corrections: Records. Office notes: the office row three-dot menu.
Filters: next to Records. Storage details: bottom Storage status.
Existing database names, paths and schema versions remain unchanged.
Optional set data now stores receipt entries, regular ML templates and ML notes.
No new installer or application EXE has been created.

NEW IN 2.0.17
- Records toggles to individual rows; the same button becomes <- Office totals
  and returns to totals when clicked again.
- Export CSV follows the current view: detailed records or office totals.
- Records CSV includes Office, Bag Type, From Office, Bag Number and Quantity,
  plus Scope and MMS. Search, MMS route and bag type filters apply.
- All matching records across every page are exported, regardless of checkbox
  selection. Manual quantities remain quantities; rows are not duplicated.

PREVIOUS: NEW IN 2.0.16
- More actions (three dots) > Prepare Receipt Abstract: enter From, bag type
  and bag count. From names are remembered. Edit and Remove are available.
- Abstract shows Despatch (existing MMS calculation) and Receipt separately.
  Each has its own Print button; use the browser Save as PDF option if needed.
- Handover MLs > Mail lists handed over: add an ML, then save it as a regular
  template. Use Enter / update bags to set today's count. A matching ML is
  updated, not duplicated. Templates carry to new sets; counts and notes do not.
- Each handed-over ML has a Note button. English notes up to 120 characters
  appear in generated handover PDFs; regenerate PDFs after changing a note.
- Bag Entry restores MMS bags / Numbered / Manual / Destination counters.
- Office totals > Export CSV exports matching totals; current filters apply.
- Records opens individual entries and resets pagination and row selection.
- Backups, restore, Undo and set locking include the new per-set records.
Use this version or later to edit/restore backups with these new fields;
older application versions do not understand receipt/template/note data.
