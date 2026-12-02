HISTORICAL RELEASE NOTES — version labels and test results below are historical.

TIRUR RMS MAIL MANAGER v2.0.11
PDF table entries: Helvetica Regular 12 pt (reference: EMMS 1(1).pdf).
Re-generate saved PDF files after updating.

TIRUR RMS MAIL MANAGER v2.0.11

NEW: Office-wise short notes for Mail List Covering

TIRUR RMS MAIL MANAGER v2.0.11
OFFICE-WISE SHORT NOTES IN THE MAIL LIST COVERING

NEW
- Bag Entry > Office Totals: Add Covering Note / Edit Covering Note for each office.
- Enter optional, single-line Malayalam or English notes (maximum 120 Unicode characters).
- Save, edit and delete notes separately from the existing Office ML Notes.
- The note is printed after the ML/bag count inside the SAME covering column:
    1 ML with (14) Bags   Special despatch
- Notes are not shown on individual office ML pages.
- Blank covering notes leave the existing covering layout unchanged.
- The PDF column expands vertically if a note wraps; multiple covering pages remain supported.
- Counts and total bags do not change.

DATA AND COMPATIBILITY
- Short notes belong to the current Set and Office, not to all future Sets.
- Each MMS's PDF history becomes out-of-date when a relevant covering note changes.
- Previous PDF files stay in history. Regenerate the updated MMS PDF after edits.
- JSON backup, SQLite backup and Undo include covering notes.
- Previous v2.0.9 SQLite databases migrate automatically to add coveringNotes.
- Locked Sets block edits to covering notes.
- The previously available 500-character Office ML Notes are independent and preserved.
- No security/PIN features were added.

USE
1. Extract the entire Windows ZIP into a fresh folder.
2. Take a Backup in the old application, then Exit application before updating.
3. Start from the new extracted folder's Start_Mail_Manager.cmd file.
4. In Bag Entry > Office totals, locate the destination office.
5. Click Add Covering Note, type the note, and Save Covering Note.
6. Open Review & PDFs and Generate updated PDF for the relevant MMS.

LIMITATIONS
- This ZIP is an installable/distributable package, not a published live website.
- Browser rendering of Malayalam notes requires suitable system fonts (Windows Nirmala UI is listed first).
- Windows GUI and physical printer tests must still be performed on the target computer.

TIRUR RMS MAIL MANAGER v2.0.9

OFFICE-WISE MAIL LIST NOTES — NEW IN v2.0.9
* Bag Entry > Office totals > Add Note, next to View records.
* Type your own text (English or Malayalam); there are no templates/dropdowns.
* Save Note, Edit Note, Delete Note. The note applies to this Set and office only.
* Maximum 500 Unicode characters and 25 lines. Empty Save removes a note.
* Printed below the bags table/office total and before the signatures.
  If there is insufficient room, a Notes continuation page is generated.
* Office notes do not change bag totals or the MMS covering and do not carry
  over when starting a new Set.
* Notes stay attached to the office if the MMS is changed in Settings.
* Locked Set: reopen the Set before modifying its notes.
* Changing/removing notes flags the affected MMS PDF as changed. Reprint that
  MMS for an updated copy. Previous PDFs remain in PDF history.
* Notes are stored with the Set in local SQLite/IndexedDB; JSON/ZIP backups
  include them. Existing v2.0.8 data and old backups open with empty notes.
* Malayalam output is rasterized using the operating system/browser font
  engine to avoid StandardFonts encoding errors. Windows 10/11 normally has
  the necessary script font; verify with a sample before live printing.
* The security feature requested in an earlier conversation is NOT included.

INSTALLATION (WINDOWS)
1. In the old version, export a backup and select Exit application.
2. Extract all files from the v2.0.9 ZIP into a new folder.
3. Open that folder's Start_Mail_Manager.cmd (not an old desktop shortcut).
4. Confirm Version 2.0.9 in the sidebar. Existing data opens for the same
   Windows user automatically. Use a test Set for your first Malayalam print.


MLs to RMS / ICH / Sections: the former "+ Add destination" control is now
"Add or Edit Destination". A management window lists the current Set's
destinations, loose bag quantities and mail list entry counts. It supports:
- Add: create a new destination and immediately use it in Outgoing handover.
- Edit: rename without changing the linked bags or MLs.
- Delete unused: remove the destination after confirmation.
- Delete with entries: choose another destination and explicitly confirm
  moving all linked loose bags and ML entries before removing the old one.
  Bag and ML quantities remain unchanged. Existing To office text in the
  transferred MLs is preserved; check or edit it before printing.
