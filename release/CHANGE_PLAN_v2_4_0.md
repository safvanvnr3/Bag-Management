# Tirur RMS Mail Manager v2.3.1 → v2.4.0 — മാറ്റങ്ങളുടെ പ്ലാൻ (Change Plan)

> **Status: approval കാത്തിരിക്കുന്നു.** Code-ൽ ഇതുവരെ ഒരു മാറ്റവും വരുത്തിയിട്ടില്ല.
> താഴെ **G. തീരുമാനിക്കേണ്ടവ** എന്ന ഭാഗത്തെ ചോദ്യങ്ങൾക്ക് ഉത്തരം തന്നശേഷം മാത്രമേ നടപ്പാക്കൂ.

---

## A. Item 1 — New user signup + Admin approval (internet വഴി remote ആയി)

### പ്രധാന വെല്ലുവിളി
ഇപ്പോഴത്തെ app പൂർണ്ണമായും **offline** ആണ്: server `127.0.0.1`-ൽ മാത്രം, ആ PC-ക്ക് പുറത്തുനിന്ന് ആർക്കും എത്താൻ പറ്റില്ല (ഇത് സുരക്ഷയ്ക്ക് നല്ലതാണ്).
Admin വീട്ടിൽ നിന്നോ phone-ൽ നിന്നോ approve ചെയ്യണമെങ്കിൽ, app-നും admin-നും ഇടയിൽ internet-ലുള്ള ഒരു ചെറിയ **"relay"** വേണം.

### സാധ്യമായ 3 വഴികൾ

| വഴി | എങ്ങനെ | ഗുണം | ദോഷം | ശുപാർശ |
|---|---|---|---|---|
| **1. Google Apps Script relay** (Google Sheet + Apps Script Web App) | Office-ന്റെ ഒരു Google account-ൽ ഒരു Sheet-ഉം Apps Script-ഉം (ഞാൻ code നൽകും, ~15 മിനിറ്റ് setup). App പുതിയ signup അവിടേക്ക് അയക്കും; admin phone-ൽ ഒരു web link തുറന്ന് Approve / Reject ചെയ്യും; app ഓരോ 1 മിനിറ്റിലും തീരുമാനം വായിക്കും. Admin-ന് പുതിയ request വന്നാൽ **email** അയക്കാം. | സൗജന്യം, server വേണ്ട, phone browser മതി, email അറിയിപ്പ് | ഒരു Google account വേണം; PC-ക്ക് internet വേണം | ✅ **ശുപാർശ** |
| 2. Supabase / Firebase (cloud database) | അതേ രീതി, പക്ഷേ ഒരു cloud database service | കൂടുതൽ മെച്ചപ്പെട്ട dashboard | account, API key, കൂടുതൽ setup | ആവശ്യമെങ്കിൽ |
| 3. Local app internet-ലേക്ക് തുറക്കുക (Cloudflare Tunnel / ngrok) | Admin നേരിട്ട് app തുറക്കും | relay വേണ്ട | **സുരക്ഷാ അപകടം** — മുഴുവൻ data-യും internet-ൽ എത്തും | ❌ ശുപാർശ ചെയ്യുന്നില്ല |

### ശുപാർശ ചെയ്ത രീതി (വഴി 1) — പ്രവർത്തനം
1. **Login സ്ക്രീനിൽ "New user? Sign up"** — Employee ID, പേര്, Password (2 തവണ), Mobile number (ഓപ്ഷണൽ), Designation (ഓപ്ഷണൽ).
2. User **"Pending approval"** ആയി local database-ൽ ചേർക്കും. Login ശ്രമിച്ചാൽ: *"നിങ്ങളുടെ അക്കൗണ്ട് admin approval കാത്തിരിക്കുന്നു."* Reject ചെയ്താൽ: *"Admin അപേക്ഷ നിരസിച്ചു."*
3. App relay-ലേക്ക് അയക്കുന്നത്: Request ID, Employee ID, പേര്, mobile, designation, സമയം. **Password ഒരിക്കലും അയക്കില്ല** (password hash PC-യിൽ മാത്രം).
4. Admin-ന് email: *"New user EMP123 (പേര്) — Approve / Reject"* ലിങ്കോടെ. Link തുറന്ന് **Admin PIN** നൽകി Approve (User / Admin role തിരഞ്ഞെടുത്ത്) അല്ലെങ്കിൽ Reject (കാരണം ഓപ്ഷണൽ).
5. App ഓരോ 1 മിനിറ്റിലും relay check ചെയ്യും (internet ഉള്ളപ്പോൾ മാത്രം). തീരുമാനം ലഭിച്ചാൽ user-ന്റെ നില മാറും; Activity log-ൽ *"approved remotely by ADM001"* എന്ന് രേഖപ്പെടുത്തും.
6. **Internet ഇല്ലെങ്കിലും** — Admin PC-യിൽ തന്നെ Admin tab → **Pending requests**-ൽ approve/reject ചെയ്യാം. Internet തിരിച്ചുവന്നാൽ sync ആകും.

