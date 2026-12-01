# Tirur RMS Mail Manager v2.4.0 → v2.5.0 — മാറ്റങ്ങളുടെ പ്ലാൻ

> **Status: approval കാത്തിരിക്കുന്നു.** App code-ൽ ഒരു മാറ്റവും വരുത്തിയിട്ടില്ല.
> താഴെ **D. സംശയങ്ങൾ** എന്ന ഭാഗത്തെ ചോദ്യങ്ങൾക്ക് ഉത്തരം തന്നശേഷം മാത്രം നടപ്പാക്കും.

---

## A. Item 1 — പഴയ versions തടയൽ + Admin panel-ൽ അനുവദിക്കുന്ന versions

### പ്രശ്നം
പഴയ versions-ന് (v2.2.0-ഉം അതിനുമുമ്പുള്ളവയും) login ഇല്ല. എല്ലാ versions-ഉം ഒരേ data file ആണ് ഉപയോഗിക്കുന്നത് (`%LOCALAPPDATA%\TirurMailManager2\mail-manager.sqlite`). പഴയ ZIP-ലെ code ഇനി മാറ്റാനാവില്ല; അതിനാൽ തടയൽ **data file വഴി** ചെയ്യണം.

### പരിഹാരം (ഇതിനകം പരീക്ഷിച്ചു ✅)
1. v2.5.0 ആദ്യമായി തുറക്കുമ്പോൾ: recovery copy എടുക്കും → data പുതിയ file-ലേക്ക് മാറ്റും (`mail-manager-v3.sqlite`, അതേ folder) → പഴയ file-ന്റെ സ്ഥാനത്ത് ഒരു **"guard" database** വെക്കും.
2. പഴയ version തുറന്നാൽ guard database കാരണം app start ആകില്ല. Windows-ൽ ഈ സന്ദേശം കാണിക്കും:
   *"MAIL MANAGER: This old version is blocked. Please open the latest version from the new folder (Start_Mail_Manager.cmd). Ask your admin."*
   (v2.1.0, v2.2.0, v2.3.1, v2.4.0 എന്നിവയുടെ യഥാർത്ഥ code ഉപയോഗിച്ച് ഇത് പരീക്ഷിച്ചു — നാലും ഈ സന്ദേശത്തോടെ നിന്നു.)
3. Data-യ്ക്ക് ഒന്നും സംഭവിക്കില്ല; പഴയ version-ന് പുതിയ file കാണാൻ പോലും കഴിയില്ല.

### Admin panel → "Allowed versions" (v2.5.0 മുതലുള്ളവയ്ക്ക്)
- ഈ computer-ൽ തുറന്നിട്ടുള്ള ഓരോ version-ഉം (2.5.0, 2.5.1, …) ഒരു list-ൽ checkbox-ഓടെ കാണിക്കും. ഓരോന്നിനും അവസാനം തുറന്ന സമയവും ഉണ്ടാകും.
- Admin tick മാറ്റിയാൽ ആ version തുറക്കുമ്പോൾ login-ന് മുമ്പുതന്നെ ഈ സന്ദേശം വരും: **"ഈ version (2.5.0) admin അനുവദിച്ചിട്ടില്ല. പുതിയ version-ലേക്ക് update ചെയ്യുക: 2.5.1"** (അനുവദിച്ചതിൽ ഏറ്റവും പുതിയതിന്റെ പേര്).
- **"ഇതിനേക്കാൾ പഴയ versions തടയുക"** എന്ന ഒറ്റ setting-ഉം ഉണ്ടാകും.
- Admin ഇപ്പോൾ ഉപയോഗിക്കുന്ന version untick ചെയ്യാൻ പറ്റില്ല. അങ്ങനെ എല്ലാവരും പുറത്താകുന്നത് ഒഴിവാകും.
- എല്ലാ മാറ്റങ്ങളും Activity log-ൽ രേഖപ്പെടുത്തും.

### പരിമിതികൾ (സത്യസന്ധമായി)
- **v2.4.0-ഉം അതിനുമുമ്പുള്ള എല്ലാ versions-ഉം സ്ഥിരമായി തടയപ്പെടും.** ആ versions-ന് admin-ന്റെ list വായിക്കാനുള്ള code ഇല്ലാത്തതിനാൽ അവയെ വീണ്ടും "allow" ചെയ്യാൻ കഴിയില്ല. Admin panel-ലെ തിരഞ്ഞെടുപ്പ് v2.5.0 മുതലുള്ളവയ്ക്കാണ്.
- ഇത് ഒരു offline app ആണ്. ആരെങ്കിലും പഴയ ZIP **മറ്റൊരു computer-ലോ മറ്റൊരു Windows account-ലോ** തുറന്നാൽ അവിടെ പുതിയ ശൂന്യ data ഉണ്ടാകും (നിങ്ങളുടെ data കാണില്ല). അത് തടയാൻ internet അടിസ്ഥാനമായ license system വേണ്ടിവരും.

