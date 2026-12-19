import {
  Injectable,
  ForbiddenException,
  PayloadTooLargeException,
  Logger,
} from '@nestjs/common';
import { Polar } from '@polar-sh/sdk';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SubscriptionService {
  private readonly logger = new Logger(SubscriptionService.name);
  private readonly MAX_PROJECTS = 10;
  private readonly MAX_FILE_SIZE_MB = 20;

  constructor(private prisma: PrismaService) {
    this.validateEnv();
  }

  private validateEnv(): void {
    const requiredEnv = [
      'POLAR_ACCESS_TOKEN',
      'POLAR_STARTER_PRODUCT_ID',
      'POLAR_GROWTH_PRODUCT_ID',
      'POLAR_POWER_PRODUCT_ID',
    ];

    const missing = requiredEnv.filter((env) => !process.env[env]);

    if (missing.length > 0) {
      this.logger.warn(
        `Missing environment variables: ${missing.join(', ')}. Subscription features may not work correctly.`,
      );
    }
  }

  /**
   * Check if user can create a new project
   */
  async checkProjectLimit(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { _count: { select: { projects: true } } },
    });

    if (!user) {
      throw new ForbiddenException('User not found');
    }

    const currentProjects = user._count.projects;

    if (currentProjects >= this.MAX_PROJECTS) {
      throw new ForbiddenException(
        `Project limit reached. You can create a maximum of ${this.MAX_PROJECTS} projects. Contact support to increase this limit.`,
      );
    }
  }

  /**
   * Check if user can execute a query (has credits)
   */
  async checkQueryLimit(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new ForbiddenException('User not found');
    }

    if (user.creditsBalance <= 0) {
      throw new ForbiddenException(
        'You have run out of credits. Please purchase more credits to continue.',
      );
    }
  }

  /**
   * Atomically reserve (deduct) 1 query credit inside a transaction.
   * Throws ForbiddenException if the user has insufficient credits.
   */
  async reserveQueryCredit(
    userId: string,
    description?: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.updateMany({
        where: {
          id: userId,
          creditsBalance: { gte: 1 },
        },
        data: {
          creditsBalance: { decrement: 1 },
        },
      });

      if (updated.count === 0) {
        const exists = await tx.user.findUnique({
          where: { id: userId },
          select: { id: true },
        });
        if (!exists) {
          throw new ForbiddenException('User not found');
        }
        throw new ForbiddenException(
          'You have run out of credits. Please purchase more credits to continue.',
        );
      }

      await tx.creditTransaction.create({
        data: {
          userId,
          amount: -1,
          type: 'USAGE',
          description: description || 'AI analytical query',
        },
      });
    });
  }

  /**
   * Refund 1 query credit (e.g., when SQL execution fails permanently).
   */
  async refundQueryCredit(userId: string, description?: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          creditsBalance: { increment: 1 },
        },
      });

      await tx.creditTransaction.create({
        data: {
          userId,
          amount: 1,
          type: 'REFUND',
          description: description || 'Query execution refund',
        },
      });
    });
  }

  /**
   * Increment query usage counter (deduct credit)
   */
  async incrementQueryCount(userId: string): Promise<void> {
    await this.reserveQueryCredit(userId);
  }

  /**
   * Check if file size is within global limit
   */

  async checkFileSizeLimit(userId: string, fileSizeMB: number): Promise<void> {
    await Promise.resolve();
    if (fileSizeMB > this.MAX_FILE_SIZE_MB) {
      throw new PayloadTooLargeException(
        `File size exceeds limit. Maximum file size allowed is ${this.MAX_FILE_SIZE_MB} MB.`,
      );
    }
  }

  /**
   * Get user's current usage statistics
   */
  async getUserUsage(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        _count: { select: { projects: true } },
      },
    });

    if (!user) {
      throw new ForbiddenException('User not found');
    }

    // Get number of queries executed and recent credit transactions in parallel
    const [queryCount, transactions] = await Promise.all([
      this.prisma.creditTransaction.count({
        where: {
          userId,
          type: 'USAGE',
        },
      }),
      this.prisma.creditTransaction.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: {
          id: true,
          amount: true,
          type: true,
          description: true,
          createdAt: true,
        },
      }),
    ]);

    return {
      creditsBalance: user.creditsBalance,
      projects: {
        used: user._count.projects,
        limit: this.MAX_PROJECTS,
      },
      queries: {
        totalExecuted: queryCount,
      },
      fileSize: {
        limit: this.MAX_FILE_SIZE_MB,
      },
      transactions,
    };
  }

  /**
   * Get all credit plans
   */
  getPlans() {
    return [
      {
        id: 'credits-starter',
        name: 'Starter Credits Pack',
        credits: 20,
        price: 5.0,
        description: 'Perfect for trying out new insights',
      },
      {
        id: 'credits-growth',
        name: 'Growth Credits Pack',
        credits: 100,
        price: 19.0,
        description: 'Best for regular analysis',
      },
      {
        id: 'credits-power',
        name: 'Power Credits Pack',
        credits: 500,
        price: 59.0,
        description: 'Ideal for power users and teams',
      },
    ];
  }

  /**
   * Create a Polar Checkout Session for a credit pack purchase
   */
  async createCheckoutSession(
    userId: string,
    planId: string,
    returnPath?: string,
  ): Promise<{ url: string | null }> {
    const plans = this.getPlans();
    const plan = plans.find((p) => p.id === planId);

    if (!plan) {
      throw new ForbiddenException('Invalid credit plan selected');
    }

    // Map plan ID to Polar Product ID
    let productId = '';
    if (planId === 'credits-starter') {
      productId = process.env.POLAR_STARTER_PRODUCT_ID || '';
    } else if (planId === 'credits-growth') {
      productId = process.env.POLAR_GROWTH_PRODUCT_ID || '';
    } else if (planId === 'credits-power') {
      productId = process.env.POLAR_POWER_PRODUCT_ID || '';
    }

    if (!productId) {
      throw new ForbiddenException(
        'Polar Product ID is not configured for this plan. Please check backend environment variables.',
      );
    }

    // Explicit POLAR_SERVER takes precedence; fall back to NODE_ENV check
    const rawServer = process.env.POLAR_SERVER?.trim().toLowerCase();
    const polarServer: 'sandbox' | 'production' | undefined =
      rawServer === 'sandbox'
        ? 'sandbox'
        : rawServer === 'production'
          ? 'production'
          : process.env.NODE_ENV === 'development'
            ? 'sandbox'
            : undefined;

    const polar = new Polar({
      accessToken: process.env.POLAR_ACCESS_TOKEN || '',
      server: polarServer,
    });

    const frontendUrl = (
      process.env.FRONTEND_URL || 'http://localhost:3000'
    ).replace(/\/+$/, '');

    // Allow only safe relative return paths (prevent open redirects)
    const safeReturnPath =
      returnPath && returnPath.startsWith('/') && !returnPath.startsWith('//')
        ? returnPath
        : '/';
    const separator = safeReturnPath.includes('?') ? '&' : '?';
    const successUrl = `${frontendUrl}${safeReturnPath}${separator}payment=success`;

    try {
      const checkout = await polar.checkouts.create({
        products: [productId],
        successUrl,
        metadata: {
          userId,
          credits: String(plan.credits),
          planId: plan.id,
        },
      });

      return { url: checkout.url || null };
    } catch (error) {
      throw new ForbiddenException(
        `Failed to create Polar Checkout Session: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }
}