### സുരക്ഷ
- Relay-യും app-ഉം തമ്മിൽ ഒരു രഹസ്യ **station key** (setup സമയത്ത് ഉണ്ടാക്കുന്നത്); ഓരോ സന്ദേശവും HMAC-SHA256 ഉപയോഗിച്ച് sign ചെയ്യും — വ്യാജ approval app സ്വീകരിക്കില്ല.
- Relay-യിൽ ഉള്ളത്: ID, പേര്, mobile, തീരുമാനം മാത്രം. Bags, Sets, PDFs ഒന്നും internet-ലേക്ക് പോകില്ല.
- Admin PIN relay-യിൽ hash ആയി; 5 തെറ്റായ ശ്രമങ്ങൾക്ക് ശേഷം 15 മിനിറ്റ് lock.
- ഒരേ Employee ID-ക്ക് ഒരു pending request മാത്രം; ദിവസം 20 signup-ൽ കൂടുതൽ അനുവദിക്കില്ല (spam തടയാൻ).
- Settings → **Remote approval**: relay URL, station key, ON/OFF, "Test connection" ബട്ടൺ, അവസാന sync സമയം. OFF ആക്കിയാൽ ഇപ്പോഴത്തെപ്പോലെ പൂർണ്ണമായും offline.

### ബാധിക്കുന്നവ
- `auth.py`: `users.status` (pending / active / rejected / disabled), signup, approve, reject.
- `relay.py` (പുതിയത്): relay-യുമായി sync (Python stdlib മാത്രം — പുതിയ download ഇല്ല).
- `server.py`: `signup` (login ഇല്ലാതെ), `pending-users`, `approve`, `reject`, relay settings.
- `web/auth.js`: Sign up form, pending/rejected സന്ദേശങ്ങൾ, Admin → Pending requests.
- `relay/Code.gs` + `relay/SETUP_മലയാളം.txt` (Google Apps Script code, setup നിർദ്ദേശങ്ങൾ).

---

## B. Item 2 — Default ML / Default Bag Entries-ന്റെ ക്രമം മാറ്റൽ

- ഓരോ വരിയിലും **▲ / ▼** ബട്ടണുകൾ (Admin-ന് മാത്രം — ഇപ്പോൾ Default entries admin-only ആയതിനാൽ). ഒപ്പം **drag-and-drop** (⠿ handle വലിച്ചിട്ട്).
- ക്രമം destination-wise സൂക്ഷിക്കും; **അടുത്ത Sets-ലും അതേ ക്രമം** തുടരും.
- Save ചെയ്യാത്ത counts ക്രമം മാറ്റുമ്പോൾ നഷ്ടപ്പെടില്ല.
- **PDF-ലും ഈ ക്രമം:** Mail List PDF-ലെ Loose Bags-ഉം Mail Lists Handed Over-ഉം default entries-ന്റെ ക്രമത്തിൽ ആദ്യം; തുടർന്ന് മറ്റ് (non-default) entries. (ഇപ്പോൾ loose bags office master ക്രമത്തിലാണ്.) — **G-ൽ സ്ഥിരീകരിക്കുക.**
- Server: `handoverDefault` op-ൽ `operation: "order"` (പുതിയ ക്രമത്തിലുള്ള ID list) — admin-only, activity log.

---

## C. Item 3 — Abstract PDF-ൽ From Office column ചെറുതാകുന്നത്

