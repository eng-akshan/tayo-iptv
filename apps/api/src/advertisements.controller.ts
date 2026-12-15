import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post } from "@nestjs/common";
import { RoleName } from "@prisma/client";
import {
  IsBoolean,
  IsDateString,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
} from "class-validator";
import { Roles } from "./auth/auth.decorators";
import { PrismaService } from "./core/prisma.service";

class AdvertisementDto {
  @IsString() @MinLength(2) @MaxLength(80) name!: string;
  @IsString() @MinLength(2) @MaxLength(100) headline!: string;
  @IsOptional() @IsString() @MaxLength(240) description?: string;
  @IsUrl({ protocols: ["https"], require_protocol: true }) imageUrl!: string;
  @IsOptional() @IsUrl({ protocols: ["https"], require_protocol: true }) targetUrl?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(40) buttonText?: string;
  @IsOptional() @IsBoolean() enabled?: boolean;
  @IsOptional() @IsDateString() startsAt?: string;
  @IsOptional() @IsDateString() endsAt?: string;
}

class UpdateAdvertisementDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) name?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(100) headline?: string;
  @IsOptional() @IsString() @MaxLength(240) description?: string | null;
  @IsOptional() @IsUrl({ protocols: ["https"], require_protocol: true }) imageUrl?: string;
  @IsOptional() @IsUrl({ protocols: ["https"], require_protocol: true }) targetUrl?: string | null;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(40) buttonText?: string;
  @IsOptional() @IsBoolean() enabled?: boolean;
  @IsOptional() @IsDateString() startsAt?: string | null;
  @IsOptional() @IsDateString() endsAt?: string | null;
}

function dates(dto: { startsAt?: string | null; endsAt?: string | null }) {
  const startsAt = dto.startsAt ? new Date(dto.startsAt) : dto.startsAt === null ? null : undefined;
  const endsAt = dto.endsAt ? new Date(dto.endsAt) : dto.endsAt === null ? null : undefined;
  if (startsAt && endsAt && startsAt >= endsAt)
    throw new BadRequestException("Advertisement end time must be after its start time");
  return { startsAt, endsAt };
}

@Controller("advertisements")
export class AdvertisementsController {
  constructor(private prisma: PrismaService) {}

  @Roles(RoleName.OPERATOR)
  @Get()
  list() {
    return this.prisma.playerAdvertisement.findMany({
      orderBy: { createdAt: "desc" },
    });
  }

  @Roles(RoleName.OPERATOR)
  @Post()
  create(@Body() dto: AdvertisementDto) {
    const { startsAt, endsAt } = dates(dto);
    return this.prisma.playerAdvertisement.create({
      data: { ...dto, startsAt, endsAt },
    });
  }

  @Roles(RoleName.OPERATOR)
  @Patch(":id")
  update(@Param("id") id: string, @Body() dto: UpdateAdvertisementDto) {
    const { startsAt, endsAt } = dates(dto);
    return this.prisma.playerAdvertisement.update({
      where: { id },
      data: { ...dto, startsAt, endsAt },
    });
  }

  @Roles(RoleName.ADMIN)
  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.prisma.playerAdvertisement.delete({ where: { id } });
  }
}