- The operation affects ONLY the current Set and is part of Undo history.
  Future new Sets copied from this one inherit the changes; older Sets stay.
- Locked Set: management is disabled until reopened.
- PDFs already generated remain in history, but a removed or renamed
  destination's old PDF is marked outdated. Generate the affected PDFs again.
- Settings & backup > RMS / ICH / Section destinations opens the same editor.

UPGRADE: Backup your current data; click Exit application (not merely closing
the browser window); Extract All the new ZIP and run Start_Mail_Manager.cmd.
Existing local data remains under the same Windows account. The sidebar must
show Version 2.0.8. Use the Start_Mail_Manager.cmd in the newly extracted folder,
not an older desktop shortcut.


## v2.0.3 changes (31 October 2026)

- **Office-to-MMS reassignment:** Settings > Destination offices > Edit / Move MMS. Choose an existing route. A confirmation states how many existing MMS bags will change route in the active Set. Older saved Sets are unchanged. Regenerate PDFs for both affected MMS routes. Undo is available.
- **Quantity-table Enter:** moves vertically to the same Bag Type in the office directly below, selecting the target value. From the bottom, it goes to the next Bag Type at the top. Tab remains unchanged.
- **Bag Type / From office:** Type selection never automatically fills the From office; it clears the field and shows the type's default as the first suggested office, with an optional placeholder. A manually selected From office is kept while scanning or entering subsequent bags.
- **Handover destinations:** “+ Add destination” in Outgoing handover adds a new RMS / ICH / Section destination and switches to it immediately, ready for loose bags or MLs. Also available in Settings.
- Both local SQLite and online IndexedDB enforce valid destinations/routes and preserve active-set changes across backup/restore.

TIRUR RMS MAIL MANAGER — DESKTOP 2.0.3
Windows 10 / 11, 64-bit. Works offline with Microsoft Edge or Google Chrome.

START
1. Extract ALL files from the ZIP. Keep the extracted folder together.
2. Double-click Start_Mail_Manager.cmd.
3. Optional: run Create_Desktop_Shortcut.cmd once after placing the folder.
No Python or Microsoft Excel installation is needed. Python is included.
Do not launch from inside the ZIP. Do not open web/index.html directly.
Use Exit application in the sidebar when finishing. If only the window is
closed, the local service remains running; the launcher opens it again.
Staff should use the same Windows user account on this computer.

UPGRADE FROM DESKTOP 2.0.0 / 2.0.1
1. In your OLD running app, download a Backup first.
2. Click Exit application in its sidebar. Closing the window alone is not enough.
3. Extract ALL files of the new ZIP into a separate folder.
4. Run the new Start_Mail_Manager.cmd using the same Windows user account.
   Your existing v2 sets and PDFs open automatically. Do not import them again.
5. Run the new Create_Desktop_Shortcut.cmd to update your shortcut.
The first start makes a recovery copy before upgrading the database. Keep your
exported backup too. Check that the sidebar displays Version 2.0.3.

NEW IN 2.0.3
* Fixed Regular Mail List PDF rows whose office-name cell continues onto the
  next page. The reader now joins that continuation to the correct bag.
* This shared fix applies to Tools > PDF to Excel AND Bag entry > Upload PDF,
  including the Upload PDF option under MLs to RMS / ICH / Sections.
* Your four supplied PDFs were checked: 99, 87, 50 and 186 bags, 422 in total.
  All destination offices matched the supplied office setup without corrections.
* Both Add new bags and Add Only Quantities were checked through the local
  server and database. Earlier entries remain; repeated imports add zero.
* Missing/ambiguous cells still produce an error. Printed bag totals, when
  present, are checked against the number of extracted rows.
If the old PDF error remains, first check the sidebar says Version 2.0.3.
Exit the older running app before starting this version; merely closing the
browser window leaves the older local service running.

RETAINED FROM 2.0.1
* After Read and review, choose Add new bags to keep numbers, or Add Only
  Quantities to add counts without printing bag numbers. Office / type / From
  office grouping is retained. Both options preserve previous entries.
* Quantity-only imports remember one-way receipts for duplicate detection.
  Re-uploading the same bags in either mode does not count them again. Raw bag
  numbers are not retained for these entries, so historical number search
  does not find them. Existing manual quantities are not deduplicated by number.
