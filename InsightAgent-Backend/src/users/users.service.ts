import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { Role } from '@prisma/client';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        clerkUserId: true,
        email: true,
        name: true,
        role: true,
        creditsBalance: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async updateProfile(userId: string, updateProfileDto: UpdateProfileDto) {
    return this.prisma.user.update({
      where: { id: userId },
      data: updateProfileDto,
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        creditsBalance: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async findAll(
    page = 1,
    limit = 20,
    filters?: { role?: string; search?: string },
  ) {
    const skip = (page - 1) * limit;

    interface UserWhereQuery {
      role?: Role;
      OR?: Array<
        | { email?: { contains: string; mode: 'insensitive' } }
        | { name?: { contains: string; mode: 'insensitive' } }
      >;
    }

    const where: UserWhereQuery = {};

    if (filters?.role) {
      where.role = filters.role as Role;
    }

    if (filters?.search) {
      where.OR = [
        { email: { contains: filters.search, mode: 'insensitive' } },
        { name: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        select: {
          id: true,
          clerkUserId: true,
          email: true,
          name: true,
          role: true,
          creditsBalance: true,
          createdAt: true,
          _count: {
            select: { projects: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      users,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOneWithStats(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        clerkUserId: true,
        email: true,
        name: true,
        role: true,
        creditsBalance: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: { projects: true },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async getStats() {
    const now = new Date();
    const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      totalProjects,
      totalCreditsStats,
      starterCount,
      regularCount,
      growthCount,
      powerCount,
      queryStats,
      usersBeforeWindow,
      recentUserDates,
      recentUsageTxs,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.project.count(),
      this.prisma.user.aggregate({
        _sum: {
          creditsBalance: true,
        },
      }),
      this.prisma.user.count({ where: { creditsBalance: { lte: 5 } } }),
      this.prisma.user.count({ where: { creditsBalance: { gt: 5, lte: 20 } } }),
      this.prisma.user.count({
        where: { creditsBalance: { gt: 20, lte: 100 } },
      }),
      this.prisma.user.count({ where: { creditsBalance: { gt: 100 } } }),
      this.prisma.creditTransaction.count({
        where: {
          type: 'USAGE',
        },
      }),
      this.prisma.user.count({
        where: { createdAt: { lt: sixMonthsAgo } },
      }),
      this.prisma.user.findMany({
        where: { createdAt: { gte: sixMonthsAgo } },
        select: { createdAt: true },
      }),
      this.prisma.creditTransaction.findMany({
        where: {
          type: 'USAGE',
          createdAt: { gte: thirtyDaysAgo },
        },
        select: { createdAt: true },
      }),
    ]);

    // Real cumulative user growth over the last 6 calendar months
    const monthNames = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    let cumulative = usersBeforeWindow;
    const monthlyUserGrowth: Array<{ name: string; Users: number }> = [];
    for (let i = 5; i >= 0; i--) {
      const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const nextMonthStart = new Date(
        now.getFullYear(),
        now.getMonth() - i + 1,
        1,
      );
      const added = recentUserDates.filter(
        (u) => u.createdAt >= monthStart && u.createdAt < nextMonthStart,
      ).length;
      cumulative += added;
      monthlyUserGrowth.push({
        name:
          i === 0
            ? `${monthNames[monthStart.getMonth()]} (Current)`
            : monthNames[monthStart.getMonth()],
        Users: cumulative,
      });
    }

    // Real query volume over last 30 days bucketed into 6 5-day intervals
    const dailyQueryVolume: Array<{ day: string; Queries: number }> = [];
    const fiveDaysMs = 5 * 24 * 60 * 60 * 1000;
    for (let i = 0; i < 6; i++) {
      const bucketStart = new Date(thirtyDaysAgo.getTime() + i * fiveDaysMs);
      const bucketEnd = new Date(
        thirtyDaysAgo.getTime() + (i + 1) * fiveDaysMs,
      );
      const count = recentUsageTxs.filter(
        (tx) =>
          tx.createdAt >= bucketStart &&
          (i === 5 ? tx.createdAt <= now : tx.createdAt < bucketEnd),
      ).length;
      dailyQueryVolume.push({
        day: `Day ${i * 5 + 1}-${(i + 1) * 5}`,
        Queries: count,
      });
    }

    return {
      totalUsers,
      totalProjects,
      totalQueries: queryStats || 0,
      totalCreditsBalance: totalCreditsStats._sum.creditsBalance || 0,
      tierDistribution: {
        'Starter (0-5 credits)': starterCount,
        'Regular (6-20 credits)': regularCount,
        'Growth (21-100 credits)': growthCount,
        'Power (101+ credits)': powerCount,
      },
      monthlyUserGrowth,
      dailyQueryVolume,
    };
  }

  async updateCredits(userId: string, credits: number) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { creditsBalance: credits },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        creditsBalance: true,
      },
    });
  }

  async updateRole(userId: string, updateRoleDto: UpdateRoleDto) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { role: updateRoleDto.role },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        creditsBalance: true,
      },
    });
  }

  async delete(userId: string) {
    const projects = await this.prisma.project.findMany({
      where: { userId },
      include: { tables: true },
    });

    for (const project of projects) {
      for (const table of project.tables) {
        try {
          await this.prisma.$executeRawUnsafe(
            `DROP TABLE IF EXISTS "${table.tableName}" CASCADE`,
          );
        } catch (error) {
          console.error(`Failed to drop table ${table.tableName}:`, error);
        }
      }
    }

    await this.prisma.user.delete({
      where: { id: userId },
    });
  }
}
