# @markaz/testing

Seeded Arabic mock data and fixture factories for tests, demos and database seeds.

```ts
import { createMock, defineFactory } from '@markaz/testing';

const mock = createMock(42); // same seed, same data
const people = mock.many(20, () => mock.person());
const users = defineFactory((n) => ({ id: n, name: `مستخدم ${n}`, active: true }));
```

Every name, organization and address is made up. IDs pass the checksum and mobile numbers use valid prefixes, but none belongs to anyone; emails use the reserved `example.com` domain.
