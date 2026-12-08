import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PrismaService } from "../core/prisma.service";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { NotificationService } from "../core/notification.service";
@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController],
  providers: [AuthService, PrismaService, NotificationService],
  exports: [JwtModule],
})
export class AuthModule {}
