const categoryNames = {
  bijouterie: 'Jewellery', botwear: 'Bottoms', bra: 'Bras', braslets: 'Bracelets',
  collars: 'Collars', dress: 'Dresses', glasses: 'Glasses', panties: 'Underwear',
  shoes: 'Shoes', topwear: 'Tops'
};
const slots = [
  ...Object.entries(categoryNames).map(([id, label]) => ({ id, label, category: id })),
  ...[1, 2, 3].map(number => ({ id: 'extra-' + number, label: 'Extra ' + number }))
];
const catalog = new Map(outfitCatalog.map(item => [item.id, item]));
const bodyTypes = [...new Set(outfitCatalog.map(item => item.body))].sort();
const planFormat = 'ankh-dx-outfit-plan';
const storageKey = 'ankh-outfit-lab-v1';
const dragType = 'application/x-ankh-outfit-item';
const bodyField = document.querySelector('#outfit-body');
const categoryField = document.querySelector('#outfit-category');
const search = document.querySelector('#outfit-search');
const itemsView = document.querySelector('#outfit-items');
const slotsView = document.querySelector('#outfit-slots');
const zonesView = document.querySelector('#outfit-zones');
const status = document.querySelector('#outfit-status');
const remove = document.querySelector('#outfit-remove');
let body = bodyTypes[0];
let selectedSlot = null;
let plan = Object.fromEntries(bodyTypes.map(type => [type, {}]));

function accepts(slot, item) {
  return Boolean(slot && item && (!slot.category || slot.category === item.category));
}

function readPlan(data) {
  if (data?.format !== planFormat || data.version !== 1 || !bodyTypes.includes(data.body) ||
      !data.outfits || typeof data.outfits !== 'object') throw new Error('Invalid outfit plan');
  const outfits = Object.fromEntries(bodyTypes.map(type => [type, {}]));
  for (const [type, assignments] of Object.entries(data.outfits)) {
    if (!bodyTypes.includes(type) || !assignments || typeof assignments !== 'object') throw new Error('Unknown avatar type');
    for (const [id, assignment] of Object.entries(assignments)) {
      const item = catalog.get(assignment?.item);
      if (item?.body !== type || !accepts(slots.find(slot => slot.id === id), item)) throw new Error('Unknown slot or item');
      const colors = Object.fromEntries(item.zones.map(zone => {
        const color = assignment.colors?.[zone.name];
        if (color !== undefined && (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color))) {
          throw new Error('Invalid colour');
        }
        return [zone.name, color || zone.color];
      }));
      outfits[type][id] = { item: item.id, colors };
    }
  }
  return { body: data.body, outfits };
}

function snapshot() {
  return { format: planFormat, version: 1, body, outfits: plan };
}

function save() {
  try { localStorage.setItem(storageKey, JSON.stringify(snapshot())); }
  catch { status.textContent = 'Browser storage is unavailable. Export the plan to keep your changes.'; }
}

function text(tag, value) {
  const element = document.createElement(tag);
  element.textContent = value;
  return element;
}

function setFilters() {
  bodyField.value = body;
  const categories = [...new Set(outfitCatalog.filter(item => item.body === body).map(item => item.category))];
  categoryField.replaceChildren(new Option('All categories', ''), ...categories
    .map(category => new Option(categoryNames[category] || category, category))
    .sort((left, right) => left.text.localeCompare(right.text)));
}