### കാരണം
ഇപ്പോൾ എല്ലാ bag-type columns-നും ആദ്യം സ്ഥലം കൊടുത്തശേഷം ബാക്കി സ്ഥലമാണ് From Office-ന്. Bag types കൂടുമ്പോൾ ആദ്യ column ഞെരുങ്ങുന്നു.

### പരിഹാരം
1. **From Office / MMS / Destination column-ന് ഉറപ്പായ വീതി:** ഏറ്റവും നീളമുള്ള പേരിന്റെ വീതി (കുറഞ്ഞത് 130pt, പരമാവധി 200pt; അതിൽ കൂടിയാൽ മാത്രം wrap).
2. ബാക്കി സ്ഥലം bag-type columns-ന്; ഓരോന്നിനും കുറഞ്ഞത് 38pt (header wrap ചെയ്യും, എണ്ണം വലത്തോട്ട് ചേർന്ന്).
3. Portrait-ൽ ഒതുങ്ങിയില്ലെങ്കിൽ → **Landscape**.
4. Landscape-ലും ഒതുങ്ങിയില്ലെങ്കിൽ → Bag types **ഒന്നിലധികം ഭാഗങ്ങളായി** (Part 1 of 2, Part 2 of 2). ഓരോ ഭാഗത്തിലും From Office column ആവർത്തിക്കും. **Total** column-ഉം **GRAND TOTAL** വരിയും എല്ലാ ഭാഗങ്ങളിലും ഉണ്ടാകും.
5. Font size 10.5pt-ൽ നിന്ന് കുറയ്ക്കില്ല (വായിക്കാൻ എളുപ്പത്തിന്).
6. Test: 2, 8, 16, 30 bag types ഉള്ള PDFs ഉണ്ടാക്കി, ആദ്യ column വീതി മാറുന്നില്ലെന്നും text മുറിയുന്നില്ലെന്നും ഉറപ്പാക്കും.

---

## D. Version, Testing, കൈമാറ്റം
- Version 2.3.1 → **2.4.0**. Database migration സ്വയം നടക്കും; അതിനുമുമ്പ് recovery copy എടുക്കും. നിലവിലെ users എല്ലാം "active" ആയി തുടരും.
- **Testing:** signup → pending login തടയൽ → local approve/reject → relay വഴി approve/reject (Apps Script-ന്റെ അതേ രീതിയിലുള്ള ഒരു local test relay ഉപയോഗിച്ച്; യഥാർത്ഥ Google relay-ക്ക് നിങ്ങളുടെ account വേണം) → sign ചെയ്യാത്ത / വ്യാജ approval തള്ളൽ → internet ഇല്ലാതെ queue → ക്രമം മാറ്റൽ + PDF ക്രമം → abstract PDF പല bag-type എണ്ണങ്ങളിൽ. എല്ലാ പഴയ tests-ഉം browser tests-ഉം വീണ്ടും.
- ZIP + Google Apps Script setup നിർദ്ദേശങ്ങൾ (മലയാളം, screenshots സഹിതം).

---

## G. തീരുമാനിക്കേണ്ടവ (ഉത്തരം തരിക)
1. **Relay:** Google Apps Script (ശുപാർശ) ഉപയോഗിക്കാമോ? Office-ന് ഉപയോഗിക്കാവുന്ന ഒരു Google account ഉണ്ടോ? (ഇല്ലെങ്കിൽ Supabase.)
2. **Admin-നെ എങ്ങനെ അറിയിക്കണം:** Email മതിയോ? (WhatsApp/SMS-ന് പണമടച്ചുള്ള service വേണം.)
3. **Signup-ൽ ചോദിക്കേണ്ട വിവരങ്ങൾ:** Employee ID, പേര്, Password — ഇവയ്ക്ക് പുറമേ Mobile, Designation വേണോ?
4. **Approve ചെയ്യുമ്പോൾ role:** Admin-ന് അവിടെ വെച്ച് User/Admin തിരഞ്ഞെടുക്കാമോ, അതോ എപ്പോഴും "User" മാത്രം?
5. **PDF ക്രമം:** Default entries-ന്റെ ക്രമം Mail List PDF-ലും പാലിക്കണോ? (ശുപാർശ: വേണം.)
6. **Remote ആയി മറ്റെന്തെങ്കിലും** (password reset, user disable) വേണോ, അതോ approve/reject മാത്രം?
