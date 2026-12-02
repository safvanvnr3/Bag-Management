# Tirur RMS Mail Manager v2.4.0 → v2.5.0 — മാറ്റങ്ങളുടെ പ്ലാൻ (പുതുക്കിയത്)

> **Status: അവസാന ഒരു തീരുമാനം കാത്തിരിക്കുന്നു** — Item 1-ൽ A / B / C ഏത് വേണം.
> App code-ൽ ഇതുവരെ ഒരു മാറ്റവും വരുത്തിയിട്ടില്ല. നിങ്ങളുടെ ഉത്തരങ്ങൾ (2–10) താഴെ ചേർത്തിട്ടുണ്ട്.

---

## A. Item 1 — പഴയ app വഴി admin-only കാര്യങ്ങൾ മാറ്റുന്നത് തടയൽ

### പ്രശ്നം എവിടെയാണ്
- **v2.3.0 മുതലുള്ള versions-ൽ login ഉണ്ട്.** അവയിൽ admin-only നിയമങ്ങൾ server തന്നെ പരിശോധിക്കും; അതിനാൽ അവ സുരക്ഷിതമാണ്.
- **പ്രശ്നം v2.2.0-ഉം അതിനുമുമ്പുള്ള versions-ഉം ആണ്.** ഇവയ്ക്ക് login ഇല്ല, പക്ഷേ ഒരേ data file ഉപയോഗിക്കുന്നു. അതിനാൽ ആർക്കും masters മാറ്റാനും Set delete ചെയ്യാനും കഴിയും.
- പഴയ ZIP-ലെ code മാറ്റാനാവില്ല. അതുകൊണ്ട് തടയൽ **data file-ൽ** തന്നെ വേണം.

### മൂന്ന് വഴികൾ — മൂന്നും യഥാർത്ഥ v2.2.0 code ഉപയോഗിച്ച് പരീക്ഷിച്ചു ✅

| | A. പൂർണ്ണമായി തടയുക | B. പഴയ app = കാണാൻ മാത്രം | C. Admin-only മാത്രം തടയുക |
|---|---|---|---|
| പഴയ app തുറക്കുമോ | ❌ ഇല്ല — "This old version is blocked. Please open the latest version…" | ✅ തുറക്കും, data കാണാം | ✅ തുറക്കും |
| Bag entry, ML മുതലായ സാധാരണ ജോലി | ❌ | ❌ (Save ചെയ്യാനാവില്ല) | ✅ (login ഇല്ലാതെ) |
| Masters (office, bag type, MMS, RMS/ICH/Section) | ❌ | ❌ | ❌ തടയും |
| Set delete / locked Set reopen / Default entries | ❌ | ❌ | ❌ തടയും |
| Login / ownership / ഒരു ദിവസം ഒരു Set നിയമങ്ങൾ | — | — | ⚠ പഴയ app ഇവ പാലിക്കില്ല |
| Login ഇല്ലാതെ data കാണാൻ | ❌ | ⚠ കഴിയും | ⚠ കഴിയും |
| സുരക്ഷ | ഏറ്റവും ഉയർന്നത് | നല്ലത് | ഭാഗികം |
| പരീക്ഷണ ഫലം (v2.2.0) | start ആകാതെ സന്ദേശം കാണിച്ചു | തുറന്നു; bag add, master, delete — മൂന്നും പരാജയപ്പെട്ടു | bag add ✅; master edit, Set delete — "Admin-only change refused" |

**ശുപാർശ: A** — ഏറ്റവും ലളിതവും സുരക്ഷിതവുമായ വഴി. Login ഇല്ലാതെ ആർക്കും data കാണാനോ മാറ്റാനോ കഴിയില്ല.
പഴയ app-ൽ data **കാണാൻ** മാത്രം അനുവദിക്കണമെങ്കിൽ B. പഴയ app-ൽ **സാധാരണ ജോലി തുടരണമെങ്കിൽ** മാത്രം C (പക്ഷേ C-യിൽ login, ownership നിയമങ്ങൾ ബാധകമാകില്ല).

