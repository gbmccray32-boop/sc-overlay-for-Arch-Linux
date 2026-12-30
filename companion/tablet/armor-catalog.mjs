const categories = {
  helmet: ['armor', 'Char_Armor_Helmet'],
  armor: ['armor', 'Char_Armor_Torso'],
  arms: ['armor', 'Char_Armor_Arms'],
  legs: ['armor', 'Char_Armor_Legs'],
  boots: ['items', 'Char_Clothing_Feet'],
  backpack: ['armor', 'Char_Armor_Backpack'],
};
export const armorSlots = Object.keys(categories);
const slotByType = new Map(Object.entries(categories).map(([slot, [, type]]) => [type, slot]));
export const armorSlotForType = (type) => slotByType.get(type);
export const itemUuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const imageHosts = new Set(['media.starcitizen.tools', 'cstone.space']);
const number = (value) => Number.isFinite(value) ? value : null;

function safeImage(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && imageHosts.has(url.hostname)) return url.href;
  } catch {}
  return null;
}

export async function readArmorCatalog(params, fetchCatalog = fetch) {
  const slot = params.get('slot');
  const category = Object.hasOwn(categories, slot) && categories[slot];
  const page = Number(params.get('page') ?? 1);
  const name = (params.get('q') ?? '').trim();
  if (!category || !Number.isSafeInteger(page) || page < 1 || page > 200 || name.length > 80) {
    return null;
  }
  const [endpoint, type] = category;
  const url = new URL('https://api.star-citizen.wiki/api/' + endpoint);
  url.searchParams.set('filter[type]', type);
  url.searchParams.set('page[size]', '12');
  url.searchParams.set('page[number]', String(page));
  if (name) url.searchParams.set('filter[name]', name);
  const response = await fetchCatalog(url, {
    headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(6000), redirect: 'error',
  });
  if (!response.ok) throw new Error('Wiki catalog unavailable');
  const { data, meta } = await response.json();
  const items = data.filter((item) => typeof item.name === 'string' && itemUuid.test(item.uuid)).map((item) => ({
    id: item.uuid,
    name: item.name.slice(0, 160),
    image: (item.images ?? []).map((image) => safeImage(image.thumbnail_url)).find(Boolean) ?? null,
    maker: item.manufacturer?.name,
    type: item.suit_armor?.armor_type ?? item.type_label,
    mass: number(item.mass),
    physical: number(item.suit_armor?.damage_resistance_map?.physical_change),
    energy: number(item.suit_armor?.damage_resistance_map?.energy_change),
    minTemp: number(item.temperature_resistance?.min),
    maxTemp: number(item.temperature_resistance?.max),
  }));
  return { items, more: page < Math.min(meta.last_page, 200) };
}