* Newly typed From-office names are remembered for future suggestions, including
  new sets. You can still choose and edit the text. Backups preserve these names.
* The MMS covering shows Office name (BLOOD - N) for Blood Sample / BLD bags.
  This includes numbered and manual bags; the overall bag total is unchanged.
  Existing affected PDFs are kept as older versions. Generate an updated PDF
  to add the marking; other unchanged PDF histories remain current.

BRING DATA FROM A BROWSER-ONLY APP
In the old v1 app: Backup & import > Download backup (JSON).
For the online v2 app, download its JSON backup from Settings & backup.
In this app: Settings & backup > Import v1 / v2 backup > choose that JSON.
Imported sets are ADDED. Existing data is never replaced by this operation.
Open the appropriate restored set. Create your next blank set from it to
retain your custom offices, types and RMS/ICH/Section destinations.
The browser-only old app and its browser data are not read or changed.
Do not clear the old browser data until you have checked the restored totals.

DAILY WORK
* Start a new set with the date the duty BEGAN and the set name.
  New-set default before 6 AM is the previous date. The opened set's date
  never changes at midnight. Verify Set details before printing.
* Bag entry > Upload PDF / Excel: choose the incoming PDF OR the APT Excel
  for that batch. Select multiple files when needed. Columns are automatic.
* File type and Closed By are used when present. Default type / From office
  only fill absent fields. Review source names, numbers and types.
* Correct one row, or select several rows and apply the right bag type,
  From office or destination. Unknown offices must be resolved explicitly.
* Add new bags saves NEW numbered bags. Add Only Quantities saves counts
  without the numbers. Existing batches and manual quantities are retained.
  Repeated identical numbered bags count once; conflicting duplicates block
  the affected rows. Numbers are unique across all pages of one set.
* Entry mode: Numbered bag / scan. Choose office, type and From office;
  scan a number followed by Enter. Focus stays in the number box. Queued
  scans save in order. Any failed entry is clearly listed as NOT SAVED.
* Entry mode: Quantity without numbers. Enter the number of unnumbered bags.
  No bag numbers need to be supplied later for these manual quantities.
* Quantity table: add manual quantities, or replace manual quantities for
  the chosen From office. Numbered bags stay intact. Office column is fixed
  while scrolling horizontally. Enter moves down in the same Bag Type column; Tab follows normal tab order.
* Bag records / corrections: search, select, correct type / From / office,
  remove records, or split part of a manual quantity into a corrected row.
* Undo restores the last change to the open set (20 changes retained).

MLs TO RMS / ICH / SECTIONS
Choose MA Tirur RMS/2A, MA Tirur RMS/2B, ICH Tirur or another saved destination.
Add loose bags just like Bag entry. Add MLs with From office, To office,
number of MLs and TOTAL bags covered. For 2 MLs containing 3 bags each,
enter MLs = 2 and bags = 6. Do not also count these bags as loose bags.
ICH From-office suggestions include the 19 requested offices/sections;
To office defaults to ICH Tirur/2B. Both fields remain editable.
Pending bags for the next MA are entered manually here. There is no automatic
carry-forward or automatic matching against another duty.

PRINTING
Review & PDFs > Generate PDF. Open PDF / Print to open the local PDF viewer,
then use the viewer's Print or Save button. Download PDF saves a separate copy.
Each MMS PDF starts with a covering, then one ML per non-empty office, in
saved MMS order. Manual and numbered bags both contribute to the totals.
Bag numbers appear in three columns in the appropriate type/From-office row.
Manual rows show Not recorded where the PDF has a number column.
Different closing offices retain separate rows. No artificial PL-2 type is
created merely because you enter a different From office.
The main header is printed only on the first page of each office ML or
handover ML. Table headings and page numbers continue on subsequent pages.
Handover loose-bag columns: Closed By, To Office, Bags, Bag Type, Bag numbers.
For late additions, generate the COMPLETE updated PDF. PDF history retains
older versions and marks lists changed since the last generation.
Mark Printed after actual printing; the app cannot verify the physical printer.
All MMS PDFs can be downloaded together in a ZIP.

SAVED SETS
Search exact bag numbers across history, or search office, From office,
date or set name. Open older sets and PDFs. Lock sets after completing work;
reopen explicitly to correct them. Delete moves a set to recoverable Deleted
sets. There is no automatic deletion or staff-name collection.