### എല്ലാ വഴികളിലും പൊതുവായത്
- v2.5.0 ആദ്യം തുറക്കുമ്പോൾ ഒരു recovery copy എടുക്കും. നിങ്ങളുടെ data നഷ്ടപ്പെടില്ല.
- **Admin panel → Allowed versions:** v2.5.0 മുതലുള്ള ഓരോ version-നും tick ഉണ്ടാകും. Tick ഇല്ലാത്ത version തുറന്നാൽ login-ന് മുമ്പുതന്നെ ഈ സന്ദേശം വരും: **"ഈ version admin അനുവദിച്ചിട്ടില്ല. Version 2.5.x-ലേക്ക് update ചെയ്യുക"**.
  - Admin ഇപ്പോൾ ഉപയോഗിക്കുന്ന version untick ചെയ്യാൻ കഴിയില്ല.
  - എല്ലാ മാറ്റങ്ങളും Activity log-ൽ രേഖപ്പെടുത്തും.
- v2.3.x / v2.4.0: A-യിൽ തടയും. B / C-യിൽ അവ login-ഓടെ പ്രവർത്തിക്കും; admin-only നിയമങ്ങൾ അവിടെ ഇതിനകം ഉണ്ട്.
- **പരിമിതി:** ഇത് ഒരു offline app ആണ്. പഴയ ZIP **മറ്റൊരു PC-യിലോ Windows account-ലോ** തുറന്നാൽ അവിടെ പുതിയ ശൂന്യ data ഉണ്ടാകും. നിങ്ങളുടെ data അവിടെ കാണില്ല.

---

## B. Item 2 — Signup + Temporary ID

1. Login സ്ക്രീനിൽ **"New user? Sign up"**: Employee ID, പേര്, Password (2 തവണ).
2. Signup കഴിഞ്ഞാൽ app ഒരു **Temporary ID**-ഉം (ഉദാ. `TMP-4821`) **Temporary password**-ഉം ഒരു തവണ കാണിക്കും. ഇത് എഴുതി സൂക്ഷിക്കണം.
3. **Approval / Reject വരെ** user ഈ temporary ID ഉപയോഗിച്ച് ജോലി ചെയ്യും. Set എണ്ണത്തിന് പരിധിയില്ല; സാധാരണ "User" നിയമങ്ങൾ ബാധകം. *(ഉത്തരം 2, 4)*
4. ഈ കാലയളവിൽ സ്വന്തം Employee ID ഉപയോഗിച്ച് login ചെയ്താൽ: *"Admin approval കാത്തിരിക്കുന്നു — Temporary ID ഉപയോഗിക്കുക."*
5. **Admin panel → Pending signups** (ഈ PC-യിൽ മാത്രം — *ഉത്തരം 5*): Employee ID, പേര്, signup സമയം, temporary ID, അത് ഉണ്ടാക്കിയ Sets. ഇവിടെ **Approve** (User / Admin role തിരഞ്ഞെടുത്ത്) അല്ലെങ്കിൽ **Reject**.
6. **Approve ചെയ്താൽ:**
   - Employee ID + signup-ൽ നൽകിയ password കൊണ്ട് login ചെയ്യാം.
   - Temporary ID ഉടൻ പ്രവർത്തനരഹിതമാകും.
   - Temporary ID ഉണ്ടാക്കിയ എല്ലാ Sets-ന്റെയും owner യഥാർത്ഥ Employee ID ആകും. *(ഉത്തരം 3)*
7. **Reject ചെയ്താൽ:**
   - Temporary ID ഉടൻ പ്രവർത്തനരഹിതമാകും.
   - ആ Sets reject ചെയ്ത admin-ന്റെ കീഴിലാകും (delete ചെയ്യില്ല).
8. Activity log-ൽ signup, approve, reject എന്നിവ രേഖപ്പെടുത്തും. Temporary ID ചെയ്ത ഓരോ മാറ്റവും ആ ID-യുടെ പേരിൽ കാണാം.

---

## C. Item 3 — Section/RTN ML PDF: Existing format / New format

