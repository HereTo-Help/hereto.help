import { beforeEach, describe, expect, it, vi } from 'vitest';
const fake = vi.hoisted(() => ({
  read: vi.fn(),
  replace: vi.fn(),
  create: vi.fn(),
}));
vi.mock('@azure/cosmos', () => ({
  CosmosClient: class {
    database() {
      return {
        container: () => ({ item: () => fake, items: { create: fake.create } }),
      };
    }
  },
}));
import { CosmosStore } from './cosmos-store';
beforeEach(() => vi.resetAllMocks());
describe('Cosmos quota counters', () => {
  it('creates the first counter when the SDK returns an empty resource for 404', async () => {
    fake.read.mockResolvedValue({ resource: undefined, statusCode: 404 });
    fake.create.mockResolvedValue({});
    const store = new CosmosStore(
      'https://example.test',
      'contact',
      'conversations',
    );
    expect(await store.consumeQuota('synthetic-counter', 20)).toBe(true);
    expect(fake.create).toHaveBeenCalledWith({
      id: 'synthetic-counter',
      kind: 'quota',
      count: 1,
      ttl: 172800,
    });
  });
  it('re-reads after concurrent creation and respects the limit without overwriting it', async () => {
    fake.read
      .mockResolvedValueOnce({ resource: undefined, statusCode: 404 })
      .mockResolvedValueOnce({
        resource: { id: 'synthetic-counter', count: 20 },
        etag: 'new-version',
      });
    fake.create.mockRejectedValue({ code: 409 });
    const store = new CosmosStore(
      'https://example.test',
      'contact',
      'conversations',
    );
    expect(await store.consumeQuota('synthetic-counter', 20)).toBe(false);
    expect(fake.replace).not.toHaveBeenCalled();
    expect(fake.read).toHaveBeenCalledTimes(2);
  });
});