function renderCatalog() {
  const query = search.value.trim().toLowerCase();
  const results = outfitCatalog.filter(item => item.body === body
    && (!categoryField.value || item.category === categoryField.value)
    && [item.label, item.source, item.id, categoryNames[item.category]].some(value => value?.toLowerCase().includes(query)));
  document.querySelector('#outfit-count').textContent = results.length + ' items';
  itemsView.replaceChildren();
  if (!results.length) itemsView.append(text('p', 'No clothing matches your search.'));
  for (const item of results.sort((left, right) => left.label.localeCompare(right.label))) {
    const button = text('button', '');
    button.type = 'button';
    button.className = 'outfit-item';
    button.dataset.item = item.id;
    button.draggable = true;
    button.title = item.source;
    button.append(text('strong', item.label), text('small', categoryNames[item.category] || item.category));
    button.addEventListener('click', () => {
      const selected = slots.find(slot => slot.id === selectedSlot);
      const destination = accepts(selected, item) ? selected : slots.find(slot => slot.category === item.category);
      equip(item.id, destination?.id);
      slotsView.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
    button.addEventListener('dragstart', event => {
      event.dataTransfer.setData(dragType, JSON.stringify({ item: item.id }));
      event.dataTransfer.effectAllowed = 'copy';
    });
    itemsView.append(button);
  }
}

function renderSlots() {
  slotsView.replaceChildren();
  for (const slot of slots) {
    const entry = plan[body][slot.id];
    const item = catalog.get(entry?.item);
    const button = text('button', '');
    button.type = 'button';
    button.className = 'outfit-slot';
    button.dataset.slot = slot.id;
    button.draggable = Boolean(item);
    button.setAttribute('aria-pressed', String(slot.id === selectedSlot));
    button.append(text('strong', slot.label), text('small', item?.label || 'Empty'));
    button.addEventListener('click', () => {
      selectedSlot = slot.id;
      for (const option of slotsView.children) option.setAttribute('aria-pressed', String(option === button));
      renderZones();
    });
    button.addEventListener('dragstart', event => {
      if (!item) return;
      event.dataTransfer.setData(dragType, JSON.stringify({ item: item.id, from: slot.id }));
      event.dataTransfer.effectAllowed = 'move';
    });
    button.addEventListener('dragover', event => {
      if (!event.dataTransfer.types.includes(dragType)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = event.dataTransfer.effectAllowed === 'move' ? 'move' : 'copy';
      button.dataset.dropActive = '';
    });
    button.addEventListener('dragleave', () => delete button.dataset.dropActive);
    button.addEventListener('drop', event => {
      event.preventDefault();
      delete button.dataset.dropActive;
      try {
        const { item: id, from } = JSON.parse(event.dataTransfer.getData(dragType));
        equip(id, slot.id, from);
      } catch {
        status.textContent = 'Drag an item from the clothing catalog or an occupied slot.';
      }
    });
    slotsView.append(button);
  }
}

function equip(id, destination, origin) {
  const item = catalog.get(id);
  const slot = slots.find(candidate => candidate.id === destination);
  const outfit = plan[body];
  if (item?.body !== body || !accepts(slot, item) || (origin && outfit[origin]?.item !== id)) {
    status.textContent = 'That item does not fit this slot.';
    return;
  }
  const existing = outfit[destination];
  if (origin && origin !== destination) {
    if (existing && !accepts(slots.find(candidate => candidate.id === origin), catalog.get(existing.item))) {
      status.textContent = 'That swap would put an item in an incompatible slot.';
      return;
    }
    outfit[destination] = outfit[origin];
    if (existing) outfit[origin] = existing;
    else delete outfit[origin];
  } else if (existing?.item !== id) {
    outfit[destination] = { item: id, colors: Object.fromEntries(item.zones.map(zone => [zone.name, zone.color])) };
  }
  selectedSlot = destination;
  status.textContent = item.label + ' equipped in ' + slot.label + '.';
  renderSlots();
  renderZones();
  save();
}

function renderZones() {
  const entry = plan[body][selectedSlot];
  const item = catalog.get(entry?.item);
  zonesView.replaceChildren();
  remove.disabled = !item;
  if (!item) {
    zonesView.append(text('p', 'Select an equipped item to edit its colours.'));
    return;
  }
  zonesView.append(text('p', item.label));
  if (!item.zones.length) {
    zonesView.append(text('p', 'The local manifest does not list material zones for this item.'));
    return;
  }
  const list = text('div', '');
  list.className = 'outfit-zones-list';
  for (const zone of item.zones) {
    const label = text('label', zone.name);
    label.className = 'outfit-zone';
    const field = document.createElement('input');
    field.type = 'color';
    field.value = entry.colors[zone.name] || zone.color;
    field.addEventListener('input', () => {
      entry.colors[zone.name] = field.value;
      save();
    });
    label.prepend(field);
    list.append(label);
  }
  zonesView.append(list);
}

function renderOutfit() {
  setFilters();
  renderCatalog();
  renderSlots();
  renderZones();
}

bodyField.addEventListener('change', () => {
  body = bodyField.value;
  selectedSlot = null;
  renderOutfit();
  save();
});
categoryField.addEventListener('change', renderCatalog);
search.addEventListener('input', renderCatalog);
remove.addEventListener('click', () => {
  delete plan[body][selectedSlot];
  renderSlots();
  renderZones();
  save();
});

const file = document.querySelector('#outfit-file');
document.querySelector('#outfit-import').addEventListener('click', () => file.click());
file.addEventListener('change', async () => {
  const selected = file.files[0];
  if (!selected) return;
  try {
    const loaded = readPlan(JSON.parse(await selected.text()));
    body = loaded.body;
    plan = loaded.outfits;
    selectedSlot = null;
    renderOutfit();
    status.textContent = 'Outfit plan opened.';
    save();
  } catch {
    status.textContent = 'Choose a compatible Ankh DX Outfit Lab JSON plan.';
  } finally {
    file.value = '';
  }
});
document.querySelector('#outfit-export').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot(), null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'ankh-outfit-plan.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

try {
  const saved = localStorage.getItem(storageKey);
  if (saved) {
    const loaded = readPlan(JSON.parse(saved));
    body = loaded.body;
    plan = loaded.outfits;
  }
} catch {
  status.textContent = 'A saved outfit could not be restored.';
}
bodyField.replaceChildren(...bodyTypes.map(type => new Option(type[0].toUpperCase() + type.slice(1), type)));
renderOutfit();
