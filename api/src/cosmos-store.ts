import { CosmosClient, type Container } from '@azure/cosmos';
import { DefaultAzureCredential } from '@azure/identity';
import {
  ContactError,
  hasPendingAgent,
  type Conversation,
  type ConversationStore,
} from './core.js';

const status = (error: unknown) => (error as { code?: number }).code;

export class CosmosStore implements ConversationStore {
  private container: Container;
  constructor(endpoint: string, database: string, container: string) {
    this.container = new CosmosClient({
      endpoint,
      aadCredentials: new DefaultAzureCredential(),
    })
      .database(database)
      .container(container);
  }

  async create(document: Conversation) {
    await this.container.items.create({
      ...document,
      pending: hasPendingAgent(document),
    });
  }

  async read(id: string) {
    try {
      return (
        (await this.container.item(id, id).read<Conversation>()).resource ||
        null
      );
    } catch (error) {
      if (status(error) === 404) return null;
      throw error;
    }
  }

  async update(id: string, change: (document: Conversation) => Conversation) {
    for (let attempt = 0; attempt < 12; attempt++) {
      const response = await this.container.item(id, id).read<Conversation>();
      if (!response.resource) throw new ContactError(404, 'notFound');
      const current = response.resource;
      const before = JSON.stringify(current);
      const next = change(current);
      if (JSON.stringify(next) === before) return next;
      const body = { ...next, pending: hasPendingAgent(next) };
      if (Buffer.byteLength(JSON.stringify(body)) > 1_500_000)
        throw new ContactError(409, 'conversationLimit');
      try {
        await this.container
          .item(id, id)
          .replace(body, {
            accessCondition: { type: 'IfMatch', condition: response.etag },
          });
        return next;
      } catch (error) {
        if (status(error) !== 412) throw error;
      }
    }
    throw new ContactError(503, 'busy');
  }

  async due(now: number) {
    const { resources } = await this.container.items
      .query<{ id: string }>({
        query: `SELECT TOP 100 c.id FROM c WHERE c.kind = 'conversation' AND
        (IS_NULL(c.lease) OR c.lease.until <= @now) AND
        ((c.pending = true AND c.retryAt <= @now) OR
        (c.delivery.dueAt > 0 AND c.delivery.dueAt <= @now AND c.delivery.acceptedRevision < c.revision))
        ORDER BY c.updatedAt ASC`,
        parameters: [{ name: '@now', value: now }],
      })
      .fetchAll();
    return resources.map((document) => document.id);
  }

  async consumeQuota(key: string, limit: number) {
    for (let attempt = 0; attempt < 12; attempt++) {
      try {
        const item = this.container.item(key, key);
        const response = await item.read<{ id: string; count: number }>();
        if (!response.resource) throw new Error('missing-counter');
        if (response.resource.count >= limit) return false;
        await item.replace(
          {
            id: key,
            kind: 'quota',
            count: response.resource.count + 1,
            ttl: 172800,
          },
          { accessCondition: { type: 'IfMatch', condition: response.etag } },
        );
        return true;
      } catch (error) {
        if (status(error) === 404) {
          try {
            await this.container.items.create({
              id: key,
              kind: 'quota',
              count: 1,
              ttl: 172800,
            });
            return true;
          } catch (createError) {
            if (status(createError) !== 409) throw createError;
          }
        } else if (status(error) !== 412) throw error;
      }
    }
    return false;
  }
}
