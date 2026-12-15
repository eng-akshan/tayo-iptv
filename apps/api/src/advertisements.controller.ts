import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { RoleName } from "@prisma/client";
import { randomUUID } from "crypto";
import { extname } from "path";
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

const diskStorage = (require("multer") as {
  diskStorage: (options: {
    destination: string;
    filename: (request: unknown, file: { originalname: string }, callback: (error: Error | null, name: string) => void) => void;
  }) => any;
}).diskStorage;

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
  @Post("upload")
  @UseInterceptors(
    FileInterceptor("file", {
      storage: diskStorage({
        destination: process.env.AD_IMAGE_ROOT || "/var/lib/tayo/advertisements",
        filename: (_request, file, callback) =>
          callback(null, `${randomUUID()}${extname(file.originalname).toLowerCase()}`),
      }),
      limits: { fileSize: 10 * 1024 * 1024, files: 1 },
      fileFilter: (_request, file, callback) => {
        const extension = extname(file.originalname).toLowerCase();
        const allowedExtensions = [".jpg", ".jpeg", ".png", ".webp", ".gif"];
        const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
        const valid = allowedExtensions.includes(extension) && allowedTypes.includes(file.mimetype);
        callback(valid ? null : new BadRequestException("Supported images: JPEG, PNG, WebP, GIF"), valid);
      },
    }),
  )
  upload(@UploadedFile() file: any) {
    if (!file) throw new BadRequestException("An advertisement image is required");
    const base = (process.env.PUBLIC_BASE_URL || "http://localhost:8080").replace(/\/$/, "");
    return {
      url: `${base}/advertisements-media/${file.filename}`,
      originalName: file.originalname,
      sizeBytes: String(file.size),
    };
  }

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
