// Writes server/db/3_seed.sql from the same catalogue the apps use, so the two never drift.
import { writeFileSync } from 'node:fs';
import { products } from '@bokku/shared/catalog';
import { stores } from '@bokku/shared/stores';

const q = (s: string) => `'${s.replaceAll("'", "''")}'`;
writeFileSync(new URL('../server/db/3_seed.sql', import.meta.url), `-- Made by npm run seed. Sample range and sample prices.
insert into public.stores (id, name, address, lat, lng) values
${stores.map((s) => `  (${q(s.id)}, ${q(s.name)}, ${q(s.address)}, ${s.lat}, ${s.lng})`).join(',\n')}
on conflict (id) do update set name = excluded.name, address = excluded.address;

insert into public.products (id, name, size, price, aisle, barcode) values
${products.map((p) => `  (${q(p.id)}, ${q(p.name)}, ${q(p.size)}, ${p.price}, ${q(p.aisle)}, ${q(p.barcode)})`).join(',\n')}
on conflict (id) do update set name = excluded.name, size = excluded.size, price = excluded.price;
`);
