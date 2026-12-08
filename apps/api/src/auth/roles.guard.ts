import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { RoleName } from "@prisma/client";
import { ROLES } from "./auth.decorators";
import { JwtUser } from "./auth.types";

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}
  canActivate(context: ExecutionContext) {
    const required = this.reflector.getAllAndOverride<RoleName[]>(ROLES, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required?.length) return true;
    const user = context.switchToHttp().getRequest().user as
      JwtUser | undefined;
    if (
      user &&
      required.some(
        (role) =>
          user.roles.includes(role) || user.roles.includes(RoleName.ADMIN),
      )
    )
      return true;
    throw new ForbiddenException("Insufficient role");
  }
}