---

## B. Item 2 — Signup + Temporary ID (admin approval വരെ)

### പ്രവർത്തനം (നിർദ്ദേശം)
1. Login സ്ക്രീനിൽ **"New user? Sign up"**: Employee ID, പേര്, Password (2 തവണ).
2. Signup കഴിഞ്ഞാൽ app ഒരു **Temporary ID**-ഉം (ഉദാ. `TMP-4821`) **Temporary password**-ഉം സ്ക്രീനിൽ കാണിക്കും. ഇത് ഒരു തവണ മാത്രമേ കാണിക്കൂ; എഴുതി സൂക്ഷിക്കണം.
3. Approval വരെ user ഈ temporary ID ഉപയോഗിച്ച് login ചെയ്യും. സ്വന്തം Employee ID ഉപയോഗിച്ചുള്ള login തടയും: *"Admin approval കാത്തിരിക്കുന്നു"*.
4. **Temporary ID-യുടെ പരിധി: 2 Sets മാത്രം** (അർത്ഥം **D-2**-ൽ സ്ഥിരീകരിക്കുക). 3-ാമത്തെ Set-ന് ശ്രമിച്ചാൽ: *"Temporary ID-ക്ക് 2 Sets മാത്രം. Admin approval-ന് ശേഷം തുടരാം."*
5. Admin panel → **Pending signups**: Employee ID, പേര്, signup സമയം, temporary ID ഉപയോഗിച്ച Sets. ഇവിടെ **Approve** (User/Admin role തിരഞ്ഞെടുത്ത്) അല്ലെങ്കിൽ **Reject**.
6. **Approve ചെയ്താൽ:** Employee ID + signup-ൽ നൽകിയ password കൊണ്ട് login ചെയ്യാം. Temporary ID ഉടൻ പ്രവർത്തനരഹിതമാകും. Temporary ID ഉണ്ടാക്കിയ Sets-ന്റെ owner യഥാർത്ഥ Employee ID ആകും (**D-3**).
7. **Reject ചെയ്താൽ:** Temporary ID ഉടൻ പ്രവർത്തനരഹിതമാകും. ആ Sets admin-ന്റെ കീഴിലാകും (delete ചെയ്യില്ല).
8. Temporary ID-ക്ക് Admin tab, Masters, Default entries എന്നിവ ലഭ്യമല്ല (ഇപ്പോഴത്തെ "User" നിയമങ്ങൾ + 2 Set പരിധി).

---

## C. Item 3 — Section/RTN ML PDF: Existing format / New format

- Section/RTN ML പേജിൽ **Generate PDF**-ന് അടുത്ത് **Existing format / New format** switch വരും (Mail Lists പേജിലേതുപോലെ). അവസാന തിരഞ്ഞെടുപ്പ് ഓർത്തുവെക്കും.
- **Existing format:** ഇപ്പോഴത്തെ Mail List PDF, ഒരു മാറ്റവുമില്ല.
- **New format — നൽകിയ MAIL_LIST.xlsx പോലെ:**
  - Department of Posts, India / Tirur RMS L2U / **Mail List**
  - To : (destination) · Set Date · Set Name
  - മുകളിൽ വലതുവശത്ത് totals box: Due mails · Unusual mails · ആകെ
  - തലക്കെട്ട്: "DETAILS OF DUE MAILS AND UNUSUAL MAILS"
  - Columns: OFFICE OF DESPATCH | OFFICE OF DESTINATION | **DUE MAILS** (TB · MAIL BAG · B/O BAG · A/C BAG) | **UNUSUAL MAILS** (PRCL BAG · PKT BAG · SPL BAG · T/C)
  - ഓരോ വരി: From → To, ആ bag type-ന്റെ column-ൽ എണ്ണം. ആ cell-ന്റെ വലതുവശത്ത് വിശദാംശം: ഉദാ. `PL (CBL0123456789, CBL0987654321)` അല്ലെങ്കിൽ `L/E`.
  - **MLs:** TB column-ൽ MLs എണ്ണം, വലതുവശത്ത് `ML WITH ( 4 ) Bags`.
  - TOTAL വരി (ഓരോ column-ന്റെയും ആകെ), DO Signature / RO Signature, Date Stamp DO / Date Stamp RO.
  - Default entries-ന്റെ ക്രമം (v2.4.0) പാലിക്കും. Bold black Handover style. നീളമുള്ള bag number lists wrap ചെയ്യും. ആവശ്യമെങ്കിൽ അടുത്ത പേജിൽ തുടരും, header ആവർത്തിക്കും.
- **Admin panel → "New format columns":** ഓരോ bag type-നും (PL, L, L/E, SPD …) ഏത് column-ൽ വരണമെന്ന് dropdown വഴി തിരഞ്ഞെടുക്കാം (TB … T/C). ഈ mapping എല്ലാ Sets-നും destinations-നും ബാധകമാണ്. Excel-ൽ നിന്ന് ഊഹിച്ച തുടക്ക mapping (D-6-ൽ സ്ഥിരീകരിക്കുക):
  - PL → PRCL BAG, L → MAIL BAG, L/E → MAIL BAG, PKT → PKT BAG, SPL → SPL BAG, AC TB → A/C BAG.