TOOLS
* Multiple Regular Mail List PDFs > separate Excel files (ZIP) or one combined
  Excel with SrNo, Bag Number, Bag Type, Closed By, Closed To. Combined output
  retains all source rows, including duplicates; the bag import then deduplicates.
* Quantity sheet import: MMS, OFFICES, bag-type columns. Repeated PL columns
  are added together. Saves as a NEW set. It does not overwrite the open set.

SETTINGS
The supplied setup contains 88 offices, 7 MMS routes and 12 original bag types.
Add offices, types, MMS routes and handover destinations as needed. Existing
office-to-MMS mapping can be changed per active Set in Settings. Changes affect this Set and future Sets
created from it, not old sets. A source-file alias can be saved for an office.
From office can be selected from suggestions and edited independently. Newly
typed names are remembered across sets and suggested as you type.

DATA AND BACKUP
Saved automatically in:
  %LOCALAPPDATA%\TirurMailManager2\mail-manager.sqlite
The program chooses its own data location; you need not choose a permanent
backup folder. Changing the extracted program folder does not move/delete data.
Full backup (ZIP) includes the database and PDF history. Keep an extra copy
on a pen drive. Choose the download/save location each time. Do this at the
end of a duty. The app does not require a cloud account or internet connection.
Importing a v2 ZIP adds non-deleted sets and PDF history; it does not merge
identical sets or replace existing sets. JSON backups work too and exclude
Deleted sets. Restore a deleted set first if it needs inclusion in JSON.
Automatic recovery: up to 5 copies before the first batch import in a set,
locking, set deletion and backup restore. Available under Settings & backup.
Recovery adds sets to the current database; it does not overwrite it.
The full ZIP also contains deleted sets and Undo records in its database.
Normal ZIP import intentionally adds only non-deleted sets, with a fresh Undo
history. Recovery copies on the same disk do not protect against disk failure.

IF THE DATABASE CANNOT OPEN
Keep the data folder and the latest exported backup. Close the app/service.
For a v2 full backup ZIP, extract its mail-manager.sqlite into a NEW folder.
Preserve the existing %LOCALAPPDATA%\TirurMailManager2 folder by renaming it,
then create a new TirurMailManager2 folder and put the extracted database there.
Restart Start_Mail_Manager.cmd. Never copy over a running database.
For normal recovery while the app opens, use Settings & backup instead.
Startup error messages are shown in a Windows dialog. Request errors are
recorded in errors.log within the data folder when applicable.

SUPPORTED INPUT AND PRACTICAL LIMITS
* PDF input: original text Regular Mail List layout as in the supplied EMMS 1
  example. Scanned/image-only PDFs, handwritten pages and unrelated layouts
  are NOT OCR-converted; review errors and use APT Excel/manual entry instead.
* Excel: .xlsx, .xlsm, CSV; BagReceive worksheet is preferred for bag imports.
  Old .xls files must be saved as .xlsx first. Bag IDs are treated as text.
* 15 MB / 20,000 source rows per Excel; 25 MB / 200 pages per PDF.
* Up to 50,000 bag records per set. Tested at the requested 2,000-bag scale.
* ZIP backup import: up to 2 GB compressed / 4 GB database. JSON import: 256 MB.
  Prefer ZIP for larger histories; sets and PDFs are restored one at a time.
* English office/type text in printed lists, matching the existing forms.
* A scan is keyboard input from the barcode scanner; no APT connection, printer
  driver or scanner driver is installed by this application.

VALIDATION
See TEST_REPORT.txt for what was tested. This update passed 20 storage tests, 13 PDF-reader regression tests and
four-file PDF conversion/Bag-entry integration checks on Linux. Excel output,
numbered and quantity-only saves, duplicates and database reopen were checked.
The shared PDF reader was also tested in Chromium in the online version. The Windows runtime is included,
but this release has NOT been executed on a physical Windows computer or with
your actual scanner/printer. Make the first Windows test using a backup copy.

SOURCE AND LICENSES
Application source is included: core.py, server.py, web/, tests/.
Python runtime: official CPython 3.12.10 Windows x64 embeddable distribution.
Python license is runtime/LICENSE.txt. JavaScript/font licenses are web/vendor/.
The app binds only to 127.0.0.1, with a random per-run URL. It does not publish
your data on the network. All parsing, counting and PDF generation run locally.