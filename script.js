const form = document.getElementById('receiveForm');
const bagList = document.getElementById('bagList');

let receivedBags = [];

form.addEventListener('submit', (e) => {
  e.preventDefault();

  const bagNumber = document.getElementById('bagNumber').value.trim();
  const office = document.getElementById('office').value;

  if (!bagNumber || !office) return;

  const bag = {
    id: Date.now(),
    number: bagNumber,
    office: office,
    date: new Date().toLocaleString()
  };

  receivedBags.push(bag);
  renderBagList();
  form.reset();
});

function renderBagList() {
  bagList.innerHTML = '';
  receivedBags.forEach((bag) => {
    const li = document.createElement('li');
    li.textContent = `${bag.number} from ${bag.office} at ${bag.date}`;
    bagList.appendChild(li);
  });
}
