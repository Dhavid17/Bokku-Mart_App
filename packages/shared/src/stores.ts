export type Store = { id: string; name: string; address: string; lat: number; lng: number };

// Names and addresses come from the public store list on bokku.com.
// Coordinates are neighbourhood estimates. Swap in surveyed ones before launch.
export const stores: Store[] = [
  { id: 'ketu', name: 'Ketu Ikosi', address: '23 Jimoh Balogun Street', lat: 6.6, lng: 3.388 },
  { id: 'oguntolu', name: 'Oguntolu', address: '66 Oguntolu Street', lat: 6.54, lng: 3.378 },
  { id: 'bariga', name: 'Bariga', address: '10 Abule Okuta Road', lat: 6.54, lng: 3.388 },
  { id: 'ago', name: 'Ago Palace', address: '90 Ago Palace Way', lat: 6.503, lng: 3.312 },
  { id: 'ijesha', name: 'Ijesha', address: '233 Ijesha Road', lat: 6.507, lng: 3.335 },
  { id: 'isolo', name: 'Mushin Isolo', address: '42 Mushin Road', lat: 6.53, lng: 3.33 },
  { id: 'ejigbo', name: 'Idimu Ejigbo', address: '113 Idimu Ejigbo Road', lat: 6.553, lng: 3.3 },
  { id: 'ipaja', name: 'Ipaja', address: '276 Ipaja Road', lat: 6.612, lng: 3.27 },
  { id: 'ijegun', name: 'Ijegun', address: '57 Isheri Oshun Road', lat: 6.52, lng: 3.262 },
  { id: 'ajegunle', name: 'Ajegunle', address: '230 Ojo Road', lat: 6.452, lng: 3.335 },
  { id: 'epe', name: 'Epe', address: '80 Central Mosque Road', lat: 6.584, lng: 3.983 },
];

export const store = (id: string) => stores.find((s) => s.id === id) ?? stores[0];

export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// Doors open 9am to 9pm every day. Lagos is one hour ahead of UTC all year.
export function openWords(now: Date): string {
  const minutes = ((now.getUTCHours() + 1) % 24) * 60 + now.getUTCMinutes();
  if (minutes < 540) return 'Opens at 9am';
  if (minutes >= 1260) return 'Closed, opens 9am tomorrow';
  if (minutes >= 1200) return `Closes in ${1260 - minutes} minutes`;
  return 'Open till 9pm';
}