- Section/RTN ML പേജിൽ **Generate PDF**-ന് അടുത്ത് **Existing format / New format** switch വരും. അവസാന തിരഞ്ഞെടുപ്പ് ഓർത്തുവെക്കും.
- **Existing format:** ഇപ്പോഴത്തെ PDF തന്നെ, ഒരു മാറ്റവുമില്ല.
- **New format — നൽകിയ MAIL_LIST.xlsx പോലെ:**
  - മുകളിൽ: Department of Posts, India / Tirur RMS L2U / **Mail List**; To · Set Date · Set Name.
  - വലതുവശത്ത് totals box: Due mails · Unusual mails · ആകെ.
  - **"DETAILS OF DUE MAILS AND UNUSUAL MAILS"** (spelling ശരിയാക്കി — *ഉത്തരം 10*).
  - **8 സ്ഥിരം columns** (*ഉത്തരം 7*): OFFICE OF DESPATCH | OFFICE OF DESTINATION | **DUE MAILS:** TB · MAIL BAG · B/O BAG · A/C BAG | **UNUSUAL MAILS:** PRCL BAG · PKT BAG · SPL BAG · T/C.
  - **ഓരോ From → To → bag type-നും ഒരു വരി** (*ഉത്തരം 8*). Number ഉള്ളതും ഇല്ലാത്തതുമായ bags ഒരുമിച്ച്: column-ൽ ആകെ എണ്ണം, വലതുവശത്ത് `PL ( CBL0123456789, CBL0987654321 )`.
  - **MLs:** TB column-ൽ MLs എണ്ണം, വലതുവശത്ത് `ML WITH ( 4 ) Bags`.
  - **Notes** (bag / ML notes) വിശദാംശത്തിന് ശേഷം "Note: …" ആയി ചേർക്കും (*ഉത്തരം 9*).
  - TOTAL വരി (ഓരോ column-ന്റെയും ആകെ). DO Signature / RO Signature, Date Stamp DO / Date Stamp RO.
  - Default entries-ന്റെ ക്രമം പാലിക്കും. Bold black style. നീളമുള്ള lists wrap ചെയ്യും. കൂടുതൽ വരികൾ അടുത്ത പേജിൽ തുടരും, header ആവർത്തിക്കും.
- **Admin panel → "New format columns":** ഓരോ bag type-നും ഏത് column വേണമെന്ന് dropdown വഴി തിരഞ്ഞെടുക്കാം (bag type code അനുസരിച്ച്; എല്ലാ Sets-നും destinations-നും ബാധകം). **തുടക്ക mapping** (*ഉത്തരം 6*):

  | Bag type | Column |
  |---|---|
  | MLs (എണ്ണം) | TB |
  | AC TB | TB |
  | L, L/E | MAIL BAG |
  | PL | PRCL BAG |
  | PKT | PKT BAG |
  | SPL | SPL BAG |
  | മറ്റുള്ളവ (SPD, BLD, KFGN, LPC, CLT PC, PSD …) | admin തിരഞ്ഞെടുക്കണം |

- Map ചെയ്യാത്ത bag type ഉണ്ടെങ്കിൽ New format PDF ഉണ്ടാകില്ല. പകരം ഈ സന്ദേശം വരും: *"ഈ bag types-ന് column നിശ്ചയിച്ചിട്ടില്ല: … (Admin → New format columns)"*.
- PDF history-യിൽ രണ്ട് formats-ഉം വേറെ വേറെ സൂക്ഷിക്കും.

---

## D. Version / Testing
- Version **2.5.0**. ആദ്യം തുറക്കുമ്പോൾ recovery copy എടുക്കും. Backup / restore, launcher switch എന്നിവ പഴയപോലെ തുടരും.
- **Tests:**
  - **Item 1:** v2.1.0, v2.2.0, v2.3.1, v2.4.0 എന്നിവയുടെ യഥാർത്ഥ ZIPs തിരഞ്ഞെടുത്ത വഴി (A/B/C) അനുസരിച്ച് പെരുമാറുന്നുവെന്ന് പരീക്ഷിക്കും. v2.5.x allow / block, "update ചെയ്യുക" സന്ദേശം എന്നിവയും.
  - **Item 2:** signup → temporary ID → ജോലി → approve (Sets owner മാറുന്നു) / reject.
  - **Item 3:** നൽകിയ Excel-ലെ അതേ data ഉപയോഗിച്ച് New format PDF ഉണ്ടാക്കി Excel-മായി ഒത്തുനോക്കും. Mapping മാറ്റൽ, map ചെയ്യാത്ത type, notes, multipage എന്നിവയും.
  - എല്ലാ പഴയ tests-ഉം browser tests-ഉം വീണ്ടും.

## E. ബാക്കിയുള്ള ഒരേയൊരു ചോദ്യം
**Item 1-ന് A, B, C — ഏത് വേണം?** (ശുപാർശ: A)
