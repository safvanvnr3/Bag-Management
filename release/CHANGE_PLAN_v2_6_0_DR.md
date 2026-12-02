# Tirur RMS Mail Manager v2.5.3 → v2.6.0 — DR Preparation (Daily Report of Mail Agent) പ്ലാൻ

> **Status: v2.6.0-ൽ നടപ്പാക്കി** (എല്ലാ ശുപാർശകളും; നിറം ഇല്ല; ER feature ചേർത്തു).
> അവസാനം **G. സംശയങ്ങൾ** — ഓരോന്നിനും എന്റെ ശുപാർശ (✅) കൊടുത്തിട്ടുണ്ട്; ശരിയാണെങ്കിൽ "ശുപാർശ പോലെ" എന്ന് പറഞ്ഞാൽ മതി.

---

## A. പുതിയ പേജ്: Sidebar → **DR Preparation**

ഓരോ Set-നും ഒരു DR (Set Date തന്നെ DR date). Set ownership നിയമങ്ങൾ ബാധകം: owner / admin മാറ്റം വരുത്താം; മറ്റുള്ളവർക്ക് കാണാനും PDF എടുക്കാനും.

### പേജിന്റെ ഘടന
1. **മുകളിൽ:** "NAME OF THE MAIL OFFICE/SECTION" (suggest: `MA TIRUR RMS/2B` — Set പേരിൽ നിന്ന്; editable, ഓർത്തുവെക്കും) · DATED (Set Date, dd/mm/yyyy) · **Save** · **Generate PDF**.
2. **Reports list** — ഓരോ report ഒരു card (1, 2, 3 …):
   - **Heading** — "+ Add Report" അമർത്തുമ്പോൾ ആദ്യം heading box; suggest: **OFFICIAL REPORT DATED 02/12/2026** (Set Date). Editable. (PDF-ൽ bold + underline, sample പോലെ.)
   - **Content blocks** — heading-ന് താഴെ ആവശ്യാനുസരണം:
     - **+ Paragraph** — text editor, toolbar: **B** / *I* / U̲, left / centre / right align, bullet list, font size (Normal / Large).
     - **+ Table** — rows × columns തിരഞ്ഞെടുത്ത് ചേർക്കാം; ആദ്യ വരി header (bold). Row / column ചേർക്കാനും നീക്കാനും; cell-ൽ നേരിട്ട് type ചെയ്യാം; Tab കൊണ്ട് അടുത്ത cell.
     - Block-കൾ ▲▼ ഉപയോഗിച്ച് മുകളിലേക്കും താഴേക്കും മാറ്റാം, നീക്കാം.
   - **Orders by SRM** — ആ report-ന്റെ വലതുവശത്തെ column (G-6).
   - Report-ന്റെ ▲▼ (ക്രമം മാറ്റൽ), **Duplicate**, **Delete**, **Save as Default**.
3. **"+ Add Report"** ബട്ടൺ — ഒഴിഞ്ഞ report, അല്ലെങ്കിൽ **Default reports-ൽ നിന്ന്** ഒന്ന് തിരഞ്ഞെടുത്ത്.
4. Save ചെയ്യാത്ത മാറ്റങ്ങൾ ഉണ്ടെങ്കിൽ മുന്നറിയിപ്പ്; Generate PDF ആദ്യം save ചെയ്യും (Section/RTN ML പോലെ).

---

## B. Default reports (editable)

- ഏത് report-ഉം **Save as Default** ചെയ്യാം → അത് ഒരു template ആകും (heading, paragraphs, tables).
- Template-ലെ heading-ലുള്ള തീയതി (dd/mm/yyyy) പുതിയ Set-ൽ **ആ Set-ന്റെ Set Date** ആയി സ്വയം മാറും.
- പുതിയ Set-ൽ defaults സ്വയം ചേർക്കും / അല്ലെങ്കിൽ "+ Add Report → From defaults"-ൽ നിന്ന് തിരഞ്ഞെടുക്കാം (**G-2**).
- Tables-ൽ: header-ഉം ആദ്യ column-ഉം (ഉദാ. MMS പേരുകൾ, Sl.No) നിലനിർത്തി ബാക്കി values ഒഴിവാക്കാം, അല്ലെങ്കിൽ എല്ലാം അതേപടി (**G-2**).
- **Default reports** list: പേര് മാറ്റുക, edit ചെയ്യുക, ക്രമം മാറ്റുക, delete.

---

## C. മുമ്പ് type ചെയ്തത് suggest ചെയ്യൽ (editable)

- **Heading** type ചെയ്യുമ്പോൾ: മുമ്പ് ഉപയോഗിച്ച headings suggest ചെയ്യും (ഉദാ. "KOZHIKKODE RS TMO DATED …"); തീയതി സ്വയം ഇന്നത്തെ Set Date ആക്കും. ഏറ്റവും കൂടുതൽ / ഏറ്റവും പുതിയതായി ഉപയോഗിച്ചവ ആദ്യം.
- **Paragraph** type ചെയ്യുമ്പോൾ: ആദ്യ വാക്കുകൾ match ചെയ്യുന്ന മുമ്പത്തെ paragraphs ഒരു ചെറിയ list-ൽ കാണിക്കും ("From the above office to Tirur RMS ML received through RTN, …"). തിരഞ്ഞെടുത്താൽ മുഴുവൻ text ചേർക്കും — പിന്നീട് സാധാരണ പോലെ edit ചെയ്യാം (ഉദാ. "15 LPC bags" → "12 LPC bags"). Esc / type തുടർന്നാൽ suggestion അവഗണിക്കും.
- **Table cells**-ലും മുമ്പ് ഉപയോഗിച്ച values (MMS പേരുകൾ, vehicle numbers) suggest ചെയ്യാം.
- Suggestions എല്ലാ saved Sets-ലെ DR-കളിൽ നിന്നും; ഒരു suggestion നീക്കം ചെയ്യാനുള്ള ✕ ഉണ്ടാകും.