- Map ചെയ്യാത്ത bag type ഉണ്ടെങ്കിൽ New format PDF ഉണ്ടാകില്ല. പകരം ഈ സന്ദേശം: *"ഈ bag types-ന് column നിശ്ചയിച്ചിട്ടില്ല: … (Admin → New format columns)"*. തെറ്റായ column-ൽ നിശബ്ദമായി എണ്ണം വരാതിരിക്കാനാണിത്.
- PDF history-യിൽ രണ്ട് formats-ഉം വേറെ വേറെ സൂക്ഷിക്കും (MMS Existing/New format പോലെ).

---

## D. സംശയങ്ങൾ — ഉത്തരം തരിക

**Item 1**
1. v2.4.0-ഉം അതിനുമുമ്പുള്ള എല്ലാ versions-ഉം **സ്ഥിരമായി** തടയുന്നത് ശരിയാണോ? (Admin panel-ലെ തിരഞ്ഞെടുപ്പ് v2.5.0 മുതലുള്ളവയ്ക്ക്.)

**Item 2**
2. **"2 set മാത്രം"** എന്നതിന്റെ അർത്ഥം ഏത്?
   (a) Temporary ID-ക്ക് **പുതിയ Sets 2 എണ്ണം വരെ ഉണ്ടാക്കാം**, അവയിൽ മാത്രം ജോലി ചെയ്യാം; അല്ലെങ്കിൽ
   (b) shared / മറ്റ് Sets ഉൾപ്പെടെ **ആകെ 2 വ്യത്യസ്ത Sets-ൽ മാത്രം** മാറ്റങ്ങൾ വരുത്താം.
3. Approve ചെയ്യുമ്പോൾ Temporary ID ഉണ്ടാക്കിയ Sets യഥാർത്ഥ Employee ID-യുടേതാക്കണോ? (ശുപാർശ: ആക്കണം.)
4. Temporary ID-ക്ക് കാലാവധി വേണോ (ഉദാ. 7 ദിവസം), അതോ approval / reject വരെ മതിയോ?
5. Approval ഈ PC-യിലെ Admin panel-ൽ നിന്ന് മാത്രം മതിയോ? (മുമ്പ് പറഞ്ഞ internet വഴിയുള്ള remote approval ഇപ്പോൾ ഉൾപ്പെടുത്തേണ്ടതില്ലെന്ന് കരുതുന്നു.)

**Item 3**
6. Bag type → column തുടക്ക mapping ശരിയാണോ? **TB**, **T/C** columns-ൽ എന്താണ് വരേണ്ടത്? (Excel-ൽ MLs TB-ൽ ആണ് — TB = MLs എണ്ണം എന്ന് കരുതുന്നു.) **B/O BAG**-ലേക്ക് ഏത് bag types?
7. ഈ 8 columns സ്ഥിരമാണോ, അതോ admin-ന് column പേരുകൾ മാറ്റാനും / columns ചേർക്കാനും കഴിയണോ?
8. ഒരേ From → To-യ്ക്ക് bag number ഉള്ളതും ഇല്ലാത്തതുമായ bags ഒരേ വരിയിൽ വേണോ, അതോ Excel-ലെ L / L/E പോലെ വേറെ വരികൾ വേണോ? (ശുപാർശ: ഒരേ bag type ആണെങ്കിൽ ഒരു വരി — എണ്ണം ആകെ, numbers ബ്രാക്കറ്റിൽ.)
9. Notes (bag / ML notes) New format-ൽ വേണോ? വേണമെങ്കിൽ വിശദാംശത്തിന്റെ അവസാനം "Note: …" ആയി ചേർക്കാം.
10. Excel-ൽ "DETIALS" എന്നാണ്. PDF-ൽ "DETAILS" എന്ന് ശരിയാക്കട്ടെ?

---

## E. Version / Testing
- Version **2.5.0**. Data file മാറ്റുന്നതിന് മുമ്പ് recovery copy എടുക്കും. Backup / restore, launcher switch എന്നിവ പഴയപോലെ തുടരും.
- **Tests:**
  - പഴയ v2.1.0–v2.4.0 ZIPs guard database-ൽ തടയപ്പെടുന്നു.
  - v2.5.x allow / block, "update ചെയ്യുക" സന്ദേശം.
  - Signup, temporary ID, 2-Set പരിധി, approve / reject.
  - New format PDF: നൽകിയ Excel-ലെ data അതേപടി ഉപയോഗിച്ച് ഉണ്ടാക്കി Excel-മായി ഒത്തുനോക്കും.
  - എല്ലാ പഴയ tests-ഉം browser tests-ഉം വീണ്ടും.
