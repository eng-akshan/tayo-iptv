import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from "@nestjs/common";
import { Observable, tap } from "rxjs";
import { PrismaService } from "./prisma.service";

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private prisma: PrismaService) {}
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest();
    if (
      !["POST", "PATCH", "PUT", "DELETE"].includes(request.method) ||
      request.path.includes("/auth/login")
    )
      return next.handle();
    return next.handle().pipe(
      tap({
        next: () =>
          void this.prisma.auditLog
            .create({
              data: {
                userId: request.user?.sub,
                action: request.method,
                entityType:
                  request.path.split("/").filter(Boolean)[2] || "unknown",
                entityId: request.params?.id,
                ipAddress: request.ip,
                details: { path: request.path },
              },
            })
            .catch(() => undefined),
      }),
    );
  }
}