---

## D. PDF — നൽകിയ sample പോലെ
- **DAILY REPORT OF MAIL AGENT** (centre, bold).
- "NAME OF THE MAIL OFFICE/SECTION: **MA TIRUR RMS/2B**  DATED: **02/12/2026**".
- 3 column table: **SL.No | REPORT | ORDERS BY SRM**; ഓരോ report ഒരു വരി.
- REPORT cell-ൽ: heading (bold + underline), paragraphs (styling സഹിതം), അകത്ത് borders ഉള്ള tables (header bold, ആവശ്യമെങ്കിൽ cell-ൽ wrap).
- നീളമുള്ള report പേജ് കടന്നാൽ അടുത്ത പേജിൽ തുടരും — sample-ലെ പേജ് 2 പോലെ (borders തുടരും; അകത്തെ table-ന്റെ വരികൾ മുറിയാതെ; ആവശ്യമെങ്കിൽ header ആവർത്തിക്കും).
- PDF history-യിൽ സൂക്ഷിക്കും; Download / Open / Print.

---

## E. ബാധിക്കുന്ന ഭാഗങ്ങൾ
- `core.py`: Set-ന്റെ `extras.dr` (office name, reports), `defaultReports` (templates), suggestions index; validation (അനുവദിച്ച styling മാത്രം — സുരക്ഷിതമായി).
- `web/dr.js` (പുതിയത്): പേജ്, editor, tables, suggestions. `web/dr-pdf.js` (പുതിയത്): PDF.
- Backup / restore, undo, ownership, activity log എന്നിവയിൽ DR ഉൾപ്പെടും. പുതിയ libraries ഇല്ല; offline തന്നെ.

## F. Testing
- നിങ്ങളുടെ sample-ലെ മൂന്ന് reports അതേപടി app-ൽ type ചെയ്ത് PDF ഉണ്ടാക്കി sample-മായി ഒത്തുനോക്കും (multipage ഉൾപ്പെടെ).
- Default → പുതിയ Set-ൽ date മാറുന്നു; suggestions; styling; tables row/column; ownership; backup/restore; പഴയ tests.

---

## G. സംശയങ്ങൾ (✅ = എന്റെ ശുപാർശ)

1. **Office/Section പേര്:** ✅ Set പേരിൽ നിന്ന് suggest ചെയ്യുക (SET 2B → MA TIRUR RMS/2B), editable, അവസാനം ഉപയോഗിച്ചത് ഓർക്കുക. *അല്ലെങ്കിൽ* എപ്പോഴും കൈകൊണ്ട് type ചെയ്യണോ?
2. **Default reports പുതിയ Set-ൽ:** ✅ എല്ലാ defaults-ഉം പുതിയ Set-ന്റെ DR-ൽ **സ്വയം ചേർക്കുക** (ആവശ്യമില്ലാത്തത് delete ചെയ്യാം). Tables-ൽ ✅ **header-ഉം ആദ്യ column-ഉം നിലനിർത്തി ബാക്കി values ഒഴിവാക്കുക**. *അല്ലെങ്കിൽ* list-ൽ നിന്ന് ഓരോ തവണയും തിരഞ്ഞെടുക്കണോ / values അതേപടി വേണോ?
3. **Default reports ഉണ്ടാക്കാനും മാറ്റാനും:** ✅ Admin-ന് മാത്രം (Default ML entries പോലെ). *അല്ലെങ്കിൽ* എല്ലാ users-നും?
4. **ഭാഷ:** ✅ English മാത്രം (sample പോലെ; PDF fonts-ന് കൃത്യം). Malayalam വേണമെങ്കിൽ ആ text image ആയി PDF-ൽ ചേർക്കേണ്ടിവരും — വേണോ?
5. **PDF-ലെ അക്ഷരങ്ങൾ:** ✅ Sample പോലെ — body സാധാരണ, heading bold + underline. *അല്ലെങ്കിൽ* മറ്റ് PDFs പോലെ മുഴുവൻ കട്ടിയുള്ള കറുപ്പ് വേണോ?
6. **ORDERS BY SRM column:** ✅ ഒഴിച്ചിടുക (SRM കൈകൊണ്ട് എഴുതാൻ) + ആവശ്യമെങ്കിൽ type ചെയ്യാൻ ഒരു box. *അല്ലെങ്കിൽ* എപ്പോഴും ഒഴിഞ്ഞിരിക്കണോ?
7. **പേപ്പർ:** ✅ A4 (app-ലെ മറ്റ് PDFs പോലെ). Sample Letter size ആണ് — Letter വേണോ?
8. **Text styling:** Bold, Italic, Underline, alignment, bullet list, font size (Normal/Large) — ഇത് മതിയോ? (നിറം വേണോ?)
9. **PDF-ൽ ഒപ്പ്:** Sample-ൽ ഇല്ല — ✅ ഇല്ലാതെ തന്നെ. *അല്ലെങ്കിൽ* അവസാനം "Signature of Mail Agent" വേണോ?
