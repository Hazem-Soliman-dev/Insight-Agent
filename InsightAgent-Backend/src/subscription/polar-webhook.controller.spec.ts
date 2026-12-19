import { PolarWebhookController } from './polar-webhook.controller';
import type { PrismaService } from '../prisma/prisma.service';

interface TestOrder {
  id: string;
  status: string;
  metadata: Record<string, string>;
}

describe('PolarWebhookController (idempotency)', () => {
  it('credits user only once when the same Polar order.id is delivered twice', async () => {
    const fulfilledOrders = new Set<string>();
    const userBalances = new Map<string, number>([['user-1', 5]]);

    const mockTx = {
      creditTransaction: {
        findUnique: jest.fn(({ where }: { where: { externalId: string } }) =>
          Promise.resolve(
            fulfilledOrders.has(where.externalId)
              ? { id: `tx-${where.externalId}` }
              : null,
          ),
        ),
        create: jest.fn(({ data }: { data: { externalId: string } }) => {
          fulfilledOrders.add(data.externalId);
          return Promise.resolve({ id: `tx-${data.externalId}` });
        }),
      },
      user: {
        update: jest.fn(
          ({
            where,
            data,
          }: {
            where: { id: string };
            data: { creditsBalance: { increment: number } };
          }) => {
            const next =
              (userBalances.get(where.id) ?? 0) + data.creditsBalance.increment;
            userBalances.set(where.id, next);
            return Promise.resolve({ id: where.id, creditsBalance: next });
          },
        ),
      },
    };

    const mockPrisma = {
      $transaction: jest.fn((fn: (tx: typeof mockTx) => Promise<unknown>) =>
        fn(mockTx),
      ),
    } as unknown as PrismaService;

    const controller = new PolarWebhookController(mockPrisma);
    const order: TestOrder = {
      id: 'order_abc_123',
      status: 'paid',
      metadata: {
        userId: 'user-1',
        credits: '100',
        planId: 'credits-growth',
      },
    };

    const testable = controller as unknown as {
      handleOrderPaid: (o: TestOrder) => Promise<void>;
    };

    await testable.handleOrderPaid(order);
    await testable.handleOrderPaid(order);

    expect(userBalances.get('user-1')).toBe(105);
    expect(mockTx.creditTransaction.create).toHaveBeenCalledTimes(1);
    expect(mockTx.user.update).toHaveBeenCalledTimes(1);
  });

  it('skips fulfillment cleanly on P2002 unique constraint race', async () => {
    const mockPrisma = {
      $transaction: jest.fn().mockRejectedValue({ code: 'P2002' }),
    } as unknown as PrismaService;

    const controller = new PolarWebhookController(mockPrisma);
    const testable = controller as unknown as {
      handleOrderPaid: (o: TestOrder) => Promise<void>;
    };

    await expect(
      testable.handleOrderPaid({
        id: 'order_race_1',
        status: 'paid',
        metadata: { userId: 'user-1', credits: '20' },
      }),
    ).resolves.toBeUndefined();
  });
});
