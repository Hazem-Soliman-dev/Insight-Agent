import { ForbiddenException } from '@nestjs/common';
import { SubscriptionService } from './subscription.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('SubscriptionService (atomic credits)', () => {
  function createServiceWithBalance(initialBalance: number) {
    let balance = initialBalance;
    const transactions: Array<{
      userId: string;
      amount: number;
      type: string;
      description?: string;
    }> = [];

    const mockTx = {
      user: {
        updateMany: jest.fn(
          ({
            where,
            data,
          }: {
            where: { id: string; creditsBalance: { gte: number } };
            data: { creditsBalance: { decrement: number } };
          }) => {
            if (where.id === 'user-1' && balance >= where.creditsBalance.gte) {
              balance -= data.creditsBalance.decrement;
              return Promise.resolve({ count: 1 });
            }
            return Promise.resolve({ count: 0 });
          },
        ),
        findUnique: jest.fn(({ where }: { where: { id: string } }) =>
          Promise.resolve(where.id === 'user-1' ? { id: 'user-1' } : null),
        ),
        update: jest.fn(
          ({ data }: { data: { creditsBalance: { increment: number } } }) => {
            balance += data.creditsBalance.increment;
            return Promise.resolve({ id: 'user-1', creditsBalance: balance });
          },
        ),
      },
      creditTransaction: {
        create: jest.fn(
          ({
            data,
          }: {
            data: {
              userId: string;
              amount: number;
              type: string;
              description?: string;
            };
          }) => {
            transactions.push(data);
            return Promise.resolve(data);
          },
        ),
      },
    };

    const mockPrisma = {
      $transaction: jest.fn((fn: (tx: typeof mockTx) => Promise<unknown>) =>
        fn(mockTx),
      ),
    } as unknown as PrismaService;

    return {
      service: new SubscriptionService(mockPrisma),
      getBalance: () => balance,
      transactions,
    };
  }

  it('atomically decrements balance and logs USAGE when balance >= 1', async () => {
    const { service, getBalance, transactions } = createServiceWithBalance(3);

    await service.reserveQueryCredit('user-1', 'Top customers');

    expect(getBalance()).toBe(2);
    expect(transactions).toEqual([
      {
        userId: 'user-1',
        amount: -1,
        type: 'USAGE',
        description: 'Top customers',
      },
    ]);
  });

  it('throws ForbiddenException and does not log USAGE when balance is 0', async () => {
    const { service, getBalance, transactions } = createServiceWithBalance(0);

    await expect(service.reserveQueryCredit('user-1')).rejects.toThrow(
      ForbiddenException,
    );
    expect(getBalance()).toBe(0);
    expect(transactions).toHaveLength(0);
  });

  it('restores balance and logs REFUND on refundQueryCredit', async () => {
    const { service, getBalance, transactions } = createServiceWithBalance(2);

    await service.refundQueryCredit('user-1', 'Query execution failed');

    expect(getBalance()).toBe(3);
    expect(transactions).toEqual([
      {
        userId: 'user-1',
        amount: 1,
        type: 'REFUND',
        description: 'Query execution failed',
      },
    ]);
  });
});
