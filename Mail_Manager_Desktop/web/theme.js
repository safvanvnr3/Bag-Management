/* Appearance preferences are separate from bag records and PDF settings. */
window.MailTheme = (() => {
  const key = 'mail-manager-theme';
  const choices = [
    { id: 'clay', name: 'Clay', detail: 'Cream canvas, black buttons and bright colour cards' },
    { id: 'current', name: 'Classic teal', detail: 'The original teal workspace' },
    { id: 'heritage', name: 'Green & Gold', detail: 'Forest green, warm cream and gold' },
    { id: 'dark', name: 'Dark Green', detail: 'Charcoal with emerald accents' },
    { id: 'postal', name: 'Postal Red', detail: 'Burgundy red with warm cream' }
  ];
  const root = document.documentElement;
  const computer = root.dataset.themeStorage === 'computer';
  const valid = value => choices.some(choice => choice.id === value);
  let current = 'clay', saving = false;
  if (computer) current = valid(root.dataset.theme) ? root.dataset.theme : 'clay';
  else { try { const saved = localStorage.getItem(key); if (valid(saved)) current = saved; } catch {} }
  function apply(value) {
    current = valid(value) ? value : 'clay';
    root.dataset.theme = current;
    document.querySelectorAll('input[name="mailTheme"]').forEach(input => { input.checked = input.value === current; });
  }
  apply(current);
  function panel() {
    return `<section class="panel appearance-panel" aria-labelledby="appearanceTitle"><h2 id="appearanceTitle">Appearance</h2><p class="hint">Choose a colour theme. Changes apply immediately and are remembered ${computer ? 'on this computer' : 'in this browser'}.</p><fieldset class="theme-selector"><legend>Colour theme</legend><div class="theme-options">${choices.map(choice => `<label class="theme-option"><input type="radio" name="mailTheme" value="${choice.id}" ${current === choice.id ? 'checked' : ''}><span class="theme-preview preview-${choice.id}" aria-hidden="true"><i class="preview-sidebar"></i><i class="preview-card"></i><i class="preview-button"></i></span><span class="theme-name">${choice.name}</span><span class="theme-detail">${choice.detail}</span></label>`).join('')}</div></fieldset><p class="theme-status hint" id="themeStatus" role="status" aria-live="polite">${choices.find(choice => choice.id === current).name} selected.</p></section>`;
  }
  function bind() {
    document.querySelectorAll('input[name="mailTheme"]').forEach(input => {
      input.disabled = saving;
      input.addEventListener('change', async () => {
        if (!input.checked || saving) return;
        const previous = current, next = input.value;
        if (!valid(next)) return;
        apply(next);
        const controls = [...document.querySelectorAll('input[name="mailTheme"]')];
        const status = document.getElementById('themeStatus');
        const label = choices.find(choice => choice.id === next).name;
        saving = true;
        controls.forEach(control => { control.disabled = true; });
        try {
          if (computer) {
            const response = await fetch('api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'theme', value: next }) });
            const result = await response.json();
            if (!response.ok || result.theme !== next) throw Error(result.error || 'Theme could not be saved.');
          } else localStorage.setItem(key, next);
          if (status) status.textContent = label + ' applied and saved.';
        } catch (error) {
          if (computer) { apply(previous); if (status) status.textContent = 'Theme could not be saved. Please try again.'; }
          else if (status) status.textContent = label + ' applied for this visit. Browser storage is unavailable.';
        } finally {
          saving = false;
          document.querySelectorAll('input[name="mailTheme"]').forEach(control => { control.disabled = false; });
        }
      });
    });
  }
  if (!computer) window.addEventListener('storage', event => {
    if ((event.key === key || event.key === null) && !saving) {
      apply(event.key === null ? 'clay' : event.newValue);
      const status = document.getElementById('themeStatus');
      if (status) status.textContent = choices.find(choice => choice.id === current).name + ' selected.';
    }
  });
  return { panel, bind };
})();
