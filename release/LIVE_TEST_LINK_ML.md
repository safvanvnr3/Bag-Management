# Mail Manager — ടെസ്റ്റ് ചെയ്യാൻ live link (GitHub Codespaces)

> **Test data മാത്രം.** ഇത് ഒരു demo ആണ്; യഥാർത്ഥ office data ഇവിടെ upload ചെയ്യരുത്.
> Windows app (Start_Mail_Manager.cmd) ഇതുകൊണ്ട് മാറുന്നില്ല.

## ആദ്യമായി തുറക്കാൻ (ഏകദേശം 2–3 മിനിറ്റ്)
1. GitHub-ൽ **safvanvnr3/Bag-Management** repo തുറക്കുക.
2. മുകളിൽ ഇടതുവശത്തെ branch menu-ൽ **claude/tirur-rms-mail-manager-v2-2-0-q7x2ix** തിരഞ്ഞെടുക്കുക.
3. പച്ച **Code** ബട്ടൺ → **Codespaces** tab → **Create codespace on claude/tirur-rms-…**
4. Codespace തയ്യാറായാൽ app സ്വയം start ആകും (താഴെ terminal-ൽ `DEMO MODE (test data only)` എന്ന് കാണാം), browser-ൽ ഒരു പുതിയ tab തുറക്കും.
   - Tab തുറന്നില്ലെങ്കിൽ: താഴെ **PORTS** tab → port **8080** → 🌐 (Open in Browser).
5. ആദ്യ തവണ **admin ID ഉണ്ടാക്കാൻ** ചോദിക്കും — ഏതെങ്കിലും test ID / password കൊടുക്കുക (യഥാർത്ഥ password വേണ്ട).
6. Sidebar → **DR Preparation** ഉൾപ്പെടെ എല്ലാം test ചെയ്യാം. PDF download / open ചെയ്യാം.

## Link-നെ കുറിച്ച്
- Link (`https://…-8080.app.github.dev`) **Private** ആണ് — നിങ്ങളുടെ GitHub login ഉള്ളവർക്ക് മാത്രം തുറക്കും. മറ്റൊരാൾക്ക് കാണിക്കണമെങ്കിൽ PORTS-ൽ port 8080 → right-click → *Port Visibility → Public* (അപ്പോൾ link ഉള്ള ആർക്കും തുറക്കാം; test കഴിഞ്ഞാൽ Private ആക്കുക).
- ഉപയോഗിക്കാതിരുന്നാൽ ~30 മിനിറ്റിൽ Codespace നിൽക്കും. വീണ്ടും: github.com/codespaces → ആ codespace → **Open**; app വീണ്ടും start ആകും, test data അവിടെ ഉണ്ടാകും.
- App വീണ്ടും start ചെയ്യാൻ terminal-ൽ: `bash .devcontainer/start-demo.sh`
- Free plan-ൽ മാസം ഏകദേശം 60 മണിക്കൂർ (2-core) സൗജന്യം. Test കഴിഞ്ഞാൽ github.com/codespaces-ൽ നിന്ന് **Stop** / **Delete** ചെയ്യാം.

## സുരക്ഷ (demo mode)
- `server.py --demo`: അതേ site-ൽ നിന്നുള്ള requests മാത്രം സ്വീകരിക്കും (മറ്റ് sites → 403); demo data folder മാത്രം; യഥാർത്ഥ Windows data folder തന്നാൽ start ആകില്ല; version "DEMO (test data only)" എന്ന് കാണിക്കും.
